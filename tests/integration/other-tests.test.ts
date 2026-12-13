import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  admissionsStatistics,
  advisingRelationships,
  advisorProfiles,
  applicantTestScores,
  savedSchools,
  userRoles,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { highestOfficialLsat } from "@/lib/lsat/official";
import { compareGre, completedGre, latestGre } from "@/lib/lsat/gre";
import { createSchool, createUser } from "./helpers";

/*
 * JD-Next scores and GRE history. JD-Next is an official-only test on its own 400-1,000 scale;
 * neither it nor the GRE ever enters LSAT figures. Advisors see JD-Next only under the existing
 * 'lsat' (test score) scope.
 */

const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", async () => {
  const { getDb: db } = await import("@/lib/db/client");
  const { userRoles: roles } = await import("@/db/schema");
  const { and: andFn, eq: eqFn } = await import("drizzle-orm");
  return {
    getSessionUser: async () => session.current,
    requireUser: async () => session.current,
    assertAdmin: async () => {
      const u = session.current;
      const isAdmin =
        u &&
        (
          await db()
            .select()
            .from(roles)
            .where(andFn(eqFn(roles.userId, u.id), eqFn(roles.role, "admin")))
        ).length > 0;
      if (!isAdmin) throw new Error("Not authorized");
      return u;
    },
  };
});

const { addTestScore } = await import("@/server/actions/workspace");
const advising = await import("@/server/actions/advising");
const lsat = await import("@/server/lsat");
const { getAdvisorStudent } = await import("@/server/advising");

type U = Awaited<ReturnType<typeof createUser>>;
let student: U, advisor: U, admin: U;
let greSchool: Awaited<ReturnType<typeof createSchool>>;
let plainSchool: Awaited<ReturnType<typeof createSchool>>;

const as = (u: U | null) => {
  session.current = u;
};
const ok = (r: { ok: boolean; error?: string }) => {
  expect(r.error ?? "").toBe("");
  expect(r.ok).toBe(true);
};

beforeAll(async () => {
  student = await createUser("jdn-student");
  advisor = await createUser("jdn-advisor");
  admin = await createUser("jdn-admin");
  await getDb().insert(userRoles).values({ userId: admin.id, role: "admin" });
  greSchool = await createSchool();
  plainSchool = await createSchool();
  await getDb()
    .insert(admissionsStatistics)
    .values([
      {
        lawSchoolId: greSchool.id,
        reportYear: 2024,
        cohort: "all",
        greVerbal25: 150,
        greVerbal50: 152,
        greVerbal75: 154,
        verificationStatus: "verified",
      },
      // The latest verified year is the one used, even when an earlier year had more figures.
      {
        lawSchoolId: greSchool.id,
        reportYear: 2025,
        cohort: "all",
        lsat50: 160,
        greEnrollees: 12,
        greVerbal25: 155,
        greVerbal50: 158,
        greVerbal75: 161,
        greQuant25: 150,
        greQuant50: 153,
        greQuant75: 157,
        greWriting25: 4,
        greWriting50: 4.5,
        greWriting75: 5,
        verificationStatus: "verified",
      },
      {
        lawSchoolId: plainSchool.id,
        reportYear: 2025,
        cohort: "all",
        lsat50: 155,
        greEnrollees: 0,
        verificationStatus: "verified",
      },
    ]);
  await withUserScope(student.id, (tx) =>
    tx.insert(savedSchools).values([
      { userId: student.id, lawSchoolId: greSchool.id },
      { userId: student.id, lawSchoolId: plainSchool.id },
    ]),
  );

  as(admin);
  ok(
    await advising.grantAdvisorRole({
      email: advisor.email,
      role: "peer_advisor",
      displayName: "JD-Next Advisor",
    }),
  );
  const [profile] = await getDb()
    .select()
    .from(advisorProfiles)
    .where(eq(advisorProfiles.userId, advisor.id));
  as(student);
  ok(await advising.connectByInviteCode({ code: profile!.inviteCode }));
  const [rel] = await getDb()
    .select()
    .from(advisingRelationships)
    .where(eq(advisingRelationships.studentId, student.id));
  as(advisor);
  ok(await advising.respondToRelationship({ relationshipId: rel!.id, action: "accept" }));
});
beforeEach(() => as(null));
afterAll(async () => {
  await getPool().end();
});

describe("JD-Next scores", () => {
  it("records a JD-Next score from the profile as an official, completed attempt", async () => {
    as(student);
    ok(await addTestScore({ test: "jd_next", jdNextScore: 790, testDate: "2026-08-15" }));
    ok(await addTestScore({ test: "lsat", lsatScore: 164, testDate: "2026-09-12" }));
    const rows = await withUserScope(student.id, (tx) =>
      tx.select().from(applicantTestScores).where(eq(applicantTestScores.test, "jd_next")),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      jdNextScore: 790,
      lsatScore: null,
      attemptKind: "official",
      attemptStatus: "completed",
      testFormat: "unknown",
    });
  });

  it("rejects scores off JD-Next's published scale and a missing score", async () => {
    as(student);
    for (const jdNextScore of [395, 1010, 795, 180]) {
      const r = await addTestScore({ test: "jd_next", jdNextScore, testDate: "2026-08-15" });
      expect(r.ok, String(jdNextScore)).toBe(false);
    }
    expect((await addTestScore({ test: "jd_next", testDate: "2026-08-15" })).ok).toBe(false);
    // A planned JD-Next needs no score.
    ok(await addTestScore({ test: "jd_next", testDate: "2027-03-01", isPlanned: true }));
  });

  it("the database refuses a practice JD-Next, an off-scale score and a score on another test", async () => {
    const attempt = (values: Partial<typeof applicantTestScores.$inferInsert>) =>
      withUserScope(student.id, (tx) =>
        tx.insert(applicantTestScores).values({ userId: student.id, test: "jd_next", ...values }),
      );
    await expect(attempt({ jdNextScore: 800, attemptKind: "practice" })).rejects.toThrow();
    await expect(attempt({ jdNextScore: 805 })).rejects.toThrow();
    await expect(attempt({ jdNextScore: 1100 })).rejects.toThrow();
    await expect(attempt({ test: "lsat", jdNextScore: 800 })).rejects.toThrow();
    await expect(attempt({ test: "jd-next" as never, jdNextScore: 800 })).rejects.toThrow();
  });

  it("never enters LSAT attempts, LSAT statistics or the LSAT school comparison", async () => {
    const attempts = await lsat.loadAttempts(student.id);
    expect(attempts.every((a) => a.test === "lsat")).toBe(true);
    const all = await withUserScope(student.id, (tx) => tx.select().from(applicantTestScores));
    expect(highestOfficialLsat(all)).toBe(164);
    const other = await lsat.loadOtherAdmissionsTests(student.id);
    expect(other.map((r) => r.test).sort()).toEqual(["jd_next", "jd_next"]);
  });

  it("the advisor sees JD-Next only while the student shares test scores", async () => {
    const shareLsat = async (on: boolean) => {
      as(student);
      ok(
        await advising.updateSharing({
          advisorId: advisor.id,
          scopes: on ? ["lsat"] : [],
          essays: [],
          documents: [],
        }),
      );
    };
    const visible = () =>
      withUserScope(advisor.id, (tx) =>
        tx.select().from(applicantTestScores).where(eq(applicantTestScores.test, "jd_next")),
      );
    expect(await visible()).toEqual([]);
    expect((await getAdvisorStudent(advisor.id, student.id))!.lsat).toBeNull();

    await shareLsat(true);
    expect((await visible()).length).toBe(2);
    const rec = await getAdvisorStudent(advisor.id, student.id);
    expect(
      rec!.lsat!.scores.find((s) => s.test === "jd_next" && s.jdNextScore === 790),
    ).toBeTruthy();

    await shareLsat(false);
    expect(await visible()).toEqual([]);
    expect((await getAdvisorStudent(advisor.id, student.id))!.lsat).toBeNull();
  });
});

describe("GRE history", () => {
  it("keeps GRE rows apart and reads saved schools' latest published GRE percentiles", async () => {
    as(student);
    ok(
      await addTestScore({
        test: "gre",
        greVerbal: 156,
        greQuant: 150,
        greWriting: 4.5,
        testDate: "2026-05-01",
      }),
    );
    ok(
      await addTestScore({
        test: "gre",
        greVerbal: 160,
        greQuant: 154,
        greWriting: 5,
        testDate: "2026-07-01",
      }),
    );
    const rows = await lsat.loadOtherAdmissionsTests(student.id);
    const scores = completedGre(rows);
    expect(scores.map((s) => s.testDate)).toEqual(["2026-05-01", "2026-07-01"]);
    const latest = latestGre(scores)!;
    expect(latest).toMatchObject({ verbal: 160, quant: 154, writing: 5 });

    const schools = await lsat.loadSavedSchoolGrePercentiles(student.id);
    const g = schools.find((s) => s.slug === greSchool.slug)!;
    expect(g.reportYear).toBe(2025);
    expect(g.greEnrollees).toBe(12);
    expect(g.verbal).toEqual({ p25: 155, p50: 158, p75: 161 });
    expect(g.writing).toEqual({ p25: 4, p50: 4.5, p75: 5 });
    const c = compareGre(latest, g);
    expect(c.verbal).toMatchObject({ vs50: 2, band: "between_50_75" });
    expect(c.quant).toMatchObject({ vs50: 1, band: "between_50_75" });
    expect(c.writing).toMatchObject({ vs50: 0.5, band: "between_50_75" });

    // A school that reported no GRE percentiles has nulls, rendered "Not reported", never 0.
    const p = schools.find((s) => s.slug === plainSchool.slug)!;
    expect(p.verbal).toEqual({ p25: null, p50: null, p75: null });
    expect(compareGre(latest, p).verbal!.band).toBe("insufficient_data");
  });

  it("another student cannot read these scores", async () => {
    const other = await createUser("jdn-other");
    expect(await lsat.loadOtherAdmissionsTests(other.id)).toEqual([]);
    expect(await lsat.loadSavedSchoolGrePercentiles(other.id)).toEqual([]);
  });
});
