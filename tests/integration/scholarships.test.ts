import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  adminAuditLog,
  externalScholarshipChecks,
  externalScholarshipRevisions,
  externalScholarships,
  savedScholarships,
  userRoles,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { addDays } from "@/lib/deadlines";
import { dateOfTimestamp } from "@/lib/opportunities/availability";
import { parseScholarshipFilters } from "@/lib/scholarships/filters";
import { scholarshipStatus } from "@/lib/scholarships/status";
import { finishRun, startRun } from "@/ingest/store";
import { SEED_REVIEW_PREFIX, type ScholarshipSeed } from "@/ingest/scholarships/types";
import { createUser } from "./helpers";

const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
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
  };
});

const A = await import("@/server/actions/scholarships");
const Q = await import("@/server/scholarships");
const { notificationsFor } = await import("@/server/notifications");
const { loadScholarshipSeed } = await import("@/ingest/jobs/scholarships");

const TODAY = "2026-12-12";
type U = Awaited<ReturnType<typeof createUser>>;
let reviewer: U, alice: U, bob: U;

function seed(slug: string, over: Partial<ScholarshipSeed> = {}): ScholarshipSeed {
  return {
    slug,
    name: `Itest ${slug}`,
    provider: "Itest Bar Foundation",
    sponsorType: "bar_foundation",
    sourceUrl: `https://example.org/${slug}`,
    applicationUrl: null,
    amountText: "$5,000",
    amountMinUsd: 5000,
    amountMaxUsd: 5000,
    eligibility: "Law students.",
    academicRequirements: null,
    geographyScope: "national",
    geographyStates: [],
    geographyNote: null,
    audienceStages: ["1l", "2l"],
    practiceAreas: [],
    renewable: null,
    opensOn: "2026-11-01",
    opensText: null,
    deadline: "2027-02-01",
    deadlineKind: "fixed",
    deadlineText: "February 1, 2027",
    deadlineCycle: "2027",
    recurrence: "annual",
    availability: "accepting",
    evidence: {
      amount: "one $5,000 scholarship",
      eligibility: "open to law students",
      deadline: "due February 1, 2027",
    },
    fetchMethod: "crawler",
    retrievedOn: "2026-12-10",
    reviewNote: `${SEED_REVIEW_PREFIX} Integration fixture.`,
    ...over,
  };
}

const SEED: ScholarshipSeed[] = [
  seed("itest-national"),
  seed("itest-ny", {
    geographyScope: "state",
    geographyStates: ["NY"],
    amountText: "$1,000 to $2,000",
    amountMinUsd: 1000,
    amountMaxUsd: 2000,
    deadline: "2027-01-05",
  }),
  seed("itest-past", { deadline: "2026-04-01", opensOn: null, availability: "accepting" }),
  seed("itest-rolling", {
    deadlineKind: "rolling",
    deadline: null,
    deadlineText: null,
    opensOn: null,
    amountText: null,
    amountMinUsd: null,
    amountMaxUsd: null,
    evidence: { eligibility: "open to law students" },
  }),
  seed("itest-held", { hold: "Confirm the amount on the provider page." }),
];

async function load(list: ScholarshipSeed[], publish = false) {
  const ctx = await startRun(getDb(), "scholarships", {}, { log: () => undefined });
  const summary = await loadScholarshipSeed(ctx, list, { publish });
  await finishRun(ctx, summary);
  return summary as Record<string, unknown>;
}

async function idOf(slug: string) {
  const [r] = await getDb()
    .select({ id: externalScholarships.id })
    .from(externalScholarships)
    .where(eq(externalScholarships.slug, slug));
  return r!.id;
}

async function rejects(p: Promise<unknown>): Promise<boolean> {
  try {
    await p;
    return false;
  } catch {
    return true;
  }
}

beforeAll(async () => {
  reviewer = await createUser("sch-reviewer");
  alice = await createUser("sch-alice");
  bob = await createUser("sch-bob");
  await getDb().insert(userRoles).values({ userId: reviewer.id, role: "data_reviewer" });
});

afterAll(async () => {
  await getPool().end();
});

describe("seed loader", () => {
  it("publishes nothing by default and is idempotent", async () => {
    const first = await load(SEED);
    expect(first.inserted).toBe(SEED.length);
    const rows = await getDb()
      .select({ v: externalScholarships.verificationStatus })
      .from(externalScholarships)
      .where(
        inArray(
          externalScholarships.slug,
          SEED.map((x) => x.slug),
        ),
      );
    expect(rows.every((r) => r.v === "pending_review")).toBe(true);
    const listed = await Q.listPublicScholarships(parseScholarshipFilters({ q: "Itest" }), TODAY);
    expect(listed.total).toBe(0);
    const again = await load(SEED);
    expect(again.unchanged).toBe(SEED.length);
  });

  it("lists seed records only on the explicit opt-in, and never a held one", async () => {
    await load(SEED, true);
    const rows = await getDb()
      .select({ slug: externalScholarships.slug, v: externalScholarships.verificationStatus })
      .from(externalScholarships)
      .where(
        inArray(
          externalScholarships.slug,
          SEED.map((x) => x.slug),
        ),
      );
    const status = Object.fromEntries(rows.map((r) => [r.slug, r.v]));
    expect(status["itest-national"]).toBe("verified");
    expect(status["itest-held"]).toBe("pending_review");
    expect((await load(SEED, true)).unchanged).toBe(SEED.length);
  });

  it("records a revision for a changed field and never deletes a record left out of the seed", async () => {
    const changed = SEED.map((x) =>
      x.slug === "itest-national" ? { ...x, amountText: "$6,000", amountMaxUsd: 6000 } : x,
    ).filter((x) => x.slug !== "itest-rolling");
    const summary = await load(changed, true);
    expect(summary.updated).toBe(1);
    expect(summary.outsideSeed).toContain("itest-rolling");
    const revs = await getDb()
      .select()
      .from(externalScholarshipRevisions)
      .where(eq(externalScholarshipRevisions.scholarshipId, await idOf("itest-national")));
    expect(revs.some((r) => "amountMaxUsd" in r.diff)).toBe(true);
    expect(await idOf("itest-rolling")).toBeTruthy();
    await load(SEED, true);
  });
});

describe("public queries", () => {
  const slugs = (rows: { slug: string }[]) =>
    rows.map((r) => r.slug).filter((s) => s.startsWith("itest-"));

  it("hides unverified records and passed deadlines by status filter", async () => {
    const all = await Q.listPublicScholarships(parseScholarshipFilters({ q: "Itest" }), TODAY);
    expect(slugs(all.rows)).not.toContain("itest-held");
    const open = await Q.listPublicScholarships(
      parseScholarshipFilters({ q: "Itest", status: "open" }),
      TODAY,
    );
    expect(slugs(open.rows)).not.toContain("itest-past");
    const closed = await Q.listPublicScholarships(
      parseScholarshipFilters({ q: "Itest", status: "closed" }),
      TODAY,
    );
    expect(slugs(closed.rows)).toEqual(["itest-past"]);
  });

  it("filters by state (national plus that state) and by state only", async () => {
    const ny = await Q.listPublicScholarships(
      parseScholarshipFilters({ q: "Itest", state: "NY" }),
      TODAY,
    );
    expect(slugs(ny.rows)).toEqual(expect.arrayContaining(["itest-ny", "itest-national"]));
    const ca = await Q.listPublicScholarships(
      parseScholarshipFilters({ q: "Itest", state: "CA" }),
      TODAY,
    );
    expect(slugs(ca.rows)).not.toContain("itest-ny");
    const only = await Q.listPublicScholarships(
      parseScholarshipFilters({ q: "Itest", state: "NY", stateOnly: "1" }),
      TODAY,
    );
    expect(slugs(only.rows)).toEqual(["itest-ny"]);
  });

  it("matches amount ranges by overlap and leaves out unstated amounts", async () => {
    const r = await Q.listPublicScholarships(
      parseScholarshipFilters({ q: "Itest", min: "2500" }),
      TODAY,
    );
    expect(slugs(r.rows)).toContain("itest-national");
    expect(slugs(r.rows)).not.toContain("itest-ny");
    expect(slugs(r.rows)).not.toContain("itest-rolling");
  });

  it("sorts by deadline: upcoming first, then undated, then passed", async () => {
    const r = await Q.listPublicScholarships(parseScholarshipFilters({ q: "Itest" }), TODAY);
    expect(slugs(r.rows)).toEqual(["itest-ny", "itest-national", "itest-rolling", "itest-past"]);
  });

  it("derives the same status in SQL as in TypeScript", async () => {
    // Make the rolling record's recorded claim stale so the 60-day rule is exercised.
    await getDb()
      .update(externalScholarships)
      .set({ lastVerifiedAt: new Date("2026-09-01T12:00:00Z") })
      .where(eq(externalScholarships.slug, "itest-rolling"));
    const rows = await getDb()
      .select()
      .from(externalScholarships)
      .where(sql`${externalScholarships.slug} like 'itest-%'`);
    const sqlStatus = new Map(
      (await Q.listScholarshipsForAdmin("all", TODAY)).map((r) => [r.slug, r.status]),
    );
    for (const day of [TODAY, "2027-01-06", "2027-03-01"]) {
      const atDay = new Map(
        (await Q.listScholarshipsForAdmin("all", day)).map((r) => [r.slug, r.status]),
      );
      for (const r of rows) {
        const ts = scholarshipStatus(
          { ...r, lastVerifiedOn: dateOfTimestamp(r.lastVerifiedAt) || null },
          day,
        ).status;
        expect(`${r.slug}@${day}:${atDay.get(r.slug)}`).toBe(`${r.slug}@${day}:${ts}`);
      }
    }
    expect(sqlStatus.get("itest-rolling")).toBe("unknown");
    await load(SEED, true);
  });

  it("returns a public record by slug only while it is verified", async () => {
    expect(await Q.getPublicScholarship("itest-national", TODAY)).toBeTruthy();
    expect(await Q.getPublicScholarship("itest-held", TODAY)).toBeNull();
  });
});

describe("row-level security", () => {
  it("lets the app role read only verified scholarships", async () => {
    const seen = await withUserScope(alice.id, (tx) =>
      tx
        .select({ slug: externalScholarships.slug })
        .from(externalScholarships)
        .where(sql`${externalScholarships.slug} like 'itest-%'`),
    );
    const s = seen.map((r) => r.slug);
    expect(s).toContain("itest-national");
    expect(s).not.toContain("itest-held");
  });

  it("keeps saved scholarships private to their owner", async () => {
    session.current = alice;
    expect((await A.saveScholarship(await idOf("itest-national"))).ok).toBe(true);
    expect((await A.saveScholarship(await idOf("itest-national"))).ok).toBe(true); // no duplicate
    const [mine] = await Q.listSavedScholarships(alice.id, TODAY);
    expect(mine?.scholarship?.slug).toBe("itest-national");

    // Bob cannot read, change or delete Alice's row.
    expect(await Q.listSavedScholarships(bob.id, TODAY)).toEqual([]);
    const read = await withUserScope(bob.id, (tx) =>
      tx.select().from(savedScholarships).where(eq(savedScholarships.id, mine!.id)),
    );
    expect(read).toEqual([]);
    const upd = await withUserScope(bob.id, (tx) =>
      tx
        .update(savedScholarships)
        .set({ notes: "hijack" })
        .where(eq(savedScholarships.id, mine!.id))
        .returning(),
    );
    expect(upd).toEqual([]);
    const del = await withUserScope(bob.id, (tx) =>
      tx.delete(savedScholarships).where(eq(savedScholarships.id, mine!.id)).returning(),
    );
    expect(del).toEqual([]);
    session.current = bob;
    expect((await A.updateSavedScholarship({ id: mine!.id, status: "submitted" })).ok).toBe(false);
    expect((await A.removeSavedScholarship(mine!.id)).ok).toBe(false);
    // Bob cannot write a row in Alice's name.
    const nationalId = await idOf("itest-national");
    expect(
      await rejects(
        withUserScope(bob.id, (tx) =>
          tx.insert(savedScholarships).values({ userId: alice.id, scholarshipId: nationalId }),
        ),
      ),
    ).toBe(true);
    const [still] = await getDb()
      .select()
      .from(savedScholarships)
      .where(eq(savedScholarships.id, mine!.id));
    expect(still?.notes).toBeNull();
  });

  it("refuses to save a scholarship that is not listed", async () => {
    session.current = alice;
    expect((await A.saveScholarship(await idOf("itest-held"))).ok).toBe(false);
    expect(
      await rejects(
        withUserScope(alice.id, async (tx) =>
          tx
            .insert(savedScholarships)
            .values({ userId: alice.id, scholarshipId: await idOf("itest-held") }),
        ),
      ),
    ).toBe(true);
  });
});

describe("tracking, deadlines, notifications and awards", () => {
  it("tracks status, own deadline and an award only when awarded", async () => {
    session.current = alice;
    await A.saveScholarship(await idOf("itest-ny"));
    const rows = await Q.listSavedScholarships(alice.id, TODAY);
    const ny = rows.find((r) => r.scholarship?.slug === "itest-ny")!;
    const nat = rows.find((r) => r.scholarship?.slug === "itest-national")!;
    expect(
      (
        await A.updateSavedScholarship({
          id: nat.id,
          status: "preparing",
          myDeadline: addDays(TODAY, 5),
          awardAmountUsd: "999",
        })
      ).ok,
    ).toBe(true);
    const [n] = await getDb()
      .select()
      .from(savedScholarships)
      .where(eq(savedScholarships.id, nat.id));
    expect(n?.myDeadline).toBe(addDays(TODAY, 5));
    expect(n?.awardAmountUsd).toBeNull();

    const dates = await Q.savedScholarshipDeadlines(alice.id);
    expect(dates.find((d) => d.savedId === nat.id)).toMatchObject({
      basis: "mine",
      date: addDays(TODAY, 5),
    });
    expect(dates.find((d) => d.savedId === ny.id)).toMatchObject({
      basis: "provider",
      date: "2027-01-05",
    });
    expect(await Q.savedScholarshipDeadlines(bob.id)).toEqual([]);

    const notes = await notificationsFor(alice.id, TODAY);
    expect(
      notes.some((x) => x.kind === "scholarship_deadline" && x.title === "Itest itest-national"),
    ).toBe(true);
    const later = await notificationsFor(alice.id, addDays(TODAY, 7));
    expect(later.some((x) => x.kind === "scholarship_overdue" && x.urgent)).toBe(true);
    expect(
      (await notificationsFor(bob.id, TODAY)).some((x) => x.kind.startsWith("scholarship")),
    ).toBe(false);

    expect(
      (await A.updateSavedScholarship({ id: ny.id, status: "awarded", awardAmountUsd: "$1,500" }))
        .ok,
    ).toBe(true);
    const awards = await Q.awardedScholarships(alice.id);
    expect(awards).toHaveLength(1);
    expect(awards[0]).toMatchObject({ amount: 1500, slug: "itest-ny" });
    expect(await Q.awardedScholarships(bob.id)).toEqual([]);
  });
});

describe("reviewer actions", () => {
  it("are refused to students", async () => {
    session.current = alice;
    const id = await idOf("itest-national");
    expect((await A.withdrawScholarship({ id, note: "not mine to do" })).ok).toBe(false);
    expect((await A.restoreScholarship({ id: await idOf("itest-held"), note: "nope" })).ok).toBe(
      false,
    );
  });

  it("withdraw keeps history, hides the record, and a seed re-run does not list it again", async () => {
    session.current = reviewer;
    const id = await idOf("itest-national");
    expect((await A.withdrawScholarship({ id, note: "Page returned 404 today." })).ok).toBe(true);
    expect(await Q.getPublicScholarship("itest-national", TODAY)).toBeNull();
    const saved = (await Q.listSavedScholarships(alice.id, TODAY)).find(
      (r) => r.scholarshipId === id,
    )!;
    expect(saved.scholarship).toBeNull();
    expect(saved.gone?.name).toBe("Itest itest-national");
    // The student cannot edit tracking on a withdrawn scholarship (RLS WITH CHECK), only remove it.
    session.current = alice;
    expect((await A.updateSavedScholarship({ id: saved.id, status: "submitted" })).ok).toBe(false);

    await load(SEED, true);
    const [row] = await getDb()
      .select()
      .from(externalScholarships)
      .where(eq(externalScholarships.id, id));
    expect(row?.verificationStatus).toBe("pending_review");

    const checks = await getDb()
      .select()
      .from(externalScholarshipChecks)
      .where(
        and(
          eq(externalScholarshipChecks.scholarshipId, id),
          eq(externalScholarshipChecks.result, "withdrawn"),
        ),
      );
    expect(checks).toHaveLength(1);
    const audit = await getDb()
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.entityId, id), eq(adminAuditLog.action, "scholarship.withdraw")));
    expect(audit).toHaveLength(1);
  });

  it("a reviewer lists a held record after reading the page, and the seed keeps that decision", async () => {
    session.current = reviewer;
    const id = await idOf("itest-held");
    expect((await A.confirmScholarship({ id, note: "x" })).ok).toBe(false); // note too short
    expect((await A.restoreScholarship({ id, note: "Read the page; amount matches." })).ok).toBe(
      true,
    );
    const [row] = await getDb()
      .select()
      .from(externalScholarships)
      .where(eq(externalScholarships.id, id));
    expect(row?.verificationStatus).toBe("verified");
    expect(row?.reviewedBy).toMatch(/data reviewer/);
    expect(row?.needsReview).toBe(false);
    await load(SEED);
    const [after] = await getDb()
      .select()
      .from(externalScholarships)
      .where(eq(externalScholarships.id, id));
    expect(after?.verificationStatus).toBe("verified");
  });
});
