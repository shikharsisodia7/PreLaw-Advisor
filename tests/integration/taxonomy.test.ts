import fs from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  applicantPracticeInterests,
  applicantProfileMajors,
  applicantProfiles,
  candidateChanges,
  cipFields,
  practiceAreas,
  programPracticeAreaLinks,
  programs,
  programTypes,
  schoolCoverageStates,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { buildCoverageReport } from "@/ingest/coverage";
import { setCoverageStateDb } from "@/ingest/coverage-states";
import { runMajorsJob } from "@/ingest/jobs/majors";
import { runAreaLinksJob } from "@/ingest/jobs/practice-area-links";
import { runTaxonomyJob } from "@/ingest/jobs/taxonomy";
import { applyRecord, dbErrorMessage, finishRun, startRun } from "@/ingest/store";
import { parseCipCsv } from "@/lib/taxonomy/cip";
import { PRACTICE_AREAS } from "@/lib/taxonomy/practice-areas";
import { PROGRAM_TYPES } from "@/lib/taxonomy/program-types";
import { approveCandidate, rejectCandidate } from "@/server/review-core";
import { createSchool, createUser } from "./helpers";

const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", () => ({
  getSessionUser: async () => session.current,
  requireUser: async () => session.current,
  assertAdmin: async () => {
    throw new Error("Not authorized");
  },
  checkAdmin: async () => ({ ok: false, reason: "forbidden" }),
}));
const { saveProfile } = await import("@/server/actions/workspace");

const reviewer = { userId: null, label: "Test reviewer (delegated)" };
const quiet = { log: () => undefined };

let A: Awaited<ReturnType<typeof createUser>>;
let B: Awaited<ReturnType<typeof createUser>>;

beforeAll(async () => {
  A = await createUser("tax-a");
  B = await createUser("tax-b");
  const db = getDb();
  const t = await startRun(db, "practice_areas", {}, quiet);
  await runTaxonomyJob(t);
  await finishRun(t);
  // The import job refuses a partial file (tested below), so the sample rows are loaded directly.
  const sample = parseCipCsv(fs.readFileSync("tests/fixtures/cip2020-sample.csv", "utf8"));
  await db
    .insert(cipFields)
    .values(sample.rows.map((r) => ({ ...r, cipVersion: "2020" })))
    .onConflictDoNothing();
});
beforeEach(() => {
  session.current = null;
});
afterAll(async () => {
  await getPool().end();
});

describe("catalog publication", () => {
  it("publishes every area and program type, and publishing again changes nothing", async () => {
    const db = getDb();
    const count = async () =>
      (await db.select({ n: sql<number>`count(*)::int` }).from(practiceAreas))[0]!.n;
    expect(await count()).toBe(PRACTICE_AREAS.length);
    const again = await startRun(db, "practice_areas", {}, quiet);
    await runTaxonomyJob(again);
    await finishRun(again);
    expect(await count()).toBe(PRACTICE_AREAS.length);
    const types = await db.select().from(programTypes);
    expect(types.map((r) => r.key).sort()).toEqual(PROGRAM_TYPES.map((r) => r.key).sort());
  });

  it("stores a subarea under its parent", async () => {
    const db = getDb();
    const child = PRACTICE_AREAS.find((a) => a.parent)!;
    const [row] = await db.select().from(practiceAreas).where(eq(practiceAreas.slug, child.slug));
    const [parent] = await db
      .select()
      .from(practiceAreas)
      .where(eq(practiceAreas.id, row!.parentId!));
    expect(parent!.slug).toBe(child.parent);
  });

  it("refuses to import a truncated CIP file", async () => {
    const db = getDb();
    const before = (await db.select({ n: sql<number>`count(*)::int` }).from(cipFields))[0]!.n;
    const run = await startRun(db, "majors", {}, quiet);
    const res = await runMajorsJob(run, { file: "tests/fixtures/cip2020-sample.csv" });
    await finishRun(run);
    expect(res).toMatchObject({ imported: 0 });
    expect((await db.select({ n: sql<number>`count(*)::int` }).from(cipFields))[0]!.n).toBe(before);
  });

  it("stores CIP fields from the official file format at all three levels", async () => {
    const db = getDb();
    const [series] = await db.select().from(cipFields).where(eq(cipFields.code, "45"));
    const [program] = await db.select().from(cipFields).where(eq(cipFields.code, "45.1001"));
    expect(series).toMatchObject({ level: 2, cipVersion: "2020" });
    expect(program).toMatchObject({ level: 6, seriesCode: "45", parentCode: "45.10" });
    expect(program!.title).toMatch(/Political Science/);
  });
});

describe("programs and area links are published only through review", () => {
  it("keeps a crawled program and its area link out of the evidence view until both are approved", async () => {
    const db = getDb();
    const school = await createSchool();
    const evidence = async () =>
      (
        await db.execute<{ practice_area_slug?: string }>(
          sql`select * from school_practice_area_evidence where law_school_id = ${school.id}`,
        )
      ).rows;

    const run = await startRun(db, "programs", {}, quiet);
    const res = await applyRecord(run, {
      table: programs,
      tableName: "programs",
      key: { lawSchoolId: school.id, kind: "clinic", name: "Immigration Law Clinic" },
      values: {
        sourceUrl: "https://law.fixture.test/clinics/",
        evidenceExcerpt: "Immigration Law Clinic",
        status: "active",
      },
      lawSchoolId: school.id,
      snapshotId: null,
      checks: [{ rule: "crawled_value_requires_admin_review", passed: false, message: "crawled" }],
      confidence: 0.8,
      evidence: "Immigration Law Clinic",
    });
    await finishRun(run);
    expect(res.action).toBe("pending");
    expect(
      await db.select().from(programs).where(eq(programs.lawSchoolId, school.id)),
    ).toHaveLength(0);

    const [cand] = await db
      .select()
      .from(candidateChanges)
      .where(eq(candidateChanges.lawSchoolId, school.id));
    expect((await approveCandidate(db, cand!.id, "Listed on the clinics page", reviewer)).ok).toBe(
      true,
    );
    const [program] = await db.select().from(programs).where(eq(programs.lawSchoolId, school.id));
    expect(program).toMatchObject({ verificationStatus: "verified", status: "active" });
    expect(program!.firstSeenAt).toBeInstanceOf(Date);
    expect(program!.lastSeenAt).toBeInstanceOf(Date);

    // A verified program alone connects the school to nothing.
    expect(await evidence()).toHaveLength(0);

    const links = await startRun(db, "practice_areas", {}, quiet);
    const stats = await runAreaLinksJob(links, { school: school.slug });
    await finishRun(links);
    expect(stats.proposed).toBe(1);
    expect(
      await db
        .select()
        .from(programPracticeAreaLinks)
        .where(eq(programPracticeAreaLinks.lawSchoolId, school.id)),
    ).toHaveLength(0);
    expect(await evidence()).toHaveLength(0);

    const [linkCand] = await db
      .select()
      .from(candidateChanges)
      .where(
        and(
          eq(candidateChanges.lawSchoolId, school.id),
          eq(candidateChanges.entityTable, "program_practice_area_links"),
        ),
      );
    expect(linkCand!.status).toBe("pending");
    expect((await approveCandidate(db, linkCand!.id, "Name states the area", reviewer)).ok).toBe(
      true,
    );
    const [link] = await db
      .select()
      .from(programPracticeAreaLinks)
      .where(eq(programPracticeAreaLinks.lawSchoolId, school.id));
    expect(link).toMatchObject({ matchMethod: "keyword", verificationStatus: "verified" });
    expect(await evidence()).toHaveLength(1);
  });

  it("publishes nothing when a proposed link is rejected", async () => {
    const db = getDb();
    const school = await createSchool();
    const [p] = await db
      .insert(programs)
      .values({
        lawSchoolId: school.id,
        kind: "clinic",
        name: "Tax Clinic",
        verificationStatus: "verified",
        status: "active",
      })
      .returning();
    const run = await startRun(db, "practice_areas", {}, quiet);
    await runAreaLinksJob(run, { school: school.slug });
    await finishRun(run);
    const [cand] = await db
      .select()
      .from(candidateChanges)
      .where(eq(candidateChanges.lawSchoolId, school.id));
    expect((await rejectCandidate(db, cand!.id, "Not about this area", reviewer)).ok).toBe(true);
    expect(
      await db
        .select()
        .from(programPracticeAreaLinks)
        .where(eq(programPracticeAreaLinks.programId, p!.id)),
    ).toHaveLength(0);
  });

  it("rejects a program of an unknown type", async () => {
    const school = await createSchool();
    let err: unknown = null;
    try {
      await getDb()
        .insert(programs)
        .values({ lawSchoolId: school.id, kind: "law_major", name: "Invented" });
    } catch (e) {
      err = e;
    }
    expect(dbErrorMessage(err)).toMatch(/foreign key|program_types/);
  });
});

describe("coverage", () => {
  it("stores one state per school and dimension and protects a reviewer's decision", async () => {
    const db = getDb();
    const school = await createSchool();
    const base = { lawSchoolId: school.id, dimension: "programOfferings" as const };
    expect(
      await setCoverageStateDb(db, {
        ...base,
        state: "verified_not_published",
        reason: "The school publishes no program list.",
        determinedBy: "Test reviewer",
      }),
    ).toBe(true);
    expect(
      await setCoverageStateDb(db, {
        ...base,
        state: "retrieval_blocked",
        reason: "403",
        determinedBy: "ingestion:programs",
      }),
    ).toBe(false);
    const rows = await db
      .select()
      .from(schoolCoverageStates)
      .where(eq(schoolCoverageStates.lawSchoolId, school.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      state: "verified_not_published",
      determinedBy: "Test reviewer",
    });
  });

  it("refuses a state outside the defined set", async () => {
    const school = await createSchool();
    let err: unknown = null;
    try {
      await getDb().insert(schoolCoverageStates).values({
        lawSchoolId: school.id,
        dimension: "essays",
        state: "probably_fine",
        reason: "x",
        determinedBy: "test",
      });
    } catch (e) {
      err = e;
    }
    expect(dbErrorMessage(err)).toMatch(/school_coverage_state_value/);
  });

  it("reports value coverage and resolved coverage separately, from the database", async () => {
    const report = await buildCoverageReport(getDb());
    expect(report.schoolCount).toBeGreaterThan(0);
    expect(report.schools).toHaveLength(report.schoolCount);
    for (const [dim, value] of Object.entries(report.percentages)) {
      const resolved = report.resolved[dim as keyof typeof report.resolved];
      expect(value).toBeGreaterThanOrEqual(0);
      expect(resolved).toBeLessThanOrEqual(100);
      // An explained absence resolves a question without supplying a value.
      expect(resolved).toBeGreaterThanOrEqual(value);
    }
  });
});

describe("profile taxonomy selections", () => {
  it("saves majors, areas of interest and career settings as separate things", async () => {
    session.current = A;
    const res = await saveProfile({
      majors: [
        { kind: "primary_major", text: "", code: "45.1001" },
        { kind: "additional_major", text: "Peace and Justice Studies", code: "" },
        { kind: "minor", text: "Made-up code", code: "99.9999" },
      ],
      practiceAreas: ["immigration-law", "not-an-area"],
      careerSettings: ["government"],
      formatPreferences: ["full_time", "part_time"],
    } as Parameters<typeof saveProfile>[0]);
    expect(res.ok).toBe(true);

    const majors = await withUserScope(A.id, (tx) =>
      tx.select().from(applicantProfileMajors).orderBy(applicantProfileMajors.kind),
    );
    expect(majors).toHaveLength(3);
    expect(majors.find((m) => m.kind === "primary_major")).toMatchObject({
      cipCode: "45.1001",
      customName: null,
    });
    // A custom major is kept as written, and an unknown code is never stored.
    expect(majors.find((m) => m.kind === "additional_major")).toMatchObject({
      cipCode: null,
      customName: "Peace and Justice Studies",
    });
    expect(majors.find((m) => m.kind === "minor")).toMatchObject({
      cipCode: null,
      customName: "Made-up code",
    });

    const interests = await withUserScope(A.id, (tx) =>
      tx.select().from(applicantPracticeInterests),
    );
    expect(interests).toHaveLength(1);
    const [profile] = await withUserScope(A.id, (tx) => tx.select().from(applicantProfiles));
    expect(profile).toMatchObject({
      careerSettings: ["government"],
      formatPreferences: ["full_time", "part_time"],
      ftPtPreference: "either",
    });
    expect(profile!.undergraduateMajor).toMatch(/Political Science/);
  });

  it("refuses to save when signed out", async () => {
    const res = await saveProfile({ practiceAreas: ["tax-law"] } as Parameters<
      typeof saveProfile
    >[0]);
    expect(res.ok).toBe(false);
  });

  it("hides one applicant's majors and interests from another", async () => {
    await withUserScope(B.id, async (tx) => {
      expect(await tx.select().from(applicantProfileMajors)).toHaveLength(0);
      expect(await tx.select().from(applicantPracticeInterests)).toHaveLength(0);
      const del = await tx
        .delete(applicantProfileMajors)
        .where(eq(applicantProfileMajors.userId, A.id))
        .returning();
      expect(del).toHaveLength(0);
    });
    const still = await withUserScope(A.id, (tx) => tx.select().from(applicantProfileMajors));
    expect(still).toHaveLength(3);
  });

  it("rejects a major or interest written under another applicant's id", async () => {
    const [area] = await getDb().select().from(practiceAreas).limit(1);
    for (const attempt of [
      () =>
        withUserScope(B.id, (tx) =>
          tx
            .insert(applicantProfileMajors)
            .values({ userId: A.id, kind: "minor", customName: "spoof" }),
        ),
      () =>
        withUserScope(B.id, (tx) =>
          tx.insert(applicantPracticeInterests).values({ userId: A.id, practiceAreaId: area!.id }),
        ),
    ]) {
      let err: unknown = null;
      try {
        await attempt();
      } catch (e) {
        err = e;
      }
      expect(dbErrorMessage(err)).toMatch(/row-level security/);
    }
  });

  it("lets a signed-in applicant read the public catalog but not change it", async () => {
    await withUserScope(B.id, async (tx) => {
      expect((await tx.select().from(practiceAreas)).length).toBe(PRACTICE_AREAS.length);
      expect((await tx.select().from(cipFields)).length).toBeGreaterThan(0);
    });
    let err: unknown = null;
    try {
      await withUserScope(B.id, (tx) => tx.execute(sql`update practice_areas set name = 'x'`));
    } catch (e) {
      err = e;
    }
    expect(dbErrorMessage(err)).toMatch(/permission denied/);
  });
});
