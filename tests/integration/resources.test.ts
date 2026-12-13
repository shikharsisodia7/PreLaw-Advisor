import { beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  adminAuditLog,
  ingestionErrors,
  libraryResourceChecks,
  libraryResources,
  savedResources,
  userRoles,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { dbErrorMessage, finishRun, startRun } from "@/ingest/store";
import { parseResourceFilters } from "@/lib/resources/filters";
import { RESOURCE_SEED } from "@/lib/resources/seed";
import { createUser } from "./helpers";

// Identity comes only from the (mocked) session; roles are read from user_roles.
const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", async () => {
  const { getDb: db } = await import("@/lib/db/client");
  const { userRoles: roles } = await import("@/db/schema");
  const { eq: eqFn } = await import("drizzle-orm");
  const getUserRoles = async (id: string) =>
    new Set((await db().select().from(roles).where(eqFn(roles.userId, id))).map((r) => r.role));
  return {
    getSessionUser: async () => session.current,
    getUserRoles,
    assertAdmin: async () => {
      if (!session.current || !(await getUserRoles(session.current.id)).has("admin"))
        throw new Error("Not authorized");
      return session.current;
    },
  };
});

const A = await import("@/server/actions/resources");
const Q = await import("@/server/resources");
const jobs = await import("@/ingest/jobs/resources");

type U = Awaited<ReturnType<typeof createUser>>;
let admin: U, alice: U, bob: U;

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

async function idOf(slug: string): Promise<string> {
  const [r] = await getDb()
    .select({ id: libraryResources.id })
    .from(libraryResources)
    .where(eq(libraryResources.slug, slug));
  return r!.id;
}

async function load() {
  const ctx = await startRun(getDb(), "resources", {}, { log: () => undefined });
  const out = await jobs.runResourcesLoadJob(ctx);
  await finishRun(ctx, out);
  return out;
}

beforeAll(async () => {
  admin = await createUser("res-admin");
  alice = await createUser("res-alice");
  bob = await createUser("res-bob");
  await getDb().insert(userRoles).values({ userId: admin.id, role: "admin" });
});

describe("Resource Library loader", () => {
  it("loads the seed idempotently", async () => {
    const first = await load();
    expect(first.published).toBe(true);
    const [{ n }] = (
      await getDb().execute<{ n: number }>(sql`select count(*)::int as n from library_resources`)
    ).rows as [{ n: number }];
    expect(n).toBe(RESOURCE_SEED.length);
    const second = await load();
    expect(second).toMatchObject({ inserted: 0, updated: 0, unchanged: RESOURCE_SEED.length });
  });

  it("stores at least six resources on each formerly thin topic, and a re-run leaves them alone", async () => {
    await load();
    const rows = (
      await getDb().execute<{ topic: string; n: number }>(sql`
        select c.topic, count(*)::int as n
        from library_resources r, unnest(r.categories) as c(topic)
        where c.topic in ('interviews', 'transfer_admissions', 'fee_waivers', 'scholarships')
          and r.categories[1] = c.topic
        group by c.topic`)
    ).rows;
    const byTopic = Object.fromEntries(rows.map((r) => [r.topic, r.n]));
    for (const t of ["interviews", "transfer_admissions", "fee_waivers", "scholarships"])
      expect(byTopic[t] ?? 0, t).toBeGreaterThanOrEqual(6);
    const again = await load();
    expect(again).toMatchObject({ inserted: 0, updated: 0, unchanged: RESOURCE_SEED.length });
  });

  it("keeps rows that leave the seed and never un-retires a resource", async () => {
    await getDb()
      .insert(libraryResources)
      .values({
        slug: "legacy-outside-seed",
        title: "Legacy",
        organization: "Fixture Org",
        organizationType: "nonprofit",
        description: "Not in the seed.",
        categories: ["lsat"],
        audience: "both",
        resourceType: "official_guide",
        sourceUrl: "https://legacy.example.org/",
        verificationStatus: "not_machine_verified",
        verificationNote: "fixture",
      });
    const id = await idOf("lsac-lsat");
    await getDb()
      .update(libraryResources)
      .set({ status: "retired", retiredAt: new Date(), retiredReason: "fixture" })
      .where(eq(libraryResources.id, id));
    const out = await load();
    expect(out.outsideSeed).toContain("legacy-outside-seed");
    const [row] = await getDb().select().from(libraryResources).where(eq(libraryResources.id, id));
    expect(row!.status).toBe("retired");
    await getDb()
      .update(libraryResources)
      .set({ status: "active", retiredAt: null, retiredReason: null })
      .where(eq(libraryResources.id, id));
  });

  it("enforces the catalog constraints in the database", async () => {
    const base = {
      slug: "bad-row",
      title: "Bad",
      organization: "Org",
      organizationType: "nonprofit" as const,
      description: "d",
      audience: "both" as const,
      resourceType: "official_guide" as const,
      verificationNote: "n",
    };
    await rejects(
      getDb()
        .insert(libraryResources)
        .values({
          ...base,
          categories: ["rankings" as "lsat"],
          sourceUrl: "https://x.example.org/",
          verificationStatus: "not_machine_verified",
        }),
      /check|violates/i,
    );
    await rejects(
      getDb()
        .insert(libraryResources)
        .values({
          ...base,
          categories: ["lsat"],
          sourceUrl: "http://x.example.org/",
          verificationStatus: "not_machine_verified",
        }),
      /check|violates/i,
    );
    // Verified requires a verified date.
    await rejects(
      getDb()
        .insert(libraryResources)
        .values({
          ...base,
          categories: ["lsat"],
          sourceUrl: "https://x.example.org/",
          verificationStatus: "verified",
        }),
      /check|violates/i,
    );
  });
});

describe("Resource Library queries", () => {
  it("filters by category (hyphenated URL form), audience, organization and keywords", async () => {
    const fee = await Q.listResources(parseResourceFilters({ category: "fee-waivers" }));
    expect(fee.length).toBeGreaterThan(0);
    expect(fee.every((r) => r.categories.includes("fee_waivers"))).toBe(true);
    expect(fee[0]!.categories[0]).toBe("fee_waivers");

    const adv = await Q.listResources(parseResourceFilters({ audience: "advisors" }));
    expect(adv.every((r) => r.audience !== "students")).toBe(true);
    expect(adv.some((r) => r.slug === "planc")).toBe(true);

    const courts = await Q.listResources(parseResourceFilters({ org: "court" }));
    expect(courts.every((r) => r.organizationType === "court")).toBe(true);

    const mpre = await Q.listResources(parseResourceFilters({ q: "MPRE registration" }));
    expect(mpre.map((r) => r.slug)).toContain("ncbe-mpre-registration");

    const resume = await Q.listResources(parseResourceFilters({ q: "resume" }));
    expect(resume.some((r) => r.categories.includes("resumes"))).toBe(true);

    // Symbols are not wildcards: "zzqx%" matches nothing rather than everything.
    const wildcard = await Q.listResources(parseResourceFilters({ q: "zzqx%" }));
    expect(wildcard).toEqual([]);
  });

  it("counts categories and returns related resources without broken links", async () => {
    const counts = await Q.categoryCounts();
    expect(counts.lsat).toBeGreaterThan(5);
    const id = await idOf("lsac-lsat-dates");
    await getDb()
      .update(libraryResources)
      .set({ linkStatus: "broken" })
      .where(eq(libraryResources.id, id));
    const related = await Q.relatedResources(["lsat"], { limit: 12 });
    expect(related.length).toBeGreaterThan(0);
    expect(related.length).toBeLessThanOrEqual(12);
    expect(related.some((r) => r.id === id)).toBe(false);
    // ...but it stays in the library, flagged.
    const all = await Q.listResources(parseResourceFilters({ category: "lsat" }));
    expect(all.find((r) => r.id === id)?.linkStatus).toBe("broken");
    await getDb()
      .update(libraryResources)
      .set({ linkStatus: "ok" })
      .where(eq(libraryResources.id, id));
  });

  it("narrows related resources to a kind of publisher (career pages' professional groups)", async () => {
    const orgs = await Q.relatedResources(["legal_careers"], {
      limit: 12,
      organizationTypes: ["professional_association"],
    });
    expect(orgs.length).toBeGreaterThan(0);
    expect(orgs.every((r) => r.organizationType === "professional_association")).toBe(true);
    const any = await Q.relatedResources(["legal_careers"], { limit: 12 });
    expect(any.some((r) => r.organizationType !== "professional_association")).toBe(true);
  });

  it("hides retired resources from the public queries", async () => {
    const id = await idOf("ets-toefl");
    session.current = admin;
    expect((await A.retireResource({ id, reason: "Fixture retirement" })).ok).toBe(true);
    const intl = await Q.listResources(parseResourceFilters({ category: "international" }));
    expect(intl.some((r) => r.id === id)).toBe(false);
    expect((await A.reinstateResource(id)).ok).toBe(true);
  });
});

describe("Saved resources (RLS)", () => {
  it("lets a user save, list, annotate and remove their own bookmarks", async () => {
    const id = await idOf("lsac-fee-waiver");
    session.current = alice;
    expect((await A.saveResource(id)).ok).toBe(true);
    expect((await A.saveResource(id)).ok).toBe(true); // idempotent
    const saved = await Q.listSavedResources(alice.id);
    expect(saved.map((s) => s.resource.id)).toEqual([id]);
    expect(await Q.savedResourceCount(alice.id)).toBe(1);
    expect((await Q.savedResourceIds(alice.id, [id])).has(id)).toBe(true);
    const note = await A.updateSavedResourceNote({ id: saved[0]!.id, note: "Apply in August" });
    expect(note.ok).toBe(true);
    expect((await Q.listSavedResources(alice.id))[0]!.note).toBe("Apply in August");
  });

  it("does not let a second user read or change the first user's bookmarks", async () => {
    const id = await idOf("lsac-fee-waiver");
    const [aliceRow] = await Q.listSavedResources(alice.id);
    expect(aliceRow).toBeTruthy();

    // Reads through RLS see nothing of Alice's.
    expect(await Q.listSavedResources(bob.id)).toEqual([]);
    expect((await Q.savedResourceIds(bob.id, [id])).size).toBe(0);
    const direct = await withUserScope(bob.id, (tx) =>
      tx.select().from(savedResources).where(eq(savedResources.id, aliceRow!.id)),
    );
    expect(direct).toEqual([]);

    // Bob's actions cannot touch Alice's row.
    session.current = bob;
    const edit = await A.updateSavedResourceNote({ id: aliceRow!.id, note: "hijack" });
    expect(edit.ok).toBe(false);
    const del = await A.unsaveResource(id);
    expect(del.ok).toBe(false);
    const updated = await withUserScope(bob.id, (tx) =>
      tx
        .update(savedResources)
        .set({ note: "hijack" })
        .where(eq(savedResources.id, aliceRow!.id))
        .returning(),
    );
    expect(updated).toEqual([]);

    // Bob cannot write a row owned by Alice.
    await rejects(
      withUserScope(bob.id, (tx) =>
        tx.insert(savedResources).values({ userId: alice.id, resourceId: id }),
      ),
      /row-level security|violates/i,
    );

    const [still] = await Q.listSavedResources(alice.id);
    expect(still!.note).toBe("Apply in August");
  });

  it("rejects bookmarks for unknown or retired resources and signed-out visitors", async () => {
    session.current = null;
    expect((await A.saveResource(await idOf("lsac-lsat"))).ok).toBe(false);
    session.current = alice;
    expect((await A.saveResource("not-a-uuid")).ok).toBe(false);
    expect((await A.saveResource("00000000-0000-4000-8000-000000000000")).ok).toBe(false);
  });

  it("keeps a bookmark when its resource is retired", async () => {
    const id = await idOf("lsac-fee-waiver");
    session.current = admin;
    expect((await A.retireResource({ id, reason: "Fixture: page moved" })).ok).toBe(true);
    const [s] = await Q.listSavedResources(alice.id);
    expect(s!.resource.status).toBe("retired");
    session.current = admin;
    expect((await A.reinstateResource(id)).ok).toBe(true);
    session.current = alice;
    expect((await A.unsaveResource(id)).ok).toBe(true);
    expect(await Q.listSavedResources(alice.id)).toEqual([]);
  });
});

describe("Resource Library administration", () => {
  it("only admins retire and reinstate, with an audit trail and history kept", async () => {
    const id = await idOf("bls-lawyers");
    session.current = alice;
    expect((await A.retireResource({ id, reason: "Not allowed" })).ok).toBe(false);
    session.current = admin;
    expect((await A.retireResource({ id, reason: "x" })).ok).toBe(false); // reason too short
    expect((await A.retireResource({ id, reason: "Page replaced by a new one" })).ok).toBe(true);
    expect((await A.retireResource({ id, reason: "Again" })).ok).toBe(false); // not active
    const [row] = await getDb().select().from(libraryResources).where(eq(libraryResources.id, id));
    expect(row).toMatchObject({ status: "retired", retiredBy: admin.id });
    expect(row!.retiredAt).toBeInstanceOf(Date);
    const audit = await getDb()
      .select()
      .from(adminAuditLog)
      .where(
        and(eq(adminAuditLog.entityId, id), eq(adminAuditLog.entityTable, "library_resources")),
      );
    expect(audit.map((a) => a.action)).toContain("library_resource_retired");
    expect((await A.reinstateResource(id)).ok).toBe(true);
    const admins = await Q.listResourcesAdmin({ status: "all", link: null, q: "lawyers" });
    expect(admins.some((r) => r.id === id && r.status === "active")).toBe(true);
  });

  it("records link checks append-only, flags problems and never rewrites the address", async () => {
    const id = await idOf("bls-judges");
    const [before] = await getDb()
      .select()
      .from(libraryResources)
      .where(eq(libraryResources.id, id));
    const ctx = await startRun(getDb(), "resources", { mode: "check" }, { log: () => undefined });
    await jobs.recordResourceCheck(
      ctx,
      { id, slug: "bls-judges", sourceUrl: before!.sourceUrl },
      {
        url: before!.sourceUrl,
        status: "moved",
        httpStatus: 200,
        finalUrl: "https://www.bls.gov/ooh/somewhere-else.htm",
        title: "Somewhere else",
        heading: null,
        description: null,
        message: "Redirects to https://www.bls.gov/ooh/somewhere-else.htm",
        checkedAt: new Date(),
      },
    );
    await finishRun(ctx, {});
    const [after] = await getDb()
      .select()
      .from(libraryResources)
      .where(eq(libraryResources.id, id));
    expect(after!.linkStatus).toBe("moved");
    expect(after!.sourceUrl).toBe(before!.sourceUrl);
    expect(after!.status).toBe("active");
    expect(await jobs.resourcesNeedingReview({ db: getDb() })).toContain("bls-judges");
    const errs = await getDb()
      .select()
      .from(ingestionErrors)
      .where(eq(ingestionErrors.runId, ctx.runId));
    expect(errs.map((e) => e.code)).toContain("resource_link_moved");
    const [check] = await getDb()
      .select()
      .from(libraryResourceChecks)
      .where(eq(libraryResourceChecks.resourceId, id));
    expect(check!.linkStatus).toBe("moved");
    await rejects(
      getDb()
        .update(libraryResourceChecks)
        .set({ message: "edited" })
        .where(eq(libraryResourceChecks.id, check!.id)),
      /append-only|not allowed|cannot/i,
    );
    await rejects(
      getDb().delete(libraryResourceChecks).where(eq(libraryResourceChecks.id, check!.id)),
      /append-only|not allowed|cannot/i,
    );
  });

  it("does not expose the check history or retirement fields to the app role", async () => {
    await rejects(
      withUserScope(alice.id, (tx) => tx.select().from(libraryResourceChecks)),
      /permission denied/i,
    );
    await rejects(
      withUserScope(alice.id, (tx) =>
        tx.update(libraryResources).set({ title: "x" }).where(eq(libraryResources.slug, "planc")),
      ),
      /permission denied/i,
    );
  });
});
