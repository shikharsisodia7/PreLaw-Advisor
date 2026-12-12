import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  adminAuditLog,
  issueReports,
  legalOpportunities,
  opportunityCandidates,
  opportunityListingRevisions,
  opportunityReviewActions,
  opportunitySources,
  opportunityVerifications,
  savedOpportunities,
  userRoles,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import { dbErrorMessage } from "@/ingest/store";
import type { FetchResult } from "@/ingest/http";
import {
  addDays,
  displayAvailability,
  displayDeadline,
  listingClosure,
} from "@/lib/opportunities/availability";
import { parseOpportunityFilters } from "@/lib/opportunities/filters";
import { trackedDates } from "@/lib/opportunities/tracking";
import { createUser } from "./helpers";

// Identity comes only from the (mocked) session; roles are read from user_roles.
const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
class RedirectSignal extends Error {
  constructor(public url: string) {
    super(`REDIRECT ${url}`);
  }
}
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/session", async () => {
  const { getDb: db } = await import("@/lib/db/client");
  const { userRoles: roles } = await import("@/db/schema");
  const { eq: eqFn } = await import("drizzle-orm");
  const getUserRoles = async (id: string) =>
    new Set((await db().select().from(roles).where(eqFn(roles.userId, id))).map((r) => r.role));
  return {
    getSessionUser: async () => session.current,
    getUserRoles,
    requireUser: async () => session.current,
    assertAdmin: async () => {
      if (!session.current || !(await getUserRoles(session.current.id)).has("admin"))
        throw new Error("Not authorized");
      return session.current;
    },
  };
});

/** True when the URL's host is `domain` or a subdomain of it. */
function hostIs(url: string, domain: string): boolean {
  const h = new URL(url).hostname;
  return h === domain || h.endsWith(`.${domain}`);
}

const A = await import("@/server/actions/opportunities");
const { submitIssueReport } = await import("@/server/actions/issues");
const loaders = await import("@/server/opportunities");
const { dashboardExtras } = await import("@/server/workspace-queries");
const { notificationsFor } = await import("@/server/notifications");
const { discoverFromRegistry, reverifyDue } = await import("@/ingest/opportunities/pipeline");
const { seedRegistry, REGISTRY_SEED } = await import("@/ingest/opportunities/registry-seed");

type U = Awaited<ReturnType<typeof createUser>>;
let admin: U, reviewer: U, student: U, other: U;
const today = todayIn(DEFAULT_TIME_ZONE);
let seq = 0;

async function rejects(p: Promise<unknown>, re: RegExp) {
  let err: unknown = null;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err, "expected rejection").not.toBeNull();
  expect(`${dbErrorMessage(err)} ${(err as Error).message}`).toMatch(re);
}

function as(u: U | null) {
  session.current = u;
}

function listingInput(over: Record<string, unknown> = {}) {
  seq++;
  return {
    organization: `Fixture Court ${seq}`,
    title: `Undergraduate Internship ${seq}`,
    description: "Summarized from the official page for a test.",
    category: "court_internship",
    employerType: "court",
    workMode: "in_person",
    compensation: "unpaid",
    terms: ["summer"],
    commitment: "part_time",
    classYears: ["junior", "senior"],
    undergradEligible: "yes",
    deadlineKind: "fixed",
    deadline: addDays(today, 30),
    applicationUrl: `https://court${seq}.example.gov/apply`,
    sourceUrl: `https://court${seq}.example.gov/internships`,
    sourceAuthority: "1",
    availability: "unknown",
    practiceAreaIds: [],
    ...over,
  };
}

/** Candidate (student suggestion) -> listing (reviewer). Optionally verified and published. */
async function makeListing(
  opts: { verify?: boolean; publish?: boolean; over?: Record<string, unknown> } = {},
) {
  const input = listingInput(opts.over);
  as(student);
  const s = await A.suggestOpportunity({ url: input.sourceUrl as string });
  expect(s.ok, JSON.stringify(s)).toBe(true);
  const candidateId = (s as { data: { id: string } }).data.id;
  as(reviewer);
  const res = await A.createListingFromCandidate(
    candidateId,
    input,
    opts.verify || opts.publish ? { confirmRead: true, readOn: today } : null,
  );
  expect(res.ok, JSON.stringify(res)).toBe(true);
  const id = (res as { data: { id: string } }).data.id;
  if (opts.publish) {
    as(admin);
    const p = await A.publishListing(id);
    expect(p.ok, JSON.stringify(p)).toBe(true);
  }
  const [row] = await getDb()
    .select()
    .from(legalOpportunities)
    .where(eq(legalOpportunities.id, id));
  return { ...row!, candidateId, input };
}

const okPage = (url: string, html: string): FetchResult => ({
  ok: true,
  url,
  finalUrl: url,
  status: 200,
  contentType: "text/html",
  body: Buffer.from(html),
  retrievedAt: new Date(),
});
const failed = (url: string, status: number | null, code = "http_error"): FetchResult =>
  ({ ok: false, url, status, code, message: "test failure" }) as FetchResult;

beforeAll(async () => {
  admin = await createUser("opp-admin");
  reviewer = await createUser("opp-reviewer");
  student = await createUser("opp-student");
  other = await createUser("opp-other");
  await getDb()
    .insert(userRoles)
    .values([
      { userId: admin.id, role: "admin" },
      { userId: reviewer.id, role: "data_reviewer" },
    ]);
});
beforeEach(async () => {
  session.current = null;
  // Suggestions are rate limited per user; tests make many.
  await getDb().execute(sql`delete from rate_limits where key like 'opp-suggest:%'`);
});
afterAll(async () => {
  await getPool().end();
});

describe("roles", () => {
  it("a non-reviewer cannot review, verify, edit or manage sources", async () => {
    as(student);
    const s = await A.suggestOpportunity({ url: "https://norole.example.org/internship" });
    expect(s.ok).toBe(true);
    const cid = (s as { data: { id: string } }).data.id;
    as(other);
    expect(
      (await A.decideCandidate({ candidateId: cid, decision: "rejected", note: "x" })).ok,
    ).toBe(false);
    expect((await A.createListingFromCandidate(cid, listingInput(), null)).ok).toBe(false);
    expect((await A.addLead({ url: "https://x.example.org/a" })).ok).toBe(false);
    expect(
      (
        await A.saveSource(null, {
          organization: "X",
          name: "Y",
          url: "https://x.example.org/",
          sourceType: "court",
          authorityLevel: "1",
          automatedAccess: "allowed",
          verificationFrequencyDays: "30",
          active: true,
        })
      ).ok,
    ).toBe(false);
    as(null);
    expect((await A.decideCandidate({ candidateId: cid, decision: "in_review" })).ok).toBe(false);
    const [c] = await getDb()
      .select()
      .from(opportunityCandidates)
      .where(eq(opportunityCandidates.id, cid));
    expect(c!.status).toBe("new");
  });

  it("a data_reviewer can review and verify but cannot publish or unpublish", async () => {
    const l = await makeListing({ verify: true });
    expect(l.verificationStatus).toBe("verified");
    expect(l.publicationStatus).toBe("in_review");
    as(reviewer);
    const pub = await A.publishListing(l.id);
    expect(pub.ok).toBe(false);
    const [still] = await getDb()
      .select()
      .from(legalOpportunities)
      .where(eq(legalOpportunities.id, l.id));
    expect(still!.publicationStatus).toBe("in_review");
    as(admin);
    expect((await A.publishListing(l.id)).ok).toBe(true);
    as(reviewer);
    expect((await A.unpublishListing(l.id, "trying")).ok).toBe(false);
    // Reviewers can still record checks on a published listing.
    expect((await A.recordManualCheck({ opportunityId: l.id, result: "confirmed" })).ok).toBe(true);
  });
});

describe("publication", () => {
  it("unverified records cannot be published (action and database constraint)", async () => {
    const l = await makeListing();
    expect(l.verificationStatus).toBe("pending_review");
    as(admin);
    const res = await A.publishListing(l.id);
    expect(res.ok).toBe(false);
    await rejects(
      getDb()
        .update(legalOpportunities)
        .set({ publicationStatus: "published", publishedAt: new Date() })
        .where(eq(legalOpportunities.id, l.id)),
      /legal_opportunities_published_verified/,
    );
    // "Accepting" without a verification date is refused by the database too.
    await rejects(
      getDb()
        .update(legalOpportunities)
        .set({ availability: "accepting" })
        .where(eq(legalOpportunities.id, l.id)),
      /legal_opportunities_accepting_verified/,
    );
    // ... and by the action.
    as(reviewer);
    expect((await A.updateListing(l.id, { ...l.input, availability: "accepting" })).ok).toBe(false);
  });

  it("publish and unpublish write review actions and the admin audit log", async () => {
    const l = await makeListing({ publish: true });
    as(admin);
    expect((await A.unpublishListing(l.id, "")).ok).toBe(false); // a reason is required
    expect((await A.unpublishListing(l.id, "Program paused per official page")).ok).toBe(true);
    const actions = await getDb()
      .select()
      .from(opportunityReviewActions)
      .where(eq(opportunityReviewActions.opportunityId, l.id));
    const kinds = actions.map((a) => a.action);
    expect(kinds).toEqual(
      expect.arrayContaining(["approved", "verified", "published", "unpublished"]),
    );
    const pub = actions.find((a) => a.action === "published")!;
    expect(pub.actorId).toBe(admin.id);
    expect([pub.fromStatus, pub.toStatus]).toEqual(["in_review", "published"]);
    const unpub = actions.find((a) => a.action === "unpublished")!;
    expect(unpub.note).toBe("Program paused per official page");
    const audit = await getDb()
      .select()
      .from(adminAuditLog)
      .where(
        and(eq(adminAuditLog.entityTable, "legal_opportunities"), eq(adminAuditLog.entityId, l.id)),
      );
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        "opportunity.create",
        "opportunity.publish",
        "opportunity.unpublish",
      ]),
    );
  });

  it("review actions are append-only (UPDATE and DELETE raise)", async () => {
    const [row] = await getDb().select().from(opportunityReviewActions).limit(1);
    expect(row).toBeTruthy();
    await rejects(
      getDb()
        .update(opportunityReviewActions)
        .set({ note: "rewritten" })
        .where(eq(opportunityReviewActions.id, row!.id)),
      /append-only/,
    );
    await rejects(
      getDb().delete(opportunityReviewActions).where(eq(opportunityReviewActions.id, row!.id)),
      /append-only/,
    );
  });

  it("edits record a field diff", async () => {
    const l = await makeListing({ verify: true });
    as(reviewer);
    expect(
      (
        await A.updateListing(l.id, {
          ...l.input,
          compensation: "stipend",
          compensationText: "$500",
        })
      ).ok,
    ).toBe(true);
    const [edit] = await getDb()
      .select()
      .from(opportunityReviewActions)
      .where(
        and(
          eq(opportunityReviewActions.opportunityId, l.id),
          eq(opportunityReviewActions.action, "edited"),
        ),
      );
    expect(edit!.diff).toMatchObject({ compensation: { from: "unpaid", to: "stipend" } });
  });
});

describe("validation and display rules", () => {
  it("invalid URLs are rejected by actions and the database", async () => {
    as(student);
    for (const url of [
      "javascript:alert(1)",
      "ftp://example.org/x",
      "not a url",
      "https://localhost/x",
    ])
      expect((await A.suggestOpportunity({ url })).ok, url).toBe(false);
    const s = await A.suggestOpportunity({ url: "https://valid.example.org/program" });
    const cid = (s as { data: { id: string } }).data.id;
    as(reviewer);
    const bad = await A.createListingFromCandidate(
      cid,
      listingInput({ applicationUrl: "javascript:alert(1)" }),
      null,
    );
    expect(bad.ok).toBe(false);
    await rejects(
      getDb()
        .insert(opportunityCandidates)
        .values({ origin: "admin_entry", url: "ftp://example.org/x" }),
      /opportunity_candidates_url/,
    );
    await rejects(
      getDb().insert(opportunitySources).values({
        organization: "x",
        name: "y",
        url: "file:///etc/passwd",
        sourceType: "other",
        authorityLevel: 1,
      }),
      /opportunity_sources_url/,
    );
  });

  it("a passed deadline is never accepting and cannot be published or verified as accepting", async () => {
    const l = await makeListing({ verify: true, over: { availability: "accepting" } });
    as(admin);
    expect((await A.publishListing(l.id)).ok).toBe(true);
    // The deadline passes after publication.
    await getDb()
      .update(legalOpportunities)
      .set({ deadline: addDays(today, -1) })
      .where(eq(legalOpportunities.id, l.id));
    const pub = await loaders.getPublishedOpportunity(l.slug);
    expect(pub!.availability).toBe("accepting");
    const shown = displayAvailability(pub!, { today, windowDays: pub!.windowDays });
    expect(shown.kind).toBe("deadline_passed");
    expect(shown.label).toBe("Deadline passed");
    const accepting = await loaders.listPublishedOpportunities(
      parseOpportunityFilters({ accepting: "1" }),
      today,
      500,
    );
    expect(accepting.rows.map((r) => r.id)).not.toContain(l.id);
    as(reviewer);
    expect(
      (
        await A.verifyListing(
          l.id,
          { confirmRead: true, readOn: today },
          { availability: "accepting" },
        )
      ).ok,
    ).toBe(false);
    const draft = await makeListing({ verify: true, over: { deadline: addDays(today, -2) } });
    as(admin);
    expect((await A.publishListing(draft.id)).ok).toBe(false);
  });

  it("a listing with no published deadline renders 'Not published'", async () => {
    const l = await makeListing({
      publish: true,
      over: { deadlineKind: "not_published", deadline: "" },
    });
    const pub = await loaders.getPublishedOpportunity(l.slug);
    expect(pub!.deadline).toBeNull();
    expect(displayDeadline(pub!)).toBe("Not published");
    await rejects(
      getDb()
        .update(legalOpportunities)
        .set({ deadlineKind: "fixed" })
        .where(eq(legalOpportunities.id, l.id)),
      /legal_opportunities_deadline_fixed/,
    );
  });

  it("verification requires the read-the-page confirmation with a real date", async () => {
    const l = await makeListing();
    as(reviewer);
    expect((await A.verifyListing(l.id, { confirmRead: false, readOn: today })).ok).toBe(false);
    expect((await A.verifyListing(l.id, { confirmRead: true, readOn: addDays(today, 1) })).ok).toBe(
      false,
    );
    expect((await A.verifyListing(l.id, { confirmRead: true, readOn: "12/01/2026" })).ok).toBe(
      false,
    );
    expect((await A.verifyListing(l.id, { confirmRead: true, readOn: today })).ok).toBe(true);
  });
});

describe("duplicates", () => {
  it("flags duplicate suggestions and refuses a second listing with the same key", async () => {
    const l = await makeListing({ verify: true });
    as(other);
    const again = await A.suggestOpportunity({ url: `${l.input.applicationUrl}/` });
    expect(again.ok).toBe(true);
    const [c] = await getDb()
      .select()
      .from(opportunityCandidates)
      .where(eq(opportunityCandidates.id, (again as { data: { id: string } }).data.id));
    expect(c!.duplicateOfOpportunityId).toBe(l.id);
    const dups = await loaders.possibleDuplicates(
      { organization: null, title: null, url: c!.url },
      c!.id,
    );
    expect(dups.listings.map((d) => d.item.id)).toContain(l.id);
    as(reviewer);
    const second = await A.createListingFromCandidate(c!.id, l.input, null);
    expect(second.ok).toBe(false);
    // Merge: mark duplicate of the listing (links the candidate to it).
    expect(
      (
        await A.decideCandidate({
          candidateId: c!.id,
          decision: "duplicate",
          duplicateOfOpportunityId: l.id,
        })
      ).ok,
    ).toBe(true);
    const [merged] = await getDb()
      .select()
      .from(opportunityCandidates)
      .where(eq(opportunityCandidates.id, c!.id));
    expect([merged!.status, merged!.opportunityId]).toEqual(["duplicate", l.id]);
  });
});

describe("student error reports", () => {
  it("land in issue_reports with the opportunity id", async () => {
    const l = await makeListing({ publish: true });
    as(student);
    const fd = new FormData();
    fd.set("opportunity", l.slug);
    fd.set("category", "opportunity_closed");
    fd.set("description", "The official page now says applications are closed.");
    fd.set("section", "experience");
    fd.set("pagePath", `/experience/${l.slug}`);
    fd.set("startedAt", String(Date.now() - 10_000));
    let url = "";
    try {
      await submitIssueReport(fd);
    } catch (e) {
      url = (e as RedirectSignal).url;
    }
    expect(url).toMatch(new RegExp(`^/experience/${l.slug}/report\\?ok=1&n=\\d+`));
    const [r] = await getDb()
      .select()
      .from(issueReports)
      .where(eq(issueReports.opportunityId, l.id));
    expect(r!.category).toBe("opportunity_closed");
    expect(r!.reporterUserId).toBe(student.id);
    const [ra] = await getDb()
      .select()
      .from(opportunityReviewActions)
      .where(
        and(
          eq(opportunityReviewActions.opportunityId, l.id),
          eq(opportunityReviewActions.action, "report_received"),
        ),
      );
    expect(ra!.note).toContain(`#${r!.number}`);
    // Reports cannot point at unpublished listings.
    const draft = await makeListing();
    fd.set("opportunity", draft.slug);
    let url2 = "";
    try {
      await submitIssueReport(fd);
    } catch (e) {
      url2 = (e as RedirectSignal).url;
    }
    expect(url2).toMatch(/error=/);
    expect(
      await getDb().select().from(issueReports).where(eq(issueReports.opportunityId, draft.id)),
    ).toHaveLength(0);
  });
});

describe("saved opportunities (RLS)", () => {
  it("are private to their owner and only published listings can be saved", async () => {
    const l = await makeListing({ publish: true });
    const draft = await makeListing({ verify: true });
    as(student);
    expect((await A.saveOpportunity(l.id)).ok).toBe(true);
    expect((await A.saveOpportunity(draft.id)).ok).toBe(false);
    const mine = await loaders.listSavedOpportunities(student.id);
    const entry = mine.find((m) => m.opportunityId === l.id)!;
    expect(entry.listing?.slug).toBe(l.slug);
    expect(
      (
        await A.updateSavedOpportunity({
          id: entry.id,
          status: "applying",
          notes: "Draft cover letter",
        })
      ).ok,
    ).toBe(true);

    as(other);
    expect(
      await withUserScope(other.id, (tx) => tx.select().from(savedOpportunities)),
    ).toHaveLength(0);
    expect((await A.updateSavedOpportunity({ id: entry.id, status: "applied" })).ok).toBe(false);
    expect((await A.removeSavedOpportunity(entry.id)).ok).toBe(false);
    await rejects(
      withUserScope(other.id, (tx) =>
        tx.insert(savedOpportunities).values({ userId: student.id, opportunityId: l.id }),
      ),
      /row-level security/i,
    );
    // Even the owner cannot attach an unpublished listing directly.
    await rejects(
      withUserScope(student.id, (tx) =>
        tx.insert(savedOpportunities).values({ userId: student.id, opportunityId: draft.id }),
      ),
      /row-level security/i,
    );
    const [unchanged] = await getDb()
      .select()
      .from(savedOpportunities)
      .where(eq(savedOpportunities.id, entry.id));
    expect([unchanged!.status, unchanged!.notes]).toEqual(["applying", "Draft cover letter"]);

    // Unpublishing is shown on the owner's list; status edits are then refused.
    as(admin);
    expect((await A.unpublishListing(l.id, "Closed for the year")).ok).toBe(true);
    const after = (await loaders.listSavedOpportunities(student.id)).find(
      (m) => m.id === entry.id,
    )!;
    expect(after.listing).toBeNull();
    expect(after.gone).toMatchObject({ title: l.title, publicationStatus: "unpublished" });
    as(student);
    expect((await A.updateSavedOpportunity({ id: entry.id, status: "applied" })).ok).toBe(false);
    expect((await A.removeSavedOpportunity(entry.id)).ok).toBe(true);
  });
});

describe("saved opportunities: application tracking", () => {
  it("records status, own deadline and applied date privately; dates reach the calendar and notifications", async () => {
    const l = await makeListing({ publish: true, over: { deadline: addDays(today, 10) } });
    as(student);
    expect((await A.saveOpportunity(l.id)).ok).toBe(true);
    const entry = (await loaders.listSavedOpportunities(student.id)).find(
      (m) => m.opportunityId === l.id,
    )!;
    expect(entry.status).toBe("interested");
    expect(
      (
        await A.updateSavedOpportunity({
          id: entry.id,
          status: "applying",
          ownDeadline: addDays(today, 5),
          notes: "Ask for a letter",
        })
      ).ok,
    ).toBe(true);
    // A future "applied on" date is refused; a bad status is refused.
    expect(
      (
        await A.updateSavedOpportunity({
          id: entry.id,
          status: "applied",
          appliedOn: addDays(today, 1),
        })
      ).ok,
    ).toBe(false);
    expect((await A.updateSavedOpportunity({ id: entry.id, status: "hired" })).ok).toBe(false);

    const mine = (await loaders.listSavedOpportunities(student.id)).find((m) => m.id === entry.id)!;
    expect([mine.status, mine.ownDeadline, mine.appliedOn]).toEqual([
      "applying",
      addDays(today, 5),
      null,
    ]);
    const dates = trackedDates([mine], today);
    expect(dates.map((d) => [d.kind, d.date])).toEqual([
      ["own_deadline", addDays(today, 5)],
      ["listing_deadline", addDays(today, 10)],
    ]);
    const notes = await notificationsFor(student.id, today);
    expect(notes.some((n) => n.kind === "opportunity_target" && n.date === addDays(today, 5))).toBe(
      true,
    );
    expect(notes.some((n) => n.kind === "opportunity_deadline" && n.title === l.title)).toBe(true);

    // Another user sees nothing and cannot change the row (RLS).
    as(other);
    expect((await loaders.listSavedOpportunities(other.id)).map((r) => r.id)).not.toContain(
      entry.id,
    );
    expect(
      (await A.updateSavedOpportunity({ id: entry.id, status: "accepted", ownDeadline: today })).ok,
    ).toBe(false);
    const rows = await withUserScope(other.id, (tx) =>
      tx
        .update(savedOpportunities)
        .set({ ownDeadline: today })
        .where(eq(savedOpportunities.id, entry.id))
        .returning({ id: savedOpportunities.id }),
    );
    expect(rows).toHaveLength(0);

    // Once applied, the listing deadline and target date stop producing reminders.
    as(student);
    expect(
      (await A.updateSavedOpportunity({ id: entry.id, status: "applied", appliedOn: today })).ok,
    ).toBe(true);
    const applied = (await loaders.listSavedOpportunities(student.id)).find(
      (m) => m.id === entry.id,
    )!;
    expect(applied.appliedOn).toBe(today);
    expect(trackedDates([applied], today)).toEqual([]);
    const after = await notificationsFor(student.id, today);
    expect(after.some((n) => n.kind === "opportunity_target" && n.key.endsWith(entry.id))).toBe(
      false,
    );
  });
});

describe("public loaders", () => {
  it("never return unpublished listings", async () => {
    const pub = await makeListing({ publish: true });
    const draft = await makeListing({ verify: true });
    const pending = await makeListing();
    const all = await loaders.listPublishedOpportunities(parseOpportunityFilters({}), today, 1000);
    const ids = all.rows.map((r) => r.id);
    expect(ids).toContain(pub.id);
    expect(ids).not.toContain(draft.id);
    expect(ids).not.toContain(pending.id);
    const statuses = await getDb()
      .select({ s: legalOpportunities.publicationStatus })
      .from(legalOpportunities)
      .where(
        sql`${legalOpportunities.id} in ${ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]}`,
      );
    expect(new Set(statuses.map((s) => s.s))).toEqual(new Set(["published"]));
    expect(await loaders.getPublishedOpportunity(draft.slug)).toBeNull();
    expect(await loaders.getPublishedOpportunity(pending.slug)).toBeNull();
    const byName = await loaders.listPublishedOpportunities(
      parseOpportunityFilters({ q: draft.organization }),
      today,
    );
    expect(byName.rows).toHaveLength(0);
    // The app role sees published rows only, even without the explicit filter.
    const viaRls = await withUserScope(student.id, (tx) =>
      tx.select({ id: legalOpportunities.id }).from(legalOpportunities),
    );
    expect(viaRls.map((r) => r.id)).not.toContain(draft.id);
    const facets = await loaders.publishedFacets(today);
    // The default directory shows open listings only; facets count the same set.
    expect(facets.openTotal).toBe(all.total);
    const everything = await loaders.listPublishedOpportunities(
      parseOpportunityFilters({ closed: "1" }),
      today,
      1000,
    );
    expect(facets.total).toBe(everything.total);
  });

  it("filters by the owner's list", async () => {
    const l = await makeListing({
      publish: true,
      over: {
        state: "CA",
        city: "Sacramento",
        workMode: "hybrid",
        commitment: "full_time",
        terms: ["fall"],
      },
    });
    const f = (sp: Record<string, string>) =>
      loaders
        .listPublishedOpportunities(parseOpportunityFilters(sp), today, 1000)
        .then((r) => r.rows.map((x) => x.id));
    expect(
      await f({
        state: "CA",
        city: "sacra",
        mode: "hybrid",
        term: "fall",
        commitment: "full_time",
      }),
    ).toContain(l.id);
    expect(await f({ state: "NY" })).not.toContain(l.id);
    expect(await f({ pay: "unpaid", undergrad: "1", year: "junior", majorReq: "none" })).toContain(
      l.id,
    );
    expect(await f({ pay: "paid" })).not.toContain(l.id);
    expect(await f({ before: addDays(today, 31) })).toContain(l.id);
    expect(await f({ before: addDays(today, 10) })).not.toContain(l.id);
    expect(await f({ expReq: "has" })).not.toContain(l.id);
    expect(await f({ category: "court_internship", employer: "court" })).toContain(l.id);
  });
});

describe("registry, discovery and re-verification", () => {
  it("seeds the registry idempotently and discovery creates candidates only, skipping manual-only sources", async () => {
    const db = getDb();
    const added = await seedRegistry(db);
    expect(added).toBe(REGISTRY_SEED.length);
    expect(await seedRegistry(db)).toBe(0);
    expect(
      (
        await db
          .select()
          .from(opportunitySources)
          .where(eq(opportunitySources.automatedAccess, "allowed"))
      ).length,
    ).toBeGreaterThan(0);
    const listingsBefore = (await db.select({ id: legalOpportunities.id }).from(legalOpportunities))
      .length;

    const fetched: string[] = [];
    const fetcher = async (url: string): Promise<FetchResult> => {
      fetched.push(url);
      if (hostIs(url, "house.gov")) return failed(url, 503);
      const host = new URL(url).origin;
      return okPage(
        url,
        `<html><head><title>Program</title></head><body><h1>Student Programs</h1>
         <a href="${host}/interns/undergraduate-internship">Undergraduate Internship Program</a>
         <a href="${host}/privacy">Privacy</a></body></html>`,
      );
    };
    const first = await discoverFromRegistry(db, { fetcher });
    expect(fetched.some((u) => hostIs(u, "lsac.org"))).toBe(false);
    expect(first.sourcesSkipped.some((s) => hostIs(s.url, "lsac.org"))).toBe(true);
    expect(first.sourcesFailed).toBe(1);
    expect(first.candidatesCreated).toBeGreaterThan(0);
    const [house] = await db
      .select()
      .from(opportunitySources)
      .where(sql`${opportunitySources.url} like '%house.gov%'`);
    expect(house!.consecutiveFailures).toBe(1);
    expect(house!.lastFailureReason).toMatch(/HTTP 503/);
    // Re-running finds the same leads and creates nothing new.
    const second = await discoverFromRegistry(db, { fetcher });
    expect(second.candidatesCreated).toBe(0);
    expect(second.duplicatesSkipped).toBeGreaterThan(0);
    const discovered = await db
      .select()
      .from(opportunityCandidates)
      .where(eq(opportunityCandidates.origin, "discovery"));
    expect(discovered.every((c) => c.status === "new" && c.opportunityId === null)).toBe(true);
    expect(await db.select({ id: legalOpportunities.id }).from(legalOpportunities)).toHaveLength(
      listingsBefore,
    );
  });

  it("--seed-registry is insert-only and idempotent by normalized URL, and keeps admin edits", async () => {
    const db = getDb();
    // Already seeded by the previous test.
    expect(await seedRegistry(db, { dryRun: true })).toBe(0);
    const [seeded] = await db
      .select()
      .from(opportunitySources)
      .where(eq(opportunitySources.url, REGISTRY_SEED[0]!.url));
    // An administrator saves the same page with a different spelling and deactivates it.
    const variant = REGISTRY_SEED[0]!.url.replace("://www.", "://") + "/";
    await db
      .update(opportunitySources)
      .set({ url: variant, active: false, automatedAccess: "disallowed" })
      .where(eq(opportunitySources.id, seeded!.id));
    const counts = async () => ({
      sources: (await db.select({ id: opportunitySources.id }).from(opportunitySources)).length,
      listings: (await db.select({ id: legalOpportunities.id }).from(legalOpportunities)).length,
      candidates: (await db.select({ id: opportunityCandidates.id }).from(opportunityCandidates))
        .length,
    });
    const before = await counts();
    expect(await seedRegistry(db)).toBe(0);
    expect(await counts()).toEqual(before);
    const [after] = await db
      .select()
      .from(opportunitySources)
      .where(eq(opportunitySources.id, seeded!.id));
    expect([after!.url, after!.active, after!.automatedAccess]).toEqual([
      variant,
      false,
      "disallowed",
    ]);
    // A dry run counts missing entries without writing them.
    const [lsac] = await db
      .select()
      .from(opportunitySources)
      .where(sql`${opportunitySources.url} like '%lsac.org%'`);
    await db.delete(opportunitySources).where(eq(opportunitySources.id, lsac!.id));
    expect(await seedRegistry(db, { dryRun: true })).toBe(1);
    expect((await counts()).sources).toBe(before.sources - 1);
    expect(await seedRegistry(db)).toBe(1);
    const [back] = await db
      .select()
      .from(opportunitySources)
      .where(sql`${opportunitySources.url} like '%lsac.org%'`);
    expect(back!.automatedAccess).toBe("disallowed");
    expect(back!.createdBy).toBeNull();
  });

  it("a failed re-verification never closes or unpublishes a listing; repeated failures flag it", async () => {
    const db = getDb();
    const [src] = await db
      .insert(opportunitySources)
      .values({
        organization: "Reverify Court",
        name: "Internships",
        url: "https://reverify.example.gov/internships",
        sourceType: "court",
        authorityLevel: 1,
        automatedAccess: "allowed",
        verificationFrequencyDays: 30,
      })
      .returning();
    const l = await makeListing({
      publish: true,
      over: { sourceId: src!.id, availability: "accepting" },
    });
    const before = (
      await db.select().from(legalOpportunities).where(eq(legalOpportunities.id, l.id))
    )[0]!;
    for (let i = 0; i < 3; i++) {
      await db
        .update(legalOpportunities)
        .set({ nextCheckDue: today })
        .where(eq(legalOpportunities.id, l.id));
      const s = await reverifyDue(db, {
        today,
        fetcher: async (url) => (i === 1 ? failed(url, 404) : failed(url, null, "timeout")),
      });
      expect(s.failed).toBeGreaterThanOrEqual(1);
    }
    const [after] = await db
      .select()
      .from(legalOpportunities)
      .where(eq(legalOpportunities.id, l.id));
    expect(after!.publicationStatus).toBe("published");
    expect(after!.availability).toBe("accepting");
    expect(after!.verificationStatus).toBe("verified");
    expect(after!.lastVerifiedAt?.getTime()).toBe(before.lastVerifiedAt?.getTime());
    expect(after!.consecutiveCheckFailures).toBe(3);
    expect(after!.nextCheckDue).toBe(addDays(today, 7));
    // The latest automated check is recorded separately and is not a verification.
    expect(after!.lastAutoCheckResult).toBe("fetch_failed");
    expect(after!.lastAutoCheckAt).toBeInstanceOf(Date);
    const checks = await db
      .select()
      .from(opportunityVerifications)
      .where(
        and(
          eq(opportunityVerifications.opportunityId, l.id),
          eq(opportunityVerifications.method, "automated_fetch"),
        ),
      );
    expect(checks.map((c) => c.result).sort()).toEqual([
      "fetch_failed",
      "fetch_failed",
      "not_found",
    ]);
    const q = await loaders.getReviewQueues(today);
    expect(q.failing.map((x) => x.id)).toContain(l.id);

    // A successful automated fetch resets the counter but does not refresh "last verified".
    await db
      .update(legalOpportunities)
      .set({ nextCheckDue: today })
      .where(eq(legalOpportunities.id, l.id));
    await reverifyDue(db, {
      today,
      fetcher: async (url) => okPage(url, "<html><body>ok</body></html>"),
    });
    const [ok] = await db.select().from(legalOpportunities).where(eq(legalOpportunities.id, l.id));
    expect(ok!.consecutiveCheckFailures).toBe(0);
    expect(ok!.lastVerifiedAt?.getTime()).toBe(before.lastVerifiedAt?.getTime());
    expect(ok!.lastAutoCheckResult).toBe("confirmed");
    expect(ok!.verifiedBy).toBe(before.verifiedBy);
    expect(ok!.nextCheckDue).toBe(addDays(today, 30));
  });

  it("listings from manual-only sources are skipped by re-verification", async () => {
    const db = getDb();
    const [src] = await db
      .insert(opportunitySources)
      .values({
        organization: "Manual Only Org",
        name: "Program",
        url: "https://manual.example.org/program",
        sourceType: "nonprofit",
        authorityLevel: 1,
        automatedAccess: "unknown",
      })
      .returning();
    const l = await makeListing({ publish: true, over: { sourceId: src!.id } });
    await db
      .update(legalOpportunities)
      .set({ nextCheckDue: today })
      .where(eq(legalOpportunities.id, l.id));
    const calls: string[] = [];
    await reverifyDue(db, {
      today,
      fetcher: async (url) => {
        calls.push(url);
        return failed(url, 500);
      },
    });
    expect(
      calls.some((u) => u.includes("court") && u.includes(String(l.input.applicationUrl))),
    ).toBe(false);
    expect(calls).not.toContain(l.input.applicationUrl);
    const [after] = await db
      .select()
      .from(legalOpportunities)
      .where(eq(legalOpportunities.id, l.id));
    expect(after!.consecutiveCheckFailures).toBe(0);
  });
});

describe("policy: reviewer edits to published listings need an administrator", () => {
  it("a reviewer's edit is held as a pending revision; the live listing changes only when an admin approves", async () => {
    const l = await makeListing({ publish: true });
    as(reviewer);
    const res = await A.updateListing(l.id, {
      ...l.input,
      title: `${l.title} (renamed)`,
      compensation: "stipend",
      compensationText: "$1,000",
    });
    expect(res.ok, JSON.stringify(res)).toBe(true);
    expect((res as { data: { pending: boolean } }).data.pending).toBe(true);
    // Live content is unchanged, on the owner connection and through the public loader.
    const live = await loaders.getPublishedOpportunity(l.slug);
    expect([live!.title, live!.compensation]).toEqual([l.title, "unpaid"]);
    const [pending] = await getDb()
      .select()
      .from(opportunityListingRevisions)
      .where(eq(opportunityListingRevisions.opportunityId, l.id));
    expect(pending!.status).toBe("pending");
    expect(Object.keys(pending!.diff).sort()).toEqual([
      "compensation",
      "compensationText",
      "title",
    ]);
    expect(pending!.submittedBy).toBe(reviewer.id);

    // A reviewer cannot approve or reject; the listing is still unchanged.
    expect((await A.approveListingRevision(pending!.id)).ok).toBe(false);
    expect((await A.rejectListingRevision(pending!.id, "no")).ok).toBe(false);

    // A newer reviewer edit supersedes the older pending one (one pending per listing).
    const again = await A.updateListing(l.id, {
      ...l.input,
      title: `${l.title} (renamed)`,
      compensation: "stipend",
      compensationText: "$1,200",
    });
    expect(again.ok).toBe(true);
    const revs = await getDb()
      .select()
      .from(opportunityListingRevisions)
      .where(eq(opportunityListingRevisions.opportunityId, l.id));
    expect(revs.map((r) => r.status).sort()).toEqual(["pending", "superseded"]);
    const current = revs.find((r) => r.status === "pending")!;
    const detail = await loaders.getListingDetail(l.id);
    expect(detail!.pendingRevision?.r.id).toBe(current.id);
    const queues = await loaders.getReviewQueues(today);
    expect(queues.pendingEdits.map((e) => e.revisionId)).toContain(current.id);

    as(admin);
    expect((await A.approveListingRevision(current.id, "Matches the official page")).ok).toBe(true);
    const after = await loaders.getPublishedOpportunity(l.slug);
    expect([after!.title, after!.compensation, after!.compensationText]).toEqual([
      `${l.title} (renamed)`,
      "stipend",
      "$1,200",
    ]);
    const [row] = await getDb()
      .select()
      .from(legalOpportunities)
      .where(eq(legalOpportunities.id, l.id));
    expect(row!.publicationStatus).toBe("published");
    expect(row!.dedupeKey).toContain("renamed");
    // Deciding twice is refused.
    expect((await A.approveListingRevision(current.id)).ok).toBe(false);

    const actions = await getDb()
      .select()
      .from(opportunityReviewActions)
      .where(eq(opportunityReviewActions.opportunityId, l.id));
    const proposed = actions.filter((a) => a.action === "edit_proposed");
    expect(proposed).toHaveLength(2);
    expect(proposed.every((a) => a.actorId === reviewer.id)).toBe(true);
    const approved = actions.find((a) => a.action === "edit_approved")!;
    expect(approved.actorId).toBe(admin.id);
    expect(approved.diff).toMatchObject({ compensation: { from: "unpaid", to: "stipend" } });
    expect(actions.some((a) => a.action === "edited")).toBe(false);
    const audit = await getDb()
      .select()
      .from(adminAuditLog)
      .where(
        and(eq(adminAuditLog.entityTable, "legal_opportunities"), eq(adminAuditLog.entityId, l.id)),
      );
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining(["opportunity.edit_propose", "opportunity.edit_approve"]),
    );
  });

  it("an administrator's edit to a published listing goes live at once", async () => {
    const l = await makeListing({ publish: true });
    as(admin);
    const res = await A.updateListing(l.id, { ...l.input, city: "Sacramento", state: "CA" });
    expect(res.ok).toBe(true);
    expect((res as { data: { pending: boolean } }).data.pending).toBe(false);
    const live = await loaders.getPublishedOpportunity(l.slug);
    expect([live!.city, live!.state]).toEqual(["Sacramento", "CA"]);
    expect(
      await getDb()
        .select()
        .from(opportunityListingRevisions)
        .where(eq(opportunityListingRevisions.opportunityId, l.id)),
    ).toHaveLength(0);
    const [edit] = await getDb()
      .select()
      .from(opportunityReviewActions)
      .where(
        and(
          eq(opportunityReviewActions.opportunityId, l.id),
          eq(opportunityReviewActions.action, "edited"),
        ),
      );
    expect(edit!.actorId).toBe(admin.id);
  });

  it("approval is refused when the live listing changed meanwhile; rejection needs a reason and changes nothing", async () => {
    const l = await makeListing({ publish: true });
    as(reviewer);
    expect(
      (await A.updateListing(l.id, { ...l.input, compensation: "paid", compensationText: "$20/h" }))
        .ok,
    ).toBe(true);
    const [rev] = await getDb()
      .select()
      .from(opportunityListingRevisions)
      .where(
        and(
          eq(opportunityListingRevisions.opportunityId, l.id),
          eq(opportunityListingRevisions.status, "pending"),
        ),
      );
    as(admin);
    expect((await A.updateListing(l.id, { ...l.input, compensation: "stipend" })).ok).toBe(true);
    const conflict = await A.approveListingRevision(rev!.id);
    expect(conflict.ok).toBe(false);
    expect((conflict as { error: string }).error).toMatch(/compensation/);
    expect((await A.rejectListingRevision(rev!.id, "")).ok).toBe(false);
    expect((await A.rejectListingRevision(rev!.id, "Superseded by the admin edit")).ok).toBe(true);
    const live = await loaders.getPublishedOpportunity(l.slug);
    expect(live!.compensation).toBe("stipend");
    const [decided] = await getDb()
      .select()
      .from(opportunityListingRevisions)
      .where(eq(opportunityListingRevisions.id, rev!.id));
    expect([decided!.status, decided!.decidedBy, decided!.decisionNote]).toEqual([
      "rejected",
      admin.id,
      "Superseded by the admin edit",
    ]);
    const [ra] = await getDb()
      .select()
      .from(opportunityReviewActions)
      .where(
        and(
          eq(opportunityReviewActions.opportunityId, l.id),
          eq(opportunityReviewActions.action, "edit_rejected"),
        ),
      );
    expect(ra!.note).toBe("Superseded by the admin edit");
    // The database allows only one pending revision per listing.
    const insert = () =>
      getDb()
        .insert(opportunityListingRevisions)
        .values({ opportunityId: l.id, proposed: {}, diff: {} });
    await insert();
    await rejects(insert(), /opportunity_listing_revisions_one_pending|duplicate key/);
  });

  it("a reviewer's edit to an unpublished listing still applies directly", async () => {
    const l = await makeListing({ verify: true });
    as(reviewer);
    const res = await A.updateListing(l.id, { ...l.input, city: "Fresno" });
    expect((res as { data: { pending: boolean } }).data.pending).toBe(false);
    const [row] = await getDb()
      .select()
      .from(legalOpportunities)
      .where(eq(legalOpportunities.id, l.id));
    expect(row!.city).toBe("Fresno");
  });
});

describe("policy: the source registry is admin-only", () => {
  const source = (url: string, over: Record<string, unknown> = {}) => ({
    organization: "Policy Court",
    name: "Internships",
    url,
    sourceType: "court",
    authorityLevel: "1",
    automatedAccess: "unknown",
    verificationFrequencyDays: "30",
    active: true,
    ...over,
  });

  it("reviewers cannot create or update sources; administrators can, with an audit row", async () => {
    as(reviewer);
    const denied = await A.saveSource(null, source("https://policy-court.example.gov/interns"));
    expect(denied.ok).toBe(false);
    expect(
      await getDb()
        .select()
        .from(opportunitySources)
        .where(eq(opportunitySources.url, "https://policy-court.example.gov/interns")),
    ).toHaveLength(0);

    as(admin);
    const created = await A.saveSource(null, source("https://policy-court.example.gov/interns"));
    expect(created.ok, JSON.stringify(created)).toBe(true);
    const id = (created as { data: { id: string } }).data.id;

    as(reviewer);
    const upd = await A.saveSource(
      id,
      source("https://policy-court.example.gov/interns", { automatedAccess: "allowed" }),
    );
    expect(upd.ok).toBe(false);
    const [row] = await getDb()
      .select()
      .from(opportunitySources)
      .where(eq(opportunitySources.id, id));
    expect(row!.automatedAccess).toBe("unknown");

    as(admin);
    expect(
      (
        await A.saveSource(
          id,
          source("https://policy-court.example.gov/interns", { automatedAccess: "disallowed" }),
        )
      ).ok,
    ).toBe(true);
    const audit = await getDb()
      .select()
      .from(adminAuditLog)
      .where(
        and(eq(adminAuditLog.entityTable, "opportunity_sources"), eq(adminAuditLog.entityId, id)),
      );
    expect(audit.map((a) => [a.action, a.adminId])).toEqual(
      expect.arrayContaining([
        ["opportunity_source.create", admin.id],
        ["opportunity_source.update", admin.id],
      ]),
    );
    expect(audit.every((a) => a.adminId === admin.id)).toBe(true);
  });

  it("the app role has no access to the registry or revisions (owner-only tables)", async () => {
    await rejects(
      withUserScope(reviewer.id, (tx) => tx.select().from(opportunitySources)),
      /permission denied/i,
    );
    await rejects(
      withUserScope(admin.id, (tx) => tx.select().from(opportunityListingRevisions)),
      /permission denied/i,
    );
  });
});

describe("policy: closed and expired listings", () => {
  it("are hidden from the directory by default, shown with the filter, and stay reachable and labelled", async () => {
    const open = await makeListing({ publish: true });
    const expired = await makeListing({ publish: true });
    const closed = await makeListing({
      publish: true,
      over: { deadlineKind: "rolling", deadline: "" },
    });
    // The deadline passes after publication (publishing a passed deadline is refused).
    await getDb()
      .update(legalOpportunities)
      .set({ deadline: addDays(today, -1) })
      .where(eq(legalOpportunities.id, expired.id));
    as(reviewer);
    expect((await A.setListingClosed(closed.id, true, "Official page says closed")).ok).toBe(true);

    const ids = async (sp: Record<string, string>) =>
      (await loaders.listPublishedOpportunities(parseOpportunityFilters(sp), today, 1000)).rows.map(
        (r) => r.id,
      );
    const byDefault = await ids({});
    expect(byDefault).toContain(open.id);
    expect(byDefault).not.toContain(expired.id);
    expect(byDefault).not.toContain(closed.id);
    const withClosed = await ids({ closed: "1" });
    expect(withClosed).toEqual(expect.arrayContaining([open.id, expired.id, closed.id]));
    // Open listings sort before closed ones.
    expect(withClosed.indexOf(open.id)).toBeLessThan(withClosed.indexOf(expired.id));
    const res = await loaders.listPublishedOpportunities(
      parseOpportunityFilters({ q: expired.organization }),
      today,
    );
    expect(res.rows).toHaveLength(0);
    expect(res.hiddenClosed).toBe(1);

    // A deadline of today is still open (date-only comparison).
    await getDb()
      .update(legalOpportunities)
      .set({ deadline: today })
      .where(eq(legalOpportunities.id, open.id));
    expect(await ids({})).toContain(open.id);

    // Detail pages stay reachable and carry the closure.
    const e = await loaders.getPublishedOpportunity(expired.slug);
    expect(listingClosure(e!, today)).toEqual({ kind: "expired", date: addDays(today, -1) });
    const c = await loaders.getPublishedOpportunity(closed.slug);
    expect(c!.closedRecordedAt).toBeInstanceOf(Date);
    expect(listingClosure(c!, today)).toEqual({ kind: "closed", date: today });

    // Nothing was unpublished automatically.
    const rows = await getDb()
      .select({ s: legalOpportunities.publicationStatus })
      .from(legalOpportunities)
      .where(sql`${legalOpportunities.id} in (${expired.id}, ${closed.id})`);
    expect(rows.map((r) => r.s)).toEqual(["published", "published"]);

    // Saved list and dashboard keep them, labelled, after open ones.
    as(student);
    for (const l of [expired, closed, open]) expect((await A.saveOpportunity(l.id)).ok).toBe(true);
    const saved = await loaders.listSavedOpportunities(student.id);
    const s = (id: string) => saved.find((x) => x.opportunityId === id)!.listing!;
    expect(listingClosure(s(expired.id), today)?.kind).toBe("expired");
    expect(listingClosure(s(closed.id), today)?.kind).toBe("closed");
    expect(listingClosure(s(open.id), today)).toBeNull();
    const dash = await dashboardExtras(student.id, today);
    const order = dash.opportunities.map((o) => o.id);
    expect(order.indexOf(open.id)).toBeLessThan(order.indexOf(expired.id));
    const d = dash.opportunities.find((o) => o.id === closed.id)!;
    expect(d.availability).toBe("closed");
  });
});
