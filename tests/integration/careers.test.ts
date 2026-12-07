import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  legalCareerLaborStatistics,
  legalCareerPracticeAreas,
  legalCareerRelationships,
  legalCareers,
  legalCareerSources,
  practiceAreas,
  programPracticeAreaLinks,
  programs,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { runCareersJob } from "@/ingest/jobs/careers";
import { runTaxonomyJob } from "@/ingest/jobs/taxonomy";
import { finishRun, startRun } from "@/ingest/store";
import { LEGAL_CAREERS } from "@/lib/careers/catalog";
import type { CareerSeed } from "@/lib/careers/types";
import { createSchool, createUser } from "./helpers";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const { getCareer, getCareersForCompare, listCareers, careerAreaOptions, careerCounts } =
  await import("@/server/careers");

const quiet = { log: () => undefined };

async function publish(careers?: CareerSeed[]) {
  const ctx = await startRun(getDb(), "careers", {}, quiet);
  const res = await runCareersJob(ctx, careers ? { careers } : {});
  await finishRun(ctx, res);
  return { res, ctx };
}

async function careerId(slug: string) {
  const [row] = await getDb()
    .select({ id: legalCareers.id })
    .from(legalCareers)
    .where(eq(legalCareers.slug, slug));
  return row!.id;
}

/** The catalog without one career, with references to it removed so it still validates. */
function without(slug: string): CareerSeed[] {
  return LEGAL_CAREERS.filter((c) => c.slug !== slug).map((c) => ({
    ...c,
    related: c.related.filter((r) => r !== slug),
  }));
}

beforeAll(async () => {
  const t = await startRun(getDb(), "practice_areas", {}, quiet);
  await runTaxonomyJob(t);
  await finishRun(t);
  await publish();
});
afterAll(async () => {
  await getPool().end();
});

describe("careers job", () => {
  it("publishes every career and is idempotent on a second run", async () => {
    const db = getDb();
    const count = async () =>
      (await db.select({ n: sql<number>`count(*)::int` }).from(legalCareers))[0]!.n;
    const counts = async () => ({
      careers: await count(),
      links: (await db.select({ n: sql<number>`count(*)::int` }).from(legalCareerPracticeAreas))[0]!
        .n,
      rels: (await db.select({ n: sql<number>`count(*)::int` }).from(legalCareerRelationships))[0]!
        .n,
      sources: (await db.select({ n: sql<number>`count(*)::int` }).from(legalCareerSources))[0]!.n,
      labor: (
        await db.select({ n: sql<number>`count(*)::int` }).from(legalCareerLaborStatistics)
      )[0]!.n,
    });
    expect(await count()).toBe(LEGAL_CAREERS.length);
    const before = await counts();
    const idBefore = await careerId("paralegal");
    const { res } = await publish();
    expect(res).toMatchObject({ published: true, inserted: 0, updated: LEGAL_CAREERS.length });
    expect(await counts()).toEqual(before);
    expect(await careerId("paralegal")).toBe(idBefore);
    expect(before.sources).toBe(LEGAL_CAREERS.reduce((n, c) => n + c.sources.length, 0));
  });

  it("stores each relationship once, with career_id < related_career_id", async () => {
    const rows = await getDb().select().from(legalCareerRelationships);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.careerId < r.relatedCareerId).toBe(true);
    const keys = new Set(rows.map((r) => `${r.careerId}|${r.relatedCareerId}`));
    expect(keys.size).toBe(rows.length);
    // Declared from either side, read back from both.
    const agent = await getCareer("patent-agent");
    const attorney = await getCareer("patent-attorney");
    expect(agent!.related.map((r) => r.slug)).toContain("patent-attorney");
    expect(attorney!.related.map((r) => r.slug)).toContain("patent-agent");
  });

  it("links careers to areas of law by slug", async () => {
    const db = getDb();
    const rows = await db
      .select({ slug: practiceAreas.slug })
      .from(legalCareerPracticeAreas)
      .innerJoin(practiceAreas, eq(practiceAreas.id, legalCareerPracticeAreas.practiceAreaId))
      .where(eq(legalCareerPracticeAreas.careerId, await careerId("patent-attorney")));
    expect(rows.map((r) => r.slug)).toContain("patent-law");
    const options = await careerAreaOptions();
    expect(options.map((o) => o.slug)).toContain("patent-law");
    const list = await listCareers();
    expect(list.find((c) => c.slug === "patent-agent")!.areaSlugs).toContain("patent-law");
  });

  it("retires a career that leaves the catalog instead of deleting it, and restores it", async () => {
    const db = getDb();
    const id = await careerId("title-examiner");
    const { res } = await publish(without("title-examiner"));
    expect(res).toMatchObject({ published: true, retired: ["title-examiner"] });
    const [row] = await db.select().from(legalCareers).where(eq(legalCareers.id, id));
    expect(row!.status).toBe("retired");
    expect(await getCareer("title-examiner")).toBeNull();
    expect((await listCareers()).some((c) => c.slug === "title-examiner")).toBe(false);
    expect((await careerCounts()).total).toBe(LEGAL_CAREERS.length - 1);

    await publish();
    const [back] = await db.select().from(legalCareers).where(eq(legalCareers.id, id));
    expect(back!.status).toBe("active");
    expect(await getCareer("title-examiner")).not.toBeNull();
  });

  it("refuses to publish an invalid catalog", async () => {
    const broken = LEGAL_CAREERS.map((c) =>
      c.slug === "paralegal" ? { ...c, related: ["no-such-career"] } : c,
    );
    const { res, ctx } = await publish(broken);
    expect(res).toMatchObject({ published: false });
    expect(ctx.counters.errors).toBeGreaterThan(0);
    const paralegal = await getCareer("paralegal");
    expect(paralegal!.related.length).toBeGreaterThan(0);
  });
});

describe("labor figures", () => {
  it("shows the verified BLS figure with source and reference period", async () => {
    const pd = await getCareer("public-defender");
    expect(pd!.labor).toMatchObject({
      soc_code: "23-1011",
      median_annual_wage: 159670,
      reference_period: "May 2025",
      source_url: "https://www.bls.gov/ooh/legal/lawyers.htm",
    });
    expect(pd!.labor!.note).toMatch(/does not break out/);
    const agent = await getCareer("patent-agent");
    expect(agent!.labor).toBeNull();
  });

  it("never shows an unverified row, even a newer one", async () => {
    const db = getDb();
    const id = await careerId("court-reporter");
    await db.insert(legalCareerLaborStatistics).values({
      careerId: id,
      socCode: "27-3092",
      occupationTitle: "Court Reporters (unverified test row)",
      referencePeriod: "May 2099",
      medianAnnualWage: 999999,
      sourceOrganization: "Test",
      sourceUrl: "https://example.test/",
      retrievedOn: "2099-01-01",
      verificationStatus: "unverified",
    });
    const cr = await getCareer("court-reporter");
    expect(cr!.labor!.median_annual_wage).toBe(72420);
    const [cmp] = await getCareersForCompare(["court-reporter"]);
    expect(cmp!.labor!.median_annual_wage).toBe(72420);

    // A career whose only row is unverified shows no figure at all.
    const agentId = await careerId("patent-agent");
    await db.insert(legalCareerLaborStatistics).values({
      careerId: agentId,
      socCode: "23-1011",
      occupationTitle: "Unverified test row",
      referencePeriod: "May 2025",
      medianAnnualWage: 123456,
      sourceOrganization: "Test",
      sourceUrl: "https://example.test/",
      retrievedOn: "2026-12-05",
      verificationStatus: "pending_review",
    });
    expect((await getCareer("patent-agent"))!.labor).toBeNull();
  });

  it("supersedes a figure the catalog no longer maps, keeping the row", async () => {
    const db = getDb();
    const id = await careerId("mediator");
    const remapped = LEGAL_CAREERS.map((c) =>
      c.slug === "mediator" ? { ...c, soc: undefined } : c,
    );
    const { res } = await publish(remapped);
    expect(res).toMatchObject({ published: true, laborSuperseded: 1 });
    expect((await getCareer("mediator"))!.labor).toBeNull();
    const rows = await db
      .select()
      .from(legalCareerLaborStatistics)
      .where(eq(legalCareerLaborStatistics.careerId, id));
    expect(rows.map((r) => r.verificationStatus)).toEqual(["superseded"]);

    await publish();
    expect((await getCareer("mediator"))!.labor!.median_annual_wage).toBe(75530);
    const restored = await db
      .select()
      .from(legalCareerLaborStatistics)
      .where(
        and(
          eq(legalCareerLaborStatistics.careerId, id),
          eq(legalCareerLaborStatistics.verificationStatus, "verified"),
        ),
      );
    expect(restored).toHaveLength(1);
  });
});

describe("career pages' loaders", () => {
  it("lists only schools with verified program evidence in the career's areas", async () => {
    const db = getDb();
    const verifiedSchool = await createSchool();
    const unverifiedSchool = await createSchool();
    const [area] = await db
      .select()
      .from(practiceAreas)
      .where(eq(practiceAreas.slug, "patent-law"));
    for (const [school, status] of [
      [verifiedSchool, "verified"],
      [unverifiedSchool, "pending_review"],
    ] as const) {
      const [program] = await db
        .insert(programs)
        .values({
          lawSchoolId: school.id,
          kind: "clinic",
          name: "Patent Clinic",
          verificationStatus: "verified",
          status: "active",
        })
        .returning();
      await db.insert(programPracticeAreaLinks).values({
        programId: program!.id,
        lawSchoolId: school.id,
        practiceAreaId: area!.id,
        matchMethod: "manual",
        verificationStatus: status,
      });
    }
    const detail = await getCareer("patent-attorney");
    const slugs = detail!.schools.map((s) => s.school_slug);
    expect(slugs).toContain(verifiedSchool.slug);
    expect(slugs).not.toContain(unverifiedSchool.slug);
    expect(detail!.schoolTotal).toBe(1);
    expect(detail!.schools[0]!.areas).toContain("Patent Law");
  });

  it("returns null for unknown or malformed slugs and keeps compare order", async () => {
    expect(await getCareer("no-such-career")).toBeNull();
    expect(await getCareer("../etc")).toBeNull();
    const cmp = await getCareersForCompare(["judge", "nope", "paralegal"]);
    expect(cmp.map((c) => c.career.slug)).toEqual(["judge", "paralegal"]);
  });

  it("is readable by the application role under RLS (public catalog)", async () => {
    const user = await createUser("careers");
    const n = await withUserScope(user.id, async (tx) => {
      const r = await tx.execute<{ n: number }>(
        sql`select count(*)::int as n from legal_careers where status = 'active'`,
      );
      return r.rows[0]!.n;
    });
    expect(n).toBe(LEGAL_CAREERS.length);
  });
});
