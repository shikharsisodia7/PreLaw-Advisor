import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  applicantProfiles,
  applicantTestScores,
  applications,
  barJurisdictions,
  conditionalScholarshipStatistics,
  costOfAttendanceComponents,
  financialScenarios,
  interviewQuestions,
  tuitionCosts,
  userInterviewAnswers,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { finishRun, startRun } from "@/ingest/store";
import { createSchool, createUser, ensureTestCycle } from "./helpers";

const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", () => ({
  getSessionUser: async () => session.current,
  requireUser: async () => session.current,
}));

const { saveScenario, deleteScenario } = await import("@/server/actions/finance");
const {
  saveInterviewAnswer,
  markInterviewPracticed,
  markQuestionPracticed,
  deleteInterviewAnswer,
} = await import("@/server/actions/interviews");
const { addMpreAttempt, deleteMpreAttempt, saveBarTargets } =
  await import("@/server/actions/bar-planning");
const { listScenarios, getScenario, prefillFromSchool, latestConditionalStats } =
  await import("@/server/finance");
const { listAnswers } = await import("@/server/interviews");
const { runBarJurisdictionsJob } = await import("@/ingest/jobs/bar-jurisdictions");
const { runInterviewQuestionsJob } = await import("@/ingest/jobs/interview-questions");

let A: Awaited<ReturnType<typeof createUser>>;
let B: Awaited<ReturnType<typeof createUser>>;
let school: Awaited<ReturnType<typeof createSchool>>;
let appA: string;

async function runJob(job: "bar_jurisdictions" | "interview_questions") {
  const ctx = await startRun(getDb(), job, {}, { log: () => undefined });
  const summary =
    job === "bar_jurisdictions"
      ? await runBarJurisdictionsJob(ctx)
      : await runInterviewQuestionsJob(ctx);
  await finishRun(ctx, summary);
  return { summary, counters: ctx.counters };
}

beforeAll(async () => {
  A = await createUser("planning-a");
  B = await createUser("planning-b");
  school = await createSchool();
  const cycle = await ensureTestCycle("2026-2027");
  const cycleId =
    cycle?.id ??
    (await getDb().query.admissionsCycles.findFirst({
      where: (c, { eq: e }) => e(c.label, "2026-2027"),
    }))!.id;
  appA = await withUserScope(A.id, async (tx) => {
    const [row] = await tx
      .insert(applications)
      .values({ userId: A.id, lawSchoolId: school.id, cycleId })
      .returning({ id: applications.id });
    return row!.id;
  });
});
beforeEach(() => {
  session.current = null;
});
afterAll(async () => {
  await getPool().end();
});

const scenarioInput = (over: Record<string, unknown> = {}) => ({
  name: "Plan A",
  lawSchoolId: school.id,
  years: "3",
  tuitionAnnual: "60000",
  feesAnnual: "1500",
  housingAnnual: "",
  annualIncreasePct: "3",
  scholarshipAnnual: "20000",
  scholarshipConditional: true,
  scholarshipConditions: "Keep a 3.0 GPA",
  loanInterestRatePct: "8.07",
  loanOriginationFeePct: "1.057",
  repaymentYears: "10",
  ...over,
});

describe("financial scenarios", () => {
  let id: string;

  it("requires a session", async () => {
    const res = await saveScenario(scenarioInput());
    expect(res).toMatchObject({ ok: false, code: "unauthenticated" });
  });

  it("creates, reads, updates and validates a scenario", async () => {
    session.current = A;
    const res = await saveScenario(scenarioInput({ applicationId: appA }));
    expect(res.ok).toBe(true);
    id = (res as { data: { id: string } }).data.id;
    const s = await getScenario(A.id, id);
    expect(s).toMatchObject({
      name: "Plan A",
      tuitionAnnual: 60000,
      housingAnnual: 0,
      annualIncreasePct: 3,
      loanInterestRatePct: 8.07,
      loanOriginationFeePct: 1.057,
      applicationId: appA,
      scholarshipConditional: true,
    });
    const upd = await saveScenario(scenarioInput({ id, name: "Plan A2", tuitionAnnual: "61000" }));
    expect(upd.ok).toBe(true);
    expect((await getScenario(A.id, id))!.tuitionAnnual).toBe(61000);
    expect(await listScenarios(A.id)).toHaveLength(1);

    const bad = await saveScenario(scenarioInput({ years: "9" }));
    expect(bad).toMatchObject({ ok: false, code: "invalid" });
    const badRate = await saveScenario(scenarioInput({ loanInterestRatePct: "40" }));
    expect(badRate).toMatchObject({ ok: false, code: "invalid" });
    const badMoney = await saveScenario(scenarioInput({ tuitionAnnual: "-5" }));
    expect(badMoney).toMatchObject({ ok: false, code: "invalid" });
    const noName = await saveScenario(scenarioInput({ name: "  " }));
    expect(noName).toMatchObject({ ok: false, code: "invalid" });
  });

  it("isolates scenarios between users (RLS)", async () => {
    expect(await listScenarios(B.id)).toEqual([]);
    expect(await getScenario(B.id, id)).toBeNull();
    session.current = B;
    const hijack = await saveScenario(scenarioInput({ id, name: "Mine now" }));
    expect(hijack).toMatchObject({ ok: false, code: "not_found" });
    expect(await deleteScenario(id)).toMatchObject({ ok: false, code: "not_found" });
    const direct = await withUserScope(B.id, (tx) =>
      tx
        .update(financialScenarios)
        .set({ name: "x" })
        .where(eq(financialScenarios.id, id))
        .returning(),
    );
    expect(direct).toHaveLength(0);
    expect((await getScenario(A.id, id))!.name).toBe("Plan A2");
  });

  it("refuses to attach a scenario to another user's application", async () => {
    session.current = B;
    const res = await saveScenario(scenarioInput({ applicationId: appA }));
    expect(res).toMatchObject({ ok: false, code: "not_found" });
    await expect(
      withUserScope(B.id, (tx) =>
        tx.insert(financialScenarios).values({ userId: B.id, name: "x", applicationId: appA }),
      ),
    ).rejects.toThrow();
    await expect(
      withUserScope(B.id, (tx) =>
        tx.insert(financialScenarios).values({ userId: A.id, name: "spoof" }),
      ),
    ).rejects.toThrow();
  });

  it("deletes the owner's scenario", async () => {
    session.current = A;
    expect((await deleteScenario(id)).ok).toBe(true);
    expect(await listScenarios(A.id)).toEqual([]);
  });
});

describe("prefill from a school's verified figures", () => {
  it("uses only verified rows from the latest year and leaves the rest blank", async () => {
    const db = getDb();
    await db.insert(tuitionCosts).values([
      {
        lawSchoolId: school.id,
        reportYear: 2024,
        academicYear: "2024-2025",
        track: "full_time",
        residency: "nonresident",
        basis: "annual",
        tuition: 55000,
        fees: 1000,
        verificationStatus: "verified",
      },
      {
        lawSchoolId: school.id,
        reportYear: 2025,
        academicYear: "2025-2026",
        track: "full_time",
        residency: "nonresident",
        basis: "annual",
        tuition: 58000,
        fees: null,
        verificationStatus: "verified",
      },
      {
        lawSchoolId: school.id,
        reportYear: 2026,
        academicYear: "2026-2027",
        track: "full_time",
        residency: "nonresident",
        basis: "annual",
        tuition: 99999,
        fees: 9999,
        verificationStatus: "pending_review",
      },
    ]);
    await db.insert(costOfAttendanceComponents).values({
      lawSchoolId: school.id,
      academicYear: "2025-2026",
      component: "living_off_campus",
      label: "Living expenses (off campus)",
      amount: 24000,
      verificationStatus: "verified",
    });
    await db.insert(conditionalScholarshipStatistics).values({
      lawSchoolId: school.id,
      reportYear: 2025,
      academicYear: "2024-2025",
      offersConditionalScholarships: true,
      studentsReceiving: 40,
      reducedOrEliminated: 6,
      verificationStatus: "verified",
    });

    const p = await prefillFromSchool(school.id, "nonresident", "off");
    expect(p).not.toBeNull();
    expect(p!.academicYear).toBe("2025-2026");
    expect(p!.reportYear).toBe(2025);
    expect(p!.values).toEqual({ tuitionAnnual: 58000, housingAnnual: 24000 });
    expect(p!.missing).toContain("Fees");
    expect(p!.prefillSource).toMatch(/ABA Standard 509, 2025 report/);

    const resident = await prefillFromSchool(school.id, "resident", "off");
    expect(resident!.values.tuitionAnnual).toBeUndefined();

    const stats = await latestConditionalStats(school.id);
    expect(stats).toMatchObject({
      studentsReceiving: 40,
      reducedOrEliminated: 6,
      reportYear: 2025,
    });
    expect(
      await prefillFromSchool("00000000-0000-4000-8000-000000000000", "resident", "off"),
    ).toBeNull();
  });
});

describe("prefill when a school moved to per-credit billing", () => {
  it("does not reuse an older annual figure", async () => {
    const other = await createSchool();
    await getDb()
      .insert(tuitionCosts)
      .values([
        {
          lawSchoolId: other.id,
          reportYear: 2017,
          academicYear: "2017-2018",
          track: "full_time",
          residency: "resident",
          basis: "annual",
          tuition: 48000,
          fees: 500,
          verificationStatus: "verified",
        },
        {
          lawSchoolId: other.id,
          reportYear: 2025,
          academicYear: "2025-2026",
          track: "full_time",
          residency: "resident",
          basis: "per_credit",
          tuition: 2260,
          fees: 990,
          verificationStatus: "verified",
        },
      ]);
    const p = await prefillFromSchool(other.id, "resident", "off");
    expect(p!.academicYear).toBe("2025-2026");
    expect(p!.values.tuitionAnnual).toBeUndefined();
    expect(p!.missing[0]).toMatch(/billed per credit in 2025-2026/);
    const { latestCosts } = await import("@/server/costs");
    const c = (await latestCosts([other.id])).get(other.id)!;
    expect(c).toMatchObject({ academic_year: "2025-2026", ft_res: null, per_credit: true });
  });
});

describe("part-time prefill", () => {
  const row = (
    lawSchoolId: string,
    track: "full_time" | "part_time",
    basis: "annual" | "per_credit",
    tuition: number,
    fees: number,
    academicYear = "2025-2026",
  ) => ({
    lawSchoolId,
    reportYear: Number(academicYear.slice(0, 4)),
    academicYear,
    track,
    residency: "resident" as const,
    basis,
    tuition,
    fees,
    verificationStatus: "verified" as const,
  });

  it("uses the published part-time tuition and fees, not the full-time figure", async () => {
    const s = await createSchool();
    await getDb()
      .insert(tuitionCosts)
      .values([
        row(s.id, "full_time", "annual", 60000, 900),
        row(s.id, "part_time", "annual", 41000, 600),
      ]);
    const pt = await prefillFromSchool(s.id, "resident", "off", "part_time");
    expect(pt!.track).toBe("part_time");
    expect(pt!.values).toMatchObject({ tuitionAnnual: 41000, feesAnnual: 600 });
    expect(pt!.prefillSource).toMatch(/part-time resident/);
    const ft = await prefillFromSchool(s.id, "resident", "off", "full_time");
    expect(ft!.values).toMatchObject({ tuitionAnnual: 60000, feesAnnual: 900 });
  });

  it("leaves tuition blank and says so when no part-time figure is published", async () => {
    const s = await createSchool();
    await getDb()
      .insert(tuitionCosts)
      .values([
        row(s.id, "full_time", "annual", 60000, 900),
        // An old part-time figure from a year the school has since stopped reporting.
        row(s.id, "part_time", "annual", 30000, 400, "2019-2020"),
      ]);
    const pt = await prefillFromSchool(s.id, "resident", "off", "part_time");
    expect(pt!.values.tuitionAnnual).toBeUndefined();
    expect(pt!.values.feesAnnual).toBeUndefined();
    expect(pt!.academicYear).toBe("2025-2026");
    expect(pt!.missing[0]).toMatch(
      /no part-time tuition for 2025-2026, and the full-time figure is not used/,
    );
    expect(pt!.prefillSource).toBeNull();
  });

  it("reports part-time per-credit billing instead of an annual figure", async () => {
    const s = await createSchool();
    await getDb()
      .insert(tuitionCosts)
      .values([
        row(s.id, "full_time", "annual", 60000, 900),
        row(s.id, "part_time", "per_credit", 1800, 400),
      ]);
    const pt = await prefillFromSchool(s.id, "resident", "off", "part_time");
    expect(pt!.values.tuitionAnnual).toBeUndefined();
    expect(pt!.missing[0]).toMatch(/part-time, resident\): billed per credit in 2025-2026/);
  });
});

describe("publishing jobs", () => {
  it("publish bar jurisdictions idempotently", async () => {
    const first = await runJob("bar_jurisdictions");
    expect(first.summary).toMatchObject({ published: true, inserted: 56 });
    const second = await runJob("bar_jurisdictions");
    expect(second.summary).toMatchObject({ inserted: 0, updated: 0, unchanged: 56 });
    const rows = await getDb().select().from(barJurisdictions);
    expect(rows).toHaveLength(56);
    expect(rows.find((r) => r.code === "CA")).toMatchObject({
      mpreMinimumScore: 86,
      verificationStatus: "verified",
      authorityUrl: "https://www.calbar.ca.gov/Admissions",
    });
  });

  it("publish interview questions idempotently", async () => {
    const first = await runJob("interview_questions");
    expect((first.summary as { inserted: number }).inserted).toBeGreaterThanOrEqual(38);
    const second = await runJob("interview_questions");
    expect(second.summary).toMatchObject({ inserted: 0, updated: 0, retired: [] });
    expect(second.counters.unchanged).toBe((first.summary as { inserted: number }).inserted);
  });
});

describe("interview answers", () => {
  let questionId: string;
  let answerId: string;

  beforeAll(async () => {
    const [q] = await getDb()
      .select({ id: interviewQuestions.id })
      .from(interviewQuestions)
      .where(eq(interviewQuestions.slug, "why-law-now"));
    questionId = q!.id;
  });

  it("saves one answer per question and application, and counts practice", async () => {
    session.current = A;
    const r1 = await saveInterviewAnswer({ questionId, answer: "Draft one", status: "drafting" });
    expect(r1.ok).toBe(true);
    answerId = (r1 as { data: { id: string } }).data.id;
    const r2 = await saveInterviewAnswer({ questionId, answer: "Draft two", status: "drafting" });
    expect((r2 as { data: { id: string } }).data.id).toBe(answerId);
    const perApp = await saveInterviewAnswer({
      questionId,
      applicationId: appA,
      answer: "Tailored",
    });
    expect(perApp.ok).toBe(true);
    expect((perApp as { data: { id: string } }).data.id).not.toBe(answerId);

    expect((await markInterviewPracticed(answerId)).ok).toBe(true);
    expect((await markInterviewPracticed(answerId)).ok).toBe(true);
    const [row] = await withUserScope(A.id, (tx) =>
      tx.select().from(userInterviewAnswers).where(eq(userInterviewAnswers.id, answerId)),
    );
    expect(row).toMatchObject({ practiceCount: 2, status: "practiced", answer: "Draft two" });
    expect(row!.lastPracticedAt).toBeInstanceOf(Date);

    const custom = await saveInterviewAnswer({ customQuestion: "Tell me about your thesis." });
    expect(custom.ok).toBe(true);
    const other = (await getDb().select().from(interviewQuestions))[1]!;
    expect((await markQuestionPracticed(other.id)).ok).toBe(true);
    expect(await listAnswers(A.id)).toHaveLength(4);

    const tooLong = await saveInterviewAnswer({ questionId, answer: "x".repeat(6001) });
    expect(tooLong).toMatchObject({ ok: false, code: "invalid" });
    const empty = await saveInterviewAnswer({ answer: "no question" });
    expect(empty).toMatchObject({ ok: false, code: "invalid" });
  });

  it("isolates answers between users (RLS)", async () => {
    expect(await listAnswers(B.id)).toEqual([]);
    session.current = B;
    expect(
      await saveInterviewAnswer({ answerId, answer: "overwritten", status: "confident" }),
    ).toMatchObject({ ok: false });
    expect(await markInterviewPracticed(answerId)).toMatchObject({ ok: false, code: "not_found" });
    expect(await deleteInterviewAnswer(answerId)).toMatchObject({ ok: false, code: "not_found" });
    expect(
      await saveInterviewAnswer({ questionId, applicationId: appA, answer: "attach" }),
    ).toMatchObject({ ok: false, code: "not_found" });
    await expect(
      withUserScope(B.id, (tx) =>
        tx.insert(userInterviewAnswers).values({ userId: B.id, questionId, applicationId: appA }),
      ),
    ).rejects.toThrow();
    const [row] = await withUserScope(A.id, (tx) =>
      tx.select().from(userInterviewAnswers).where(eq(userInterviewAnswers.id, answerId)),
    );
    expect(row!.answer).toBe("Draft two");
  });
});

describe("MPRE attempts", () => {
  it("validates and stores official MPRE attempts", async () => {
    session.current = A;
    expect((await addMpreAttempt({ mpreScore: "92", testDate: "2026-11-05" })).ok).toBe(true);
    expect(
      (await addMpreAttempt({ status: "scheduled", mpreScore: "", testDate: "2027-03-23" })).ok,
    ).toBe(true);
    for (const bad of [
      { mpreScore: "151", testDate: "2026-11-05" },
      { mpreScore: "49", testDate: "2026-11-05" },
      { mpreScore: "90.5", testDate: "2026-11-05" },
      { mpreScore: "", testDate: "2026-11-05" },
      { status: "scheduled" as const, mpreScore: "90", testDate: "2027-03-23" },
      { mpreScore: "90", testDate: "11/05/2026" },
    ])
      expect(await addMpreAttempt(bad)).toMatchObject({ ok: false, code: "invalid" });

    const rows = await withUserScope(A.id, (tx) =>
      tx.select().from(applicantTestScores).where(eq(applicantTestScores.test, "mpre")),
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.attemptKind === "official")).toBe(true);
    expect(rows.find((r) => r.mpreScore === 92)).toMatchObject({ attemptStatus: "completed" });

    // The database also refuses non-official or out-of-range MPRE rows.
    await expect(
      withUserScope(A.id, (tx) =>
        tx
          .insert(applicantTestScores)
          .values({ userId: A.id, test: "mpre", attemptKind: "practice", mpreScore: 90 }),
      ),
    ).rejects.toThrow();
    await expect(
      withUserScope(A.id, (tx) =>
        tx.insert(applicantTestScores).values({ userId: A.id, test: "mpre", mpreScore: 160 }),
      ),
    ).rejects.toThrow();

    session.current = B;
    expect(await deleteMpreAttempt(rows[0]!.id)).toMatchObject({ ok: false, code: "not_found" });
    session.current = A;
    expect((await deleteMpreAttempt(rows[0]!.id)).ok).toBe(true);
  });
});

describe("bar target jurisdictions", () => {
  const savedFor = async (userId: string) =>
    (
      await withUserScope(userId, (tx) =>
        tx.select({ j: applicantProfiles.barTargetJurisdictions }).from(applicantProfiles),
      )
    )[0]?.j;

  it("requires a session", async () => {
    expect(await saveBarTargets(["CA"])).toMatchObject({ ok: false, code: "unauthenticated" });
  });

  it("saves known codes to the student's own profile and clears them", async () => {
    session.current = A;
    expect(await saveBarTargets(["ca", "NY", "ZZ", "CA"])).toEqual({
      ok: true,
      data: { codes: ["CA", "NY"] },
    });
    expect(await savedFor(A.id)).toEqual(["CA", "NY"]);
    // B sees no row of A's and has nothing saved.
    expect(await savedFor(B.id)).toBeUndefined();

    expect((await saveBarTargets([])).ok).toBe(true);
    expect(await savedFor(A.id)).toEqual([]);
  });

  it("keeps the rest of an existing profile", async () => {
    session.current = B;
    await withUserScope(B.id, (tx) =>
      tx.insert(applicantProfiles).values({ userId: B.id, preferredStates: ["WA"] }),
    );
    expect((await saveBarTargets(["WA", "OR"])).ok).toBe(true);
    const [row] = await withUserScope(B.id, (tx) => tx.select().from(applicantProfiles));
    expect(row).toMatchObject({ preferredStates: ["WA"], barTargetJurisdictions: ["WA", "OR"] });
  });

  it("refuses more than 12 jurisdictions, in the action and in the database", async () => {
    session.current = A;
    const many = ["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID"];
    expect(await saveBarTargets(many)).toMatchObject({ ok: false, code: "invalid" });
    await expect(
      withUserScope(A.id, (tx) =>
        tx.update(applicantProfiles).set({ barTargetJurisdictions: many }),
      ),
    ).rejects.toThrow();
  });
});
