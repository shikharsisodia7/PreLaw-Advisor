import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  admissionsStatistics,
  applicantTestScores,
  lsatJournalEntries,
  lsatSectionResults,
  lsatStudyPlans,
  lsatStudySessions,
  savedSchools,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { summarizeKind } from "@/lib/lsat/stats";
import { compareScore } from "@/lib/lsat/schools";
import { createSchool, createUser } from "./helpers";

// The session is the only identity source for server actions and the export route.
const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string; emailVerified: boolean },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/session", async () => ({
  getSessionUser: async () => session.current,
  requireUser: async () => session.current,
}));

const {
  saveAttempt,
  deleteAttempt,
  saveSection,
  deleteSection,
  saveTarget,
  savePlan,
  saveSession,
  completeSession,
  setSessionStatus,
  rescheduleSession,
  deleteSession,
  saveJournalEntry,
  setJournalReviewed,
  setJournalReviewDate,
  deleteJournalEntry,
} = await import("@/server/actions/lsat");
const { addTestScore } = await import("@/server/actions/workspace");
const loaders = await import("@/server/lsat");
const { userContextForSchool } = await import("@/server/school");
const { askAdvisor } = await import("@/server/actions/advisor");
const { GET: exportCsv } = await import("@/app/api/lsat/export/route");

type U = Awaited<ReturnType<typeof createUser>>;
let A: U;
let B: U;
let C: U;
let school: Awaited<ReturnType<typeof createSchool>>;
type IdKey =
  | "arSec"
  | "diag"
  | "j1"
  | "j2"
  | "off2023"
  | "off2025"
  | "plan"
  | "prac1"
  | "prac2"
  | "s1"
  | "s2"
  | "s3"
  | "sched"
  | "sec1"
  | "sec2";
// Filled in by earlier tests in this file; later tests depend on them, in order.
const ids = {} as Record<IdKey, string>;

const as = (u: U | null) => {
  session.current = u;
};
const okId = (r: { ok: boolean; data?: unknown; error?: string }) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return (r.data as { id: string }).id;
};
const base = {
  attemptFormat: "current" as const,
};

beforeAll(async () => {
  delete process.env.AI_GATEWAY_API_KEY;
  delete process.env.VERCEL_OIDC_TOKEN;
  A = await createUser("lsat-a");
  B = await createUser("lsat-b");
  C = await createUser("lsat-c");
  school = await createSchool();
  await getDb().insert(admissionsStatistics).values({
    lawSchoolId: school.id,
    reportYear: 2025,
    cohort: "all",
    lsat25: 160,
    lsat50: 165,
    lsat75: 168,
    verificationStatus: "verified",
  });
  await withUserScope(A.id, (tx) =>
    tx.insert(savedSchools).values({ userId: A.id, lawSchoolId: school.id }),
  );
});
beforeEach(() => as(null));
afterAll(async () => {
  await getPool().end();
});

describe("attempts: history, kinds and ordering", () => {
  it("requires a session", async () => {
    const r = await saveAttempt({
      attemptKind: "practice",
      testFormat: "current",
      attemptStatus: "completed",
      testDate: "2026-01-01",
      lsatScore: 160,
    });
    expect(r).toMatchObject({ ok: false, code: "unauthenticated" });
  });

  it("records several historical attempts of every kind", async () => {
    as(A);
    ids.off2023 = okId(
      await saveAttempt({
        attemptKind: "official",
        testFormat: "pre_2024_with_ar",
        attemptStatus: "completed",
        testDate: "2023-06-10",
        lsatScore: 158,
        verificationSource: "LSAC score report",
        verifiedOn: "2023-07-01",
      }),
    );
    ids.off2025 = okId(
      await saveAttempt({
        attemptKind: "official",
        testFormat: base.attemptFormat,
        attemptStatus: "completed",
        testDate: "2025-10-04",
        lsatScore: 163,
      }),
    );
    ids.prac1 = okId(
      await saveAttempt({
        attemptKind: "practice",
        testFormat: "current",
        attemptStatus: "completed",
        testDate: "2025-09-01",
        lsatScore: 170,
        timed: true,
        testName: '=HYPERLINK("x")',
      }),
    );
    ids.prac2 = okId(
      await saveAttempt({
        attemptKind: "practice",
        testFormat: "pre_2024_with_ar",
        attemptStatus: "completed",
        testDate: "2026-01-01",
        lsatScore: 174,
        timed: false,
      }),
    );
    ids.diag = okId(
      await saveAttempt({
        attemptKind: "diagnostic",
        testFormat: "current",
        attemptStatus: "completed",
        testDate: "2025-06-01",
        lsatScore: 150,
      }),
    );
    ids.sched = okId(
      await saveAttempt({
        attemptKind: "official",
        testFormat: "current",
        attemptStatus: "scheduled",
        testDate: "2027-01-13",
      }),
    );
    const rows = await loaders.loadAttempts(A.id);
    expect(rows.map((r) => r.testDate)).toEqual([
      "2023-06-10",
      "2025-06-01",
      "2025-09-01",
      "2025-10-04",
      "2026-01-01",
      "2027-01-13",
    ]);
    const sched = rows.find((r) => r.id === ids.sched)!;
    expect(sched.isPlanned).toBe(true);
    expect(sched.lsatScore).toBeNull();
    // Verification fields are kept only on official attempts.
    expect(rows.find((r) => r.id === ids.off2023)!.verificationSource).toBe("LSAC score report");
  });

  it("keeps official and practice statistics separate", async () => {
    const stats = (await loaders.loadAttempts(A.id)).map(loaders.toStat);
    const off = summarizeKind(stats, "official");
    const prac = summarizeKind(stats, "practice");
    expect(off).toMatchObject({ count: 2, highest: 163, lowest: 158 });
    expect(off.latest).toMatchObject({ score: 163, date: "2025-10-04" });
    expect(prac).toMatchObject({ count: 2, highest: 174 });
    expect(summarizeKind(stats, "diagnostic").count).toBe(1);
  });

  it("validates attempt rules on the server", async () => {
    as(A);
    const bad = [
      // Official current-format attempt dated before August 2024
      {
        attemptKind: "official" as const,
        testFormat: "current" as const,
        attemptStatus: "completed" as const,
        testDate: "2024-02-10",
        lsatScore: 160,
      },
      // Official earlier-format attempt dated after the change
      {
        attemptKind: "official" as const,
        testFormat: "pre_2024_with_ar" as const,
        attemptStatus: "completed" as const,
        testDate: "2024-08-10",
        lsatScore: 160,
      },
      // A score on a scheduled attempt
      {
        attemptKind: "practice" as const,
        testFormat: "current" as const,
        attemptStatus: "scheduled" as const,
        testDate: "2027-02-01",
        lsatScore: 160,
      },
      // A completed attempt in the future
      {
        attemptKind: "practice" as const,
        testFormat: "current" as const,
        attemptStatus: "completed" as const,
        testDate: "2099-01-01",
        lsatScore: 160,
      },
      // Out of range score and impossible date
      {
        attemptKind: "practice" as const,
        testFormat: "current" as const,
        attemptStatus: "completed" as const,
        testDate: "2026-01-01",
        lsatScore: 181,
      },
      {
        attemptKind: "practice" as const,
        testFormat: "current" as const,
        attemptStatus: "completed" as const,
        testDate: "2026-02-30",
        lsatScore: 160,
      },
    ];
    for (const b of bad) expect(await saveAttempt(b)).toMatchObject({ ok: false, code: "invalid" });
    expect(
      await saveAttempt({
        attemptKind: "practice",
        testFormat: "current",
        attemptStatus: "completed",
        testDate: "2026-01-01",
        lsatScore: 160,
        notes: "x".repeat(4001),
      }),
    ).toMatchObject({ ok: false });
  });

  it("edits an attempt", async () => {
    as(A);
    const r = await saveAttempt({
      id: ids.prac1,
      attemptKind: "practice",
      testFormat: "current",
      attemptStatus: "completed",
      testDate: "2025-09-02",
      lsatScore: 171,
      timed: true,
      testName: '=HYPERLINK("x")',
    });
    expect(r.ok).toBe(true);
    const row = (await loaders.loadAttempt(A.id, ids.prac1))!.attempt;
    expect(row).toMatchObject({ lsatScore: 171, testDate: "2025-09-02" });
  });
});

describe("section results", () => {
  const sec = (testScoreId: string, p: Record<string, unknown> = {}) => ({
    testScoreId,
    position: 1,
    sectionType: "logical_reasoning" as const,
    questionCount: 25,
    correctCount: 20,
    unansweredCount: 1,
    timeSpentMinutes: 34,
    timeSpentSeconds: 30,
    timeLimitMinutes: 35,
    completed: true,
    ...p,
  });

  it("adds, edits and removes sections, storing only what was entered", async () => {
    as(A);
    ids.sec1 = okId(await saveSection(sec(ids.off2025)));
    ids.sec2 = okId(
      await saveSection(
        sec(ids.off2025, {
          position: 2,
          sectionType: "reading_comprehension",
          questionCount: 27,
          correctCount: null,
          unansweredCount: null,
          timeSpentMinutes: "",
          timeSpentSeconds: "",
        }),
      ),
    );
    const { sections } = (await loaders.loadAttempt(A.id, ids.off2025))!;
    expect(sections.map((s) => [s.position, s.sectionType])).toEqual([
      [1, "logical_reasoning"],
      [2, "reading_comprehension"],
    ]);
    expect(sections[0]).toMatchObject({ timeSpentSeconds: 2070, timeLimitSeconds: 2100 });
    expect(sections[1]).toMatchObject({ correctCount: null, timeSpentSeconds: null });
    expect(
      await saveSection({
        ...sec(ids.off2025, {
          position: 2,
          sectionType: "reading_comprehension",
          questionCount: 27,
          correctCount: 22,
        }),
        id: ids.sec2,
      }),
    ).toMatchObject({ ok: true });
    expect((await loaders.loadAttempt(A.id, ids.off2025))!.sections[1]!.correctCount).toBe(22);
    expect((await deleteSection(ids.sec2)).ok).toBe(true);
    expect((await loaders.loadAttempt(A.id, ids.off2025))!.sections).toHaveLength(1);
  });

  it("validates counts, positions and the number of sections", async () => {
    as(A);
    const fails = [
      sec(ids.off2025, { position: 1 }), // duplicate position
      sec(ids.off2025, { position: 3, correctCount: 26 }), // correct > questions
      sec(ids.off2025, { position: 3, correctCount: 20, unansweredCount: 6 }), // sum > questions
      sec(ids.off2025, { position: 3, questionCount: 41 }), // over 40
      sec(ids.off2025, { position: 5 }), // current format has 4 positions
      sec(ids.off2025, { position: 3, timeSpentSeconds: 60 }),
    ];
    for (const f of fails) expect(await saveSection(f)).toMatchObject({ ok: false });
    expect(
      (await saveSection(sec(ids.off2025, { position: 3, sectionType: "unscored_variable" }))).ok,
    ).toBe(true);
    expect(
      await saveSection(sec(ids.off2025, { position: 4, sectionType: "unscored_variable" })),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/unscored/) });
  });

  it("allows Analytical Reasoning only on the earlier format", async () => {
    as(A);
    expect(
      await saveSection(sec(ids.off2025, { position: 4, sectionType: "analytical_reasoning" })),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/no Analytical Reasoning/) });
    ids.arSec = okId(
      await saveSection(
        sec(ids.off2023, {
          position: 3,
          sectionType: "analytical_reasoning",
          questionCount: 23,
          correctCount: 19,
        }),
      ),
    );
    // Five positions are fine in the earlier format.
    expect((await saveSection(sec(ids.off2023, { position: 5 }))).ok).toBe(true);
    // The attempt's format cannot change to one that strands the AR section.
    expect(
      await saveAttempt({
        id: ids.prac2,
        attemptKind: "practice",
        testFormat: "pre_2024_with_ar",
        attemptStatus: "completed",
        testDate: "2026-01-01",
        lsatScore: 174,
        timed: false,
      }),
    ).toMatchObject({ ok: true });
    okId(await saveSection(sec(ids.prac2, { position: 2, sectionType: "analytical_reasoning" })));
    expect(
      await saveAttempt({
        id: ids.prac2,
        attemptKind: "practice",
        testFormat: "current",
        attemptStatus: "completed",
        testDate: "2026-01-01",
        lsatScore: 174,
      }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/Analytical Reasoning/) });
  });

  it("deleting an attempt removes its sections", async () => {
    as(A);
    const tmp = okId(
      await saveAttempt({
        attemptKind: "simulated",
        testFormat: "current",
        attemptStatus: "completed",
        testDate: "2025-12-01",
        lsatScore: 165,
      }),
    );
    okId(await saveSection(sec(tmp)));
    expect((await deleteAttempt(tmp)).ok).toBe(true);
    expect(await loaders.loadAttempt(A.id, tmp)).toBeNull();
    const orphan = await getDb()
      .select()
      .from(lsatSectionResults)
      .where(eq(lsatSectionResults.testScoreId, tmp));
    expect(orphan).toHaveLength(0);
    expect(await deleteAttempt(tmp)).toMatchObject({ ok: false, code: "not_found" });
  });
});

describe("target, study plans and sessions", () => {
  it("saves a target with validated values", async () => {
    as(A);
    expect(
      (
        await saveTarget({
          targetScore: 170,
          targetTestDate: "2027-01-13",
          baselineScore: 150,
          weeklyHours: "12.5",
          preferredDays: ["sat", "mon"],
          priorities: ["timing", "rc_accuracy"],
        })
      ).ok,
    ).toBe(true);
    const t = await loaders.loadTarget(A.id);
    expect(t).toMatchObject({ targetScore: 170, weeklyHours: 12.5, preferredDays: ["mon", "sat"] });
    expect(await saveTarget({ targetScore: 190 })).toMatchObject({ ok: false });
    expect(await saveTarget({ priorities: ["guaranteed_score"] })).toMatchObject({ ok: false });
  });

  it("plans, completes, misses and reschedules sessions", async () => {
    as(A);
    ids.plan = okId(
      await savePlan({ name: "Winter plan", startsOn: "2026-11-01", weeklyMinutesGoal: 300 }),
    );
    expect(
      await savePlan({ name: "Bad", startsOn: "2026-11-02", endsOn: "2026-11-01" }),
    ).toMatchObject({ ok: false });
    ids.s1 = okId(
      await saveSession({
        scheduledOn: "2026-11-30",
        activity: "practice_test",
        plannedMinutes: 180,
        planId: ids.plan,
        testScoreId: ids.prac2,
      }),
    );
    ids.s2 = okId(
      await saveSession({
        scheduledOn: "2026-12-01",
        activity: "drill",
        sectionType: "logical_reasoning",
        plannedMinutes: 45,
      }),
    );
    expect((await completeSession({ id: ids.s1, actualMinutes: "170" })).ok).toBe(true);
    expect((await setSessionStatus({ id: ids.s2, status: "missed" })).ok).toBe(true);
    const moved = await rescheduleSession({ id: ids.s2, newDate: "2026-12-08" });
    ids.s3 = okId(moved);
    const rows = await loaders.loadAllSessions(A.id);
    const s1 = rows.find((r) => r.id === ids.s1)!;
    const s2 = rows.find((r) => r.id === ids.s2)!;
    const s3 = rows.find((r) => r.id === ids.s3)!;
    expect(s1).toMatchObject({ status: "completed", actualMinutes: 170 });
    expect(s1.completedAt).not.toBeNull();
    expect(s2.status).toBe("rescheduled");
    expect(s3).toMatchObject({
      status: "planned",
      scheduledOn: "2026-12-08",
      rescheduledFromId: ids.s2,
      activity: "drill",
      sectionType: "logical_reasoning",
      plannedMinutes: 45,
    });
    expect(await rescheduleSession({ id: ids.s1, newDate: "2026-12-09" })).toMatchObject({
      ok: false,
    });
    expect(await rescheduleSession({ id: ids.s2, newDate: "2026-12-09" })).toMatchObject({
      ok: false,
    });
    expect(await setSessionStatus({ id: ids.s2, status: "planned" })).toMatchObject({ ok: false });
    expect(await completeSession({ id: ids.s3, actualMinutes: 2000 })).toMatchObject({ ok: false });
    const tmp = okId(await saveSession({ scheduledOn: "2026-12-10", activity: "review" }));
    expect((await deleteSession(tmp)).ok).toBe(true);
  });
});

describe("wrong-answer journal", () => {
  it("creates, filters, searches, reviews and deletes entries", async () => {
    as(A);
    ids.j1 = okId(
      await saveJournalEntry({
        entryDate: "2026-11-20",
        testScoreId: ids.prac1,
        sectionType: "logical_reasoning",
        questionNumber: 14,
        questionCategory: "lr_reasoning_error",
        mistakeType: "rushed",
        whyChosen: "Went too fast; scored 50% on this kind",
        lesson: "Slow down",
      }),
    );
    ids.j2 = okId(
      await saveJournalEntry({
        entryDate: "2026-11-21",
        sectionType: "reading_comprehension",
        questionCategory: "rc_inference",
        mistakeType: "rushed",
        testName: "Old practice test",
      }),
    );
    expect(
      await saveJournalEntry({
        entryDate: "2026-11-21",
        sectionType: "reading_comprehension",
        questionCategory: "lr_main_point",
      }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/belongs to this section/) });
    expect(
      await saveJournalEntry({
        entryDate: "2026-11-21",
        sectionType: "logical_reasoning",
        whyChosen: "(A) one (B) two (C) three (D) four (E) five",
      }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/own words/) });
    expect(
      await saveJournalEntry({
        entryDate: "2026-11-21",
        sectionType: "logical_reasoning",
        mistakeType: "nope",
      }),
    ).toMatchObject({ ok: false });

    const bySection = await loaders.loadJournal(A.id, { section: "reading_comprehension" });
    expect(bySection.entries.map((e) => e.id)).toEqual([ids.j2]);
    expect(bySection.all).toHaveLength(2);
    // "%" is matched literally, not as a wildcard.
    expect((await loaders.loadJournal(A.id, { q: "50%" })).entries.map((e) => e.id)).toEqual([
      ids.j1,
    ]);
    expect((await loaders.loadJournal(A.id, { q: "5_%" })).entries).toHaveLength(0);
    expect(
      (await loaders.loadJournal(A.id, { q: "old practice" })).entries.map((e) => e.id),
    ).toEqual([ids.j2]);

    expect((await setJournalReviewed({ id: ids.j1, reviewed: true })).ok).toBe(true);
    expect((await setJournalReviewDate({ id: ids.j2, reviewOn: "2026-12-01" })).ok).toBe(true);
    expect((await loaders.loadJournal(A.id, { reviewed: "yes" })).entries.map((e) => e.id)).toEqual(
      [ids.j1],
    );
    expect(
      (await loaders.loadJournal(A.id, { due: true }, "2026-12-05")).entries.map((e) => e.id),
    ).toEqual([ids.j2]);
    const tmp = okId(
      await saveJournalEntry({ entryDate: "2026-11-22", sectionType: "logical_reasoning" }),
    );
    expect((await deleteJournalEntry(tmp)).ok).toBe(true);
  });
});

describe("ownership: another student can never reach A's rows", () => {
  it("B cannot read A's attempts, sections, journal, plans or sessions", async () => {
    expect(await loaders.loadAttempt(B.id, ids.off2025)).toBeNull();
    expect(await loaders.loadAttempts(B.id)).toEqual([]);
    const { attempts, sections } = await loaders.loadAttemptsAndSections(B.id);
    expect(attempts).toEqual([]);
    expect(sections).toEqual([]);
    expect((await loaders.loadJournal(B.id)).all).toEqual([]);
    expect(await loaders.loadAllSessions(B.id)).toEqual([]);
    expect((await loaders.loadStudy(B.id)).plans).toEqual([]);
    expect(await loaders.loadTarget(B.id)).toBeNull();
    expect(await loaders.loadSavedSchoolPercentiles(B.id)).toEqual([]);
  });

  it("B cannot edit or delete A's attempts or sections", async () => {
    as(B);
    expect(
      await saveAttempt({
        id: ids.off2025,
        attemptKind: "official",
        testFormat: "current",
        attemptStatus: "completed",
        testDate: "2025-10-04",
        lsatScore: 120,
      }),
    ).toMatchObject({ ok: false, code: "not_found" });
    expect(await deleteAttempt(ids.off2025)).toMatchObject({ ok: false, code: "not_found" });
    expect(await deleteSection(ids.sec1)).toMatchObject({ ok: false, code: "not_found" });
    expect(
      await saveSection({
        id: ids.sec1,
        testScoreId: ids.off2025,
        position: 1,
        sectionType: "logical_reasoning",
      }),
    ).toMatchObject({ ok: false, code: "not_found" });
    const a = (await loaders.loadAttempt(A.id, ids.off2025))!;
    expect(a.attempt.lsatScore).toBe(163);
    expect(a.sections.map((s) => s.id)).toContain(ids.sec1);
  });

  it("B cannot attach a section to A's attempt, even bypassing the action", async () => {
    as(B);
    expect(
      await saveSection({
        testScoreId: ids.off2025,
        position: 4,
        sectionType: "logical_reasoning",
      }),
    ).toMatchObject({ ok: false, code: "not_found" });
    await expect(
      withUserScope(B.id, (tx) =>
        tx.insert(lsatSectionResults).values({
          userId: B.id,
          testScoreId: ids.off2025,
          position: 4,
          sectionType: "logical_reasoning",
        }),
      ),
    ).rejects.toThrow();
    // Claiming to be A in user_id is refused by the RLS WITH CHECK.
    await expect(
      withUserScope(B.id, (tx) =>
        tx.insert(lsatSectionResults).values({
          userId: A.id,
          testScoreId: ids.off2025,
          position: 4,
          sectionType: "logical_reasoning",
        }),
      ),
    ).rejects.toThrow();
  });

  it("B cannot change, link or delete A's journal entries, plans or sessions", async () => {
    as(B);
    expect(
      await saveJournalEntry({
        entryDate: "2026-11-25",
        sectionType: "logical_reasoning",
        testScoreId: ids.off2025,
      }),
    ).toMatchObject({ ok: false, code: "not_found" });
    expect(
      await saveJournalEntry({
        id: ids.j1,
        entryDate: "2026-11-25",
        sectionType: "logical_reasoning",
      }),
    ).toMatchObject({ ok: false, code: "not_found" });
    expect(await setJournalReviewed({ id: ids.j2, reviewed: true })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await setJournalReviewDate({ id: ids.j2, reviewOn: null })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await deleteJournalEntry(ids.j1)).toMatchObject({ ok: false, code: "not_found" });
    expect(
      await saveSession({ scheduledOn: "2026-12-02", activity: "drill", planId: ids.plan }),
    ).toMatchObject({ ok: false, code: "not_found" });
    expect(
      await saveSession({ scheduledOn: "2026-12-02", activity: "drill", testScoreId: ids.off2025 }),
    ).toMatchObject({ ok: false, code: "not_found" });
    expect(await completeSession({ id: ids.s3, actualMinutes: 10 })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await setSessionStatus({ id: ids.s3, status: "missed" })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await rescheduleSession({ id: ids.s3, newDate: "2026-12-20" })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await deleteSession(ids.s3)).toMatchObject({ ok: false, code: "not_found" });
    await expect(
      withUserScope(B.id, (tx) =>
        tx.insert(lsatStudySessions).values({
          userId: B.id,
          scheduledOn: "2026-12-02",
          activity: "drill",
          rescheduledFromId: ids.s3,
        }),
      ),
    ).rejects.toThrow();
    await expect(
      withUserScope(B.id, (tx) =>
        tx.insert(lsatJournalEntries).values({
          userId: B.id,
          entryDate: "2026-12-02",
          sectionType: "logical_reasoning",
          testScoreId: ids.off2025,
        }),
      ),
    ).rejects.toThrow();
    // A's rows are intact.
    const [j1] = await getDb()
      .select()
      .from(lsatJournalEntries)
      .where(eq(lsatJournalEntries.id, ids.j1));
    expect(j1).toBeDefined();
    const [s3] = await getDb()
      .select()
      .from(lsatStudySessions)
      .where(eq(lsatStudySessions.id, ids.s3));
    expect(s3!.status).toBe("planned");
    const [plan] = await getDb()
      .select()
      .from(lsatStudyPlans)
      .where(eq(lsatStudyPlans.id, ids.plan));
    expect(plan).toBeDefined();
  });
});

describe("CSV export", () => {
  it("requires a session", async () => {
    as(null);
    const res = await exportCsv();
    expect(res.status).toBe(401);
  });

  it("returns only the signed-in student's rows, as an escaped attachment", async () => {
    as(B);
    okId(
      await saveAttempt({
        attemptKind: "practice",
        testFormat: "current",
        attemptStatus: "completed",
        testDate: "2026-11-01",
        lsatScore: 155,
        testName: "B's own test",
      }),
    );
    as(A);
    const res = await exportCsv();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/csv/);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="lsat-history-/);
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
    const text = await res.text();
    expect(text).toContain(ids.off2025);
    // One row per section: A's first section of the 2025 official attempt is there.
    expect(
      text
        .split("\r\n")
        .some((l) => l.startsWith(`${ids.off2025},`) && l.includes(",1,logical_reasoning,25,20,")),
    ).toBe(true);
    expect(text).not.toContain("B's own test");
    // Formula-leading text is neutralized.
    expect(text).toContain(`"'=HYPERLINK(""x"")"`);
    as(B);
    const bText = await (await exportCsv()).text();
    expect(bText).toContain("B's own test");
    expect(bText).not.toContain(ids.off2025);
    expect(bText.trimEnd().split("\r\n")).toHaveLength(2);
  });
});

describe("school comparisons and the advisor use official scores only", () => {
  it("compares the latest and highest official score with saved schools' percentiles", async () => {
    const rows = await loaders.loadSavedSchoolPercentiles(A.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      slug: school.slug,
      statsYear: 2025,
      p25: 160,
      p50: 165,
      p75: 168,
    });
    const stats = (await loaders.loadAttempts(A.id)).map(loaders.toStat);
    const off = summarizeKind(stats, "official");
    const h = compareScore(off.highest, rows[0]!);
    expect(h).toMatchObject({ score: 163, vs25: 3, vs50: -2, vs75: -5, band: "between_25_50" });
    expect(compareScore(off.latest!.score, rows[0]!)).toMatchObject({ score: 163 });
  });

  it("school.ts highest LSAT ignores practice, diagnostic and scheduled attempts", async () => {
    const ctx = await userContextForSchool(A.id, school.id);
    expect(ctx.lsat).toBe(163); // not the 174 practice score
    as(C);
    okId(
      await saveAttempt({
        attemptKind: "practice",
        testFormat: "current",
        attemptStatus: "completed",
        testDate: "2026-10-01",
        lsatScore: 178,
      }),
    );
    okId(
      await saveAttempt({
        attemptKind: "official",
        testFormat: "current",
        attemptStatus: "cancelled",
        testDate: "2026-10-10",
      }),
    );
    expect((await userContextForSchool(C.id, school.id)).lsat).toBeNull();
  });

  it("the advisor's 'your data' record reports only the highest official LSAT", async () => {
    as(A);
    const r = await askAdvisor({
      question: "How do I compare?",
      schools: [school.slug],
      includeScores: true,
    });
    expect(r.ok).toBe(true);
    const mine = (r as { data: { records: { kind: string; text: string }[] } }).data.records.find(
      (x) => x.kind === "your_data",
    )!;
    expect(mine.text).toContain("highest official LSAT 163");
    expect(mine.text).not.toContain("174");
    as(C);
    const rc = await askAdvisor({
      question: "How do I compare?",
      schools: [],
      includeScores: true,
    });
    const cMine = (rc as { data: { records: { kind: string; text: string }[] } }).data.records.find(
      (x) => x.kind === "your_data",
    )!;
    expect(cMine.text).toContain("no official LSAT recorded");
    expect(cMine.text).not.toContain("178");
  });

  it("profile scores are stored as official attempts with a date-derived format", async () => {
    as(C);
    expect((await addTestScore({ test: "lsat", lsatScore: 161, testDate: "2023-11-04" })).ok).toBe(
      true,
    );
    expect((await addTestScore({ test: "lsat", testDate: "2027-02-12", isPlanned: true })).ok).toBe(
      true,
    );
    const rows = await withUserScope(C.id, (tx) =>
      tx
        .select()
        .from(applicantTestScores)
        .where(sql`${applicantTestScores.testDate} in ('2023-11-04','2027-02-12')`),
    );
    const done = rows.find((r) => r.testDate === "2023-11-04")!;
    const planned = rows.find((r) => r.testDate === "2027-02-12")!;
    expect(done).toMatchObject({
      attemptKind: "official",
      attemptStatus: "completed",
      testFormat: "pre_2024_with_ar",
    });
    expect(planned).toMatchObject({
      attemptKind: "official",
      attemptStatus: "scheduled",
      isPlanned: true,
      lsatScore: null,
    });
    expect((await userContextForSchool(C.id, school.id)).lsat).toBe(161);
  });
});
