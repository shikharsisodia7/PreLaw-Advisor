import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import {
  adminAuditLog,
  legalOpportunities,
  opportunityCandidates,
  opportunityReviewActions,
  opportunitySources,
  opportunityVerifications,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import type { FetchResult, politeFetch } from "@/ingest/http";
import { DELEGATED_NOTE, loadCurated } from "@/ingest/opportunities/curated-load";
import { expireListings } from "@/ingest/opportunities/pipeline";
import { addDays, listingStatus } from "@/lib/opportunities/availability";
import { parseOpportunityFilters } from "@/lib/opportunities/filters";
import { dedupeKey } from "@/lib/opportunities/normalize";

/*
 * The curated publish path (files -> sources -> candidates -> verification -> publication), the
 * automated expiration job, and the SQL status rule against its TypeScript twin.
 */

const loaders = await import("@/server/opportunities");
const today = todayIn(DEFAULT_TIME_ZONE);
const run = randomUUID().slice(0, 8);
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "curated-"));

afterAll(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
  await getPool().end();
});

const PAGE_TEXT =
  "Undergraduate Internship Program. College students may apply for summer internships in our office.";

function page(url: string, html: string): FetchResult {
  return {
    ok: true,
    url,
    finalUrl: url,
    status: 200,
    contentType: "text/html",
    body: Buffer.from(html),
    retrievedAt: new Date(),
  };
}

/** Pages keyed by URL; anything else answers 403 (a blocked fetch). */
function fakeFetcher(pages: Record<string, string>): typeof politeFetch {
  return (async (url: string) =>
    pages[url]
      ? page(url, `<html><body><p>${pages[url]}</p></body></html>`)
      : {
          ok: false,
          url,
          status: 403,
          code: "http_error",
          message: "Forbidden",
        }) as typeof politeFetch;
}

function entry(n: number, over: Record<string, unknown> = {}) {
  const sourceUrl = `https://curated-${run}.example.gov/internships`;
  return {
    organization: `Curated Office ${run}`,
    title: `Undergraduate Internship ${n}`,
    description: "Interns support attorneys with research and case preparation during the term.",
    category: "government_internship",
    employerType: "government",
    city: "Sacramento",
    state: "CA",
    workMode: "in_person",
    compensation: "not_published",
    compensationText: null,
    terms: ["summer"],
    commitment: "unknown",
    eligibilityText: "College students may apply.",
    classYears: [],
    undergradEligible: "yes",
    deadlineKind: "not_published",
    deadline: null,
    deadlineText: null,
    cycle: null,
    recurrence: "recurring",
    availability: "unknown",
    applicationUrl: `${sourceUrl}/apply-${n}`,
    sourceUrl,
    evidenceExcerpt: "College students may apply for summer internships in our office.",
    readOn: today,
    fetch: { httpStatus: 200, finalUrl: sourceUrl, retrievedAt: new Date().toISOString() },
    reviewNote: "Recurring program; no open cycle stated.",
    practiceAreas: [],
    ...over,
  };
}

async function writeFile(name: string, listings: Record<string, unknown>[]) {
  const file = path.join(tmp, name);
  await fs.writeFile(
    file,
    JSON.stringify({
      batch: `test-${run}`,
      sources: [
        {
          organization: `Curated Office ${run}`,
          name: "Internships",
          url: `https://curated-${run}.example.gov/internships`,
          sourceType: "government",
          authorityLevel: 1,
          automatedAccess: "allowed",
          termsNote: null,
          verificationFrequencyDays: 30,
          checked: "test fixture",
        },
      ],
      listings,
    }),
  );
  return file;
}

describe("curated loader (pipeline publish path)", () => {
  it("verifies, publishes and records every step; re-running changes nothing; failures go to review", async () => {
    const file = await writeFile("a.json", [
      entry(1),
      entry(2, { evidenceExcerpt: "This sentence is not on the official page at all." }),
      entry(3, { availability: "accepting", cycle: "Summer 2027", deadlineKind: "rolling" }),
    ]);
    const fetcher = fakeFetcher({ [`https://curated-${run}.example.gov/internships`]: PAGE_TEXT });
    const first = await loadCurated(getDb(), {
      paths: [file],
      publish: true,
      actorId: null,
      today,
      fetcher,
    });
    expect(first).toMatchObject({
      invalidFiles: 0,
      sourcesAdded: 1,
      listings: 3,
      created: 2,
      published: 2,
      sentToReview: 1,
    });

    const rows = await getDb()
      .select()
      .from(legalOpportunities)
      .where(eq(legalOpportunities.organization, `Curated Office ${run}`));
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.publicationStatus).toBe("published");
      expect(r.verificationStatus).toBe("verified");
      expect(r.lastVerifiedAt).toBeInstanceOf(Date);
      expect(r.recurrence).toBe("recurring");
      expect(r.nextCheckDue).toBe(addDays(today, 30));
      const actions = await getDb()
        .select({ action: opportunityReviewActions.action, note: opportunityReviewActions.note })
        .from(opportunityReviewActions)
        .where(eq(opportunityReviewActions.opportunityId, r.id));
      expect(actions.map((a) => a.action).sort()).toEqual(["approved", "published", "verified"]);
      for (const a of actions) expect(a.note?.startsWith(DELEGATED_NOTE)).toBe(true);
      const [v] = await getDb()
        .select()
        .from(opportunityVerifications)
        .where(eq(opportunityVerifications.opportunityId, r.id));
      expect(v).toMatchObject({ method: "manual", result: "confirmed" });
      expect(v!.note?.startsWith(DELEGATED_NOTE)).toBe(true);
      const audit = await getDb()
        .select({ action: adminAuditLog.action })
        .from(adminAuditLog)
        .where(eq(adminAuditLog.entityId, r.id));
      expect(audit.map((a) => a.action).sort()).toEqual([
        "opportunity.create",
        "opportunity.publish",
      ]);
    }

    // The entry whose excerpt was not on the page is a needs_info candidate, not a listing.
    const [pending] = await getDb()
      .select()
      .from(opportunityCandidates)
      .where(eq(opportunityCandidates.title, "Undergraduate Internship 2"));
    expect(pending).toMatchObject({
      status: "needs_info",
      origin: "admin_entry",
      opportunityId: null,
    });
    expect(pending!.reviewerNote).toContain("evidence excerpt not found");

    // A recurring program verified open today is accepting; one without an open cycle is upcoming.
    const statuses = await loaders.listPublishedOpportunities(
      parseOpportunityFilters({ q: `Curated Office ${run}` }),
      today,
    );
    const byTitle = Object.fromEntries(
      statuses.rows.map((r) => [r.title, listingStatus(r, { today, windowDays: r.windowDays })]),
    );
    expect(byTitle).toEqual({
      "Undergraduate Internship 1": "upcoming",
      "Undergraduate Internship 3": "accepting",
    });

    const again = await loadCurated(getDb(), {
      paths: [file],
      publish: true,
      actorId: null,
      today,
      fetcher,
    });
    expect(again).toMatchObject({ sourcesAdded: 0, created: 0, published: 0, alreadyPresent: 3 });
    const sources = await getDb()
      .select()
      .from(opportunitySources)
      .where(eq(opportunitySources.organization, `Curated Office ${run}`));
    expect(sources).toHaveLength(1);
  });

  it("without --publish leaves verified listings for an administrator; a blocked page is never published", async () => {
    const file = await writeFile("b.json", [entry(10, { title: "Fall Volunteer Program" })]);
    const blocked = await loadCurated(getDb(), {
      paths: [file],
      publish: true,
      actorId: null,
      today,
      fetcher: fakeFetcher({}),
    });
    expect(blocked).toMatchObject({ created: 0, sentToReview: 1 });

    const file2 = await writeFile("c.json", [entry(11, { title: "Spring Volunteer Program" })]);
    const draft = await loadCurated(getDb(), {
      paths: [file2],
      publish: false,
      actorId: null,
      today,
      fetcher: fakeFetcher({ [`https://curated-${run}.example.gov/internships`]: PAGE_TEXT }),
    });
    expect(draft).toMatchObject({ created: 1, published: 0 });
    const [r] = await getDb()
      .select()
      .from(legalOpportunities)
      .where(eq(legalOpportunities.title, "Spring Volunteer Program"));
    expect([r!.verificationStatus, r!.publicationStatus]).toEqual(["verified", "in_review"]);
  });

  it("rejects an invalid file without loading anything from it", async () => {
    const file = path.join(tmp, "bad.json");
    await fs.writeFile(
      file,
      JSON.stringify({
        batch: `bad-${run}`,
        sources: [],
        listings: [entry(20, { sourceUrl: "https://www.indeed.com/viewjob?jk=1" })],
      }),
    );
    const problems: string[] = [];
    const res = await loadCurated(getDb(), {
      paths: [file],
      publish: true,
      actorId: null,
      today,
      fetcher: fakeFetcher({}),
      onProblem: async (m) => {
        problems.push(m);
      },
    });
    expect(res).toMatchObject({ invalidFiles: 1, created: 0, sentToReview: 0 });
    expect(problems.join("\n")).toMatch(/job boards/);
  });
});

async function insertListing(over: Partial<typeof legalOpportunities.$inferInsert>) {
  const n = randomUUID().slice(0, 8);
  const values = {
    slug: `status-fixture-${n}`,
    organization: `Status Fixture ${run}`,
    title: `Program ${n}`,
    description: "Fixture listing for status tests.",
    category: "court_internship" as const,
    employerType: "court" as const,
    sourceUrl: `https://status-${n}.example.gov/`,
    sourceAuthority: 1,
    retrievedAt: new Date(),
    lastVerifiedAt: new Date(),
    verificationStatus: "verified" as const,
    publicationStatus: "published" as const,
    publishedAt: new Date(),
    dedupeKey: dedupeKey({ organization: "Status Fixture", title: n, url: null }),
    ...over,
  };
  const [row] = await getDb().insert(legalOpportunities).values(values).returning();
  return row!;
}

describe("committed civil-rights curated file", () => {
  it("loads as verified, unpublished listings and a second load changes nothing", async () => {
    const file = path.join(
      process.cwd(),
      "src/ingest/opportunities/curated/2026-12-civil-rights.json",
    );
    const data = JSON.parse(await fs.readFile(file, "utf8")) as {
      listings: {
        organization: string;
        title: string;
        sourceUrl: string;
        evidenceExcerpt: string;
      }[];
    };
    // Serve each official page as the excerpts the reviewer recorded, so no network is used.
    const pages: Record<string, string> = {};
    for (const l of data.listings)
      pages[l.sourceUrl] = `${pages[l.sourceUrl] ?? ""} ${l.evidenceExcerpt}`;
    const fetcher = fakeFetcher(pages);
    // The day the pages were read, so a deadline in the file is never "passed" for this test.
    const readDay = "2026-12-12";
    const first = await loadCurated(getDb(), {
      paths: [file],
      publish: false,
      actorId: null,
      today: readDay,
      fetcher,
    });
    expect(first).toMatchObject({ invalidFiles: 0, listings: data.listings.length, published: 0 });
    expect(first.created + first.alreadyPresent).toBe(data.listings.length);
    expect(first.sentToReview).toBe(0);

    const rows = await getDb()
      .select({
        title: legalOpportunities.title,
        organization: legalOpportunities.organization,
        verificationStatus: legalOpportunities.verificationStatus,
        publicationStatus: legalOpportunities.publicationStatus,
      })
      .from(legalOpportunities)
      .where(
        inArray(
          legalOpportunities.organization,
          data.listings.map((l) => l.organization),
        ),
      );
    for (const l of data.listings) {
      const r = rows.find((x) => x.title === l.title && x.organization === l.organization);
      expect(r, l.title).toBeDefined();
      expect(r!.verificationStatus).toBe("verified");
      expect(r!.publicationStatus).not.toBe("published");
    }

    const before = await counts();
    const again = await loadCurated(getDb(), {
      paths: [file],
      publish: false,
      actorId: null,
      today: readDay,
      fetcher,
    });
    expect(again).toMatchObject({
      sourcesAdded: 0,
      created: 0,
      published: 0,
      sentToReview: 0,
      alreadyPresent: data.listings.length,
    });
    expect(await counts()).toEqual(before);
  });
});

async function counts() {
  const q = async (t: string) =>
    (
      (await getDb().execute<{ n: number }>(sql.raw(`select count(*)::int as n from ${t}`)))
        .rows[0] as { n: number }
    ).n;
  return {
    listings: await q("legal_opportunities"),
    sources: await q("opportunity_sources"),
    candidates: await q("opportunity_candidates"),
    actions: await q("opportunity_review_actions"),
    verifications: await q("opportunity_verifications"),
  };
}

describe("listing status: SQL and TypeScript agree", () => {
  it("matches listingStatus for every combination that matters", async () => {
    const stale = new Date(Date.now() - 90 * 86_400_000);
    const cases: Partial<typeof legalOpportunities.$inferInsert>[] = [];
    for (const recurrence of ["recurring", "one_time", "unknown"] as const)
      for (const availability of ["accepting", "upcoming", "closed", "unknown"] as const)
        for (const deadline of [null, addDays(today, -1), today, addDays(today, 20)])
          for (const lastVerifiedAt of [new Date(), stale])
            cases.push({
              recurrence,
              availability,
              lastVerifiedAt,
              deadline,
              deadlineKind: deadline ? "fixed" : "rolling",
            });
    const ids: string[] = [];
    for (const c of cases) ids.push((await insertListing(c)).id);
    const status = loaders.listingStatusSql(today);
    const rows = await getDb()
      .select({ id: legalOpportunities.id, status })
      .from(legalOpportunities)
      .leftJoin(opportunitySources, eq(opportunitySources.id, legalOpportunities.sourceId))
      .where(inArray(legalOpportunities.id, ids));
    const full = await getDb()
      .select()
      .from(legalOpportunities)
      .where(inArray(legalOpportunities.id, ids));
    const sqlById = new Map(rows.map((r) => [r.id, r.status]));
    for (const o of full) {
      const ts = listingStatus(o, { today, windowDays: 30 });
      expect(sqlById.get(o.id), JSON.stringify([o.recurrence, o.availability, o.deadline])).toBe(
        ts,
      );
      // A recurring program is never accepting unless verified open within the window.
      if (o.recurrence === "recurring" && ts === "accepting") {
        expect(o.availability).toBe("accepting");
        expect(o.lastVerifiedAt!.getTime()).toBeGreaterThan(stale.getTime());
      }
    }
  });
});

describe("automated expiration", () => {
  it("closes passed fixed deadlines once, records why, never unpublishes, and keeps recurring programs visible as upcoming", async () => {
    const oneTime = await insertListing({
      recurrence: "one_time",
      availability: "accepting",
      deadlineKind: "fixed",
      deadline: addDays(today, -2),
      cycle: "Fall 2026",
    });
    const recurring = await insertListing({
      recurrence: "recurring",
      availability: "accepting",
      deadlineKind: "fixed",
      deadline: addDays(today, -1),
    });
    const dueToday = await insertListing({
      recurrence: "one_time",
      availability: "accepting",
      deadlineKind: "fixed",
      deadline: today,
    });
    const dry = await expireListings(getDb(), { today, dryRun: true });
    expect(dry.due).toBeGreaterThanOrEqual(2);
    expect(
      (
        await getDb().select().from(legalOpportunities).where(eq(legalOpportunities.id, oneTime.id))
      )[0]!.availability,
    ).toBe("accepting");

    const first = await expireListings(getDb(), { today });
    expect(first.expired).toBeGreaterThanOrEqual(2);
    const after = await getDb()
      .select()
      .from(legalOpportunities)
      .where(inArray(legalOpportunities.id, [oneTime.id, recurring.id, dueToday.id]));
    const by = new Map(after.map((r) => [r.id, r]));
    expect(by.get(oneTime.id)).toMatchObject({
      availability: "closed",
      publicationStatus: "published",
    });
    expect(by.get(oneTime.id)!.expiredAt).toBeInstanceOf(Date);
    expect(by.get(recurring.id)!.availability).toBe("closed");
    expect(by.get(dueToday.id)!.availability).toBe("accepting");
    const [action] = await getDb()
      .select()
      .from(opportunityReviewActions)
      .where(eq(opportunityReviewActions.opportunityId, oneTime.id));
    expect(action).toMatchObject({
      action: "expired",
      fromStatus: "accepting",
      toStatus: "closed",
    });
    expect(action!.note).toContain("Fall 2026");

    // Default directory: the one-time listing is hidden, the recurring one shows as upcoming.
    const visible = await loaders.listPublishedOpportunities(
      parseOpportunityFilters({ q: `Status Fixture ${run}`, status: "upcoming" }),
      today,
      500,
    );
    expect(visible.rows.map((r) => r.id)).toContain(recurring.id);
    const open = await loaders.listPublishedOpportunities(
      parseOpportunityFilters({ q: `Status Fixture ${run}` }),
      today,
      500,
    );
    expect(open.rows.map((r) => r.id)).not.toContain(oneTime.id);
    const closed = await loaders.listPublishedOpportunities(
      parseOpportunityFilters({ q: `Status Fixture ${run}`, status: "closed" }),
      today,
      500,
    );
    expect(closed.rows.map((r) => r.id)).toContain(oneTime.id);

    const second = await expireListings(getDb(), { today });
    const actions = await getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(opportunityReviewActions)
      .where(eq(opportunityReviewActions.opportunityId, oneTime.id));
    expect(actions[0]!.n).toBe(1);
    expect(second.expired).toBe(0);
  });
});
