import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  isIsoDate,
  monthEnd,
  monthGridMonday,
  shortDate,
  weekDates,
  weekStart,
  weekdayOf,
} from "@/lib/lsat/dates";
import {
  compareAttempts,
  fmt,
  inRange,
  mean,
  median,
  practiceProgression,
  practiceVsOfficial,
  recurringCategories,
  sampleStdDev,
  scoreSeries,
  sectionAccuracy,
  signed,
  sortAttempts,
  type StatAttempt,
  type StatSection,
  type StatSession,
  summarizeAllKinds,
  summarizeKind,
  targetGap,
  timedComparison,
  weeklyMinutes,
} from "@/lib/lsat/stats";
import { goalStreak, sessionConsistency } from "@/lib/lsat/study";
import {
  allowedSectionTypes,
  attemptRuleError,
  formatChangeError,
  looksLikePastedQuestion,
  officialFormatConflict,
  sectionRuleError,
} from "@/lib/lsat/validation";
import {
  highestOfficialLsat,
  isAdmissionsTest,
  isOfficialCompletedLsat,
  latestOfficialLsat,
  nextScheduledOfficialLsat,
  testLabel,
} from "@/lib/lsat/official";
import { buildLsatCsv, CSV_HEADER, csvCell } from "@/lib/lsat/csv";
import { compareScore } from "@/lib/lsat/schools";
import { categoryAllowed, MISTAKE_TYPES, QUESTION_CATEGORIES } from "@/lib/lsat/taxonomy";

let seq = 0;
const at = (p: Partial<StatAttempt>): StatAttempt => ({
  id: p.id ?? `a${++seq}`,
  testDate: p.testDate === undefined ? "2026-01-01" : p.testDate,
  kind: p.kind ?? "practice",
  status: p.status ?? "completed",
  format: p.format ?? "current",
  score: p.score === undefined ? 160 : p.score,
  timed: p.timed === undefined ? true : p.timed,
  createdAt: p.createdAt,
  testName: p.testName,
  isPlanned: p.isPlanned,
});

describe("lsat dates", () => {
  it("validates real calendar dates only", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-1-01")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });
  it("adds days across month, year and leap boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-01-01", "2026-03-02")).toBe(60);
  });
  it("uses Monday-start weeks", () => {
    expect(weekdayOf("2026-12-05")).toBe("sat");
    expect(weekStart("2026-12-05")).toBe("2026-11-30");
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday belongs to the prior Monday
    expect(weekDates("2026-12-02")).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
  });
  it("builds month grids and moves by months", () => {
    const g = monthGridMonday("2026-02-10");
    expect(g[0]![0]).toEqual({ date: "2026-01-26", inMonth: false });
    expect(g.flat().filter((c) => c.inMonth)).toHaveLength(28);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-01");
    expect(monthEnd("2024-02-03")).toBe("2024-02-29");
    expect(shortDate("2026-03-03")).toBe("Mar 3, 2026");
    expect(shortDate(null)).toBe("No date");
  });
});

describe("lsat stats: basics", () => {
  it("computes mean, median (odd/even) and sample standard deviation", () => {
    expect(mean([])).toBeNull();
    expect(mean([150, 160, 170])).toBe(160);
    expect(median([170, 150, 160])).toBe(160);
    expect(median([150, 160, 170, 175])).toBe(165);
    expect(median([])).toBeNull();
    expect(sampleStdDev([160])).toBeNull();
    // 2, 4, 4, 4, 5, 5, 7, 9 → sample sd = sqrt(32/7)
    expect(sampleStdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(Math.sqrt(32 / 7), 10);
  });
  it("orders by test date, undated last, then entry time", () => {
    const a = at({ id: "x", testDate: "2026-02-01" });
    const b = at({ id: "y", testDate: "2025-12-01" });
    const c = at({ id: "z", testDate: null });
    const d1 = at({ id: "d1", testDate: "2026-02-01", createdAt: "2026-02-02T10:00:00Z" });
    const d0 = at({ id: "d0", testDate: "2026-02-01", createdAt: "2026-02-01T10:00:00Z" });
    expect(sortAttempts([a, c, b]).map((r) => r.id)).toEqual(["y", "x", "z"]);
    expect([d1, d0].sort(compareAttempts).map((r) => r.id)).toEqual(["d0", "d1"]);
  });
  it("treats an undated item as outside any date range", () => {
    expect(inRange(null, {})).toBe(true);
    expect(inRange(null, { from: "2026-01-01" })).toBe(false);
    expect(inRange("2026-01-01", { from: "2026-01-01", to: "2026-01-01" })).toBe(true);
    expect(inRange("2026-01-02", { to: "2026-01-01" })).toBe(false);
  });
  it("formats signed differences with a real minus sign", () => {
    expect(signed(3)).toBe("+3");
    expect(signed(-2)).toBe("−2");
    expect(signed(0)).toBe("0");
    expect(signed(null)).toBe("—");
    expect(signed(1.25, 1)).toBe("+1.3");
    expect(fmt(160)).toBe("160");
    expect(fmt(160.333)).toBe("160.3");
    expect(targetGap(170, 162)).toBe(8);
    expect(targetGap(170, null)).toBeNull();
  });
});

describe("lsat stats: per-kind summaries never pool kinds", () => {
  const attempts = [
    at({ kind: "official", score: 158, testDate: "2025-10-04" }),
    at({ kind: "official", score: 163, testDate: "2026-01-10" }),
    at({ kind: "practice", score: 170, testDate: "2025-09-01" }),
    at({ kind: "practice", score: 166, testDate: "2025-12-01" }),
    at({ kind: "practice", score: 172, testDate: "2026-01-01" }),
    at({ kind: "diagnostic", score: 150, testDate: "2025-06-01" }),
    at({ kind: "practice", score: null, status: "incomplete", testDate: "2026-01-05" }),
    at({ kind: "official", score: null, status: "scheduled", testDate: "2027-01-13" }),
    at({ kind: "official", score: null, status: "cancelled", testDate: "2025-11-11" }),
  ];
  it("official summary uses only completed official scores", () => {
    const s = summarizeKind(attempts, "official");
    expect(s.count).toBe(2);
    expect(s.highest).toBe(163);
    expect(s.lowest).toBe(158);
    expect(s.latest).toMatchObject({ score: 163, date: "2026-01-10" });
    expect(s.first).toMatchObject({ score: 158 });
    expect(s.improvement).toBe(5);
    expect(s.mean).toBe(160.5);
    expect(s.median).toBe(160.5);
    expect(s.volatility).toBeNull();
    expect(s.volatilityNote).toMatch(/at least 3/);
    expect(s.volatilityNote).toMatch(/there are 2/);
  });
  it("practice summary is separate and shows volatility at three attempts", () => {
    const s = summarizeKind(attempts, "practice");
    expect(s.count).toBe(3);
    expect(s.highest).toBe(172);
    expect(s.latest!.score).toBe(172);
    expect(s.improvement).toBe(2); // 170 → 172 (first → latest), not max − min
    expect(s.volatility).toBeCloseTo(sampleStdDev([170, 166, 172])!, 10);
    expect(s.volatilityNote).toBeNull();
  });
  it("a kind with one attempt has no improvement", () => {
    const s = summarizeKind(attempts, "diagnostic");
    expect(s.count).toBe(1);
    expect(s.improvement).toBeNull();
    expect(s.volatilityNote).toMatch(/there is 1/);
  });
  it("an empty kind returns nulls, not zeros", () => {
    const s = summarizeKind(attempts, "simulated");
    expect(s).toMatchObject({ count: 0, highest: null, mean: null, latest: null });
  });
  it("respects a date range and counts undated attempts only without one", () => {
    const withUndated = [...attempts, at({ kind: "practice", score: 150, testDate: null })];
    const all = summarizeKind(withUndated, "practice");
    expect(all.count).toBe(4);
    expect(all.undated).toBe(1);
    expect(all.lowest).toBe(150);
    expect(all.latest!.score).toBe(172); // undated never becomes "latest"
    const ranged = summarizeKind(withUndated, "practice", { from: "2025-11-01" });
    expect(ranged.count).toBe(2);
    expect(ranged.undated).toBe(0);
    expect(ranged.improvement).toBe(6);
    expect(ranged.volatilityNote).toMatch(/selected dates/);
  });
  it("summarizes every kind in a fixed order", () => {
    expect(summarizeAllKinds(attempts).map((s) => s.kind)).toEqual([
      "official",
      "practice",
      "diagnostic",
      "simulated",
    ]);
  });
  it("planned legacy rows never count", () => {
    const s = summarizeKind([at({ kind: "official", score: 175, isPlanned: true })], "official");
    expect(s.count).toBe(0);
  });
});

describe("lsat stats: practice vs official (descriptive)", () => {
  it("averages practice scores in the 60 days before each official test", () => {
    const rows = [
      at({ kind: "practice", score: 160, testDate: "2025-08-01" }), // 61 days before → out
      at({ kind: "practice", score: 164, testDate: "2025-08-02" }), // exactly 60 days → in
      at({ kind: "practice", score: 168, testDate: "2025-09-30" }),
      at({ kind: "practice", score: 175, testDate: "2025-10-01" }), // same day → out
      at({ kind: "simulated", score: 180, testDate: "2025-09-15" }), // other kind → out
      at({ kind: "official", score: 165, testDate: "2025-10-01", id: "o1" }),
      at({ kind: "official", score: 170, testDate: "2026-06-01", id: "o2" }),
    ];
    const r = practiceVsOfficial(rows);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ officialId: "o1", practiceCount: 2, practiceMean: 166 });
    expect(r[0]!.difference).toBe(-1);
    expect(r[1]).toMatchObject({ officialId: "o2", practiceCount: 0, practiceMean: null });
    expect(r[1]!.difference).toBeNull();
  });
});

describe("lsat stats: series, progression, timing", () => {
  const rows = [
    at({ kind: "practice", score: 155, testDate: "2026-01-01", timed: false }),
    at({ kind: "practice", score: 160, testDate: "2026-02-01", timed: true }),
    at({ kind: "practice", score: 158, testDate: "2026-03-01", timed: true }),
    at({ kind: "simulated", score: 162, testDate: "2026-03-05", timed: null }),
    at({ kind: "official", score: 161, testDate: "2026-03-10", timed: true }),
  ];
  it("builds one ordered series per kind", () => {
    const s = scoreSeries(rows);
    expect(s.practice.map((p) => p.score)).toEqual([155, 160, 158]);
    expect(s.official).toHaveLength(1);
    expect(s.diagnostic).toEqual([]);
  });
  it("numbers practice attempts with change from the previous one", () => {
    const p = practiceProgression(rows);
    expect(p.map((x) => [x.n, x.change])).toEqual([
      [1, null],
      [2, 5],
      [3, -2],
    ]);
  });
  it("compares timed and untimed non-official attempts", () => {
    const t = timedComparison(rows);
    expect(t.find((g) => g.key === "timed")).toMatchObject({ count: 2, mean: 159 });
    expect(t.find((g) => g.key === "untimed")).toMatchObject({ count: 1, mean: 155 });
    expect(t.find((g) => g.key === "unrecorded")).toMatchObject({ count: 1, mean: 162 });
  });
});

describe("lsat stats: section accuracy uses entered sections only", () => {
  const a1 = at({ id: "s1", testDate: "2026-01-01", format: "current" });
  const a2 = at({ id: "s2", testDate: "2026-02-01", format: "current" });
  const old = at({
    id: "s3",
    testDate: "2023-05-01",
    format: "pre_2024_with_ar",
    kind: "practice",
  });
  const sched = at({ id: "s4", testDate: "2026-03-01", status: "scheduled", score: null });
  const secs: StatSection[] = [
    { testScoreId: "s1", sectionType: "logical_reasoning", questionCount: 25, correctCount: 20 },
    { testScoreId: "s1", sectionType: "logical_reasoning", questionCount: 26, correctCount: 22 },
    {
      testScoreId: "s1",
      sectionType: "reading_comprehension",
      questionCount: 27,
      correctCount: 18,
    },
    { testScoreId: "s2", sectionType: "logical_reasoning", questionCount: null, correctCount: 21 },
    { testScoreId: "s3", sectionType: "analytical_reasoning", questionCount: 23, correctCount: 23 },
    { testScoreId: "s4", sectionType: "logical_reasoning", questionCount: 25, correctCount: 25 },
  ];
  it("combines same-type sections and skips sections without counts", () => {
    const r = sectionAccuracy([a1, a2, old, sched], secs);
    expect(r.series.logical_reasoning).toHaveLength(1);
    expect(r.series.logical_reasoning[0]).toMatchObject({
      correct: 42,
      questions: 51,
      sections: 2,
    });
    expect(r.series.logical_reasoning[0]!.accuracy).toBeCloseTo((42 / 51) * 100, 10);
    expect(r.totals.logical_reasoning.missingCounts).toBe(1);
    expect(r.series.reading_comprehension[0]!.accuracy).toBeCloseTo(66.666, 2);
  });
  it("keeps historical Analytical Reasoning sections and ignores scheduled attempts", () => {
    const r = sectionAccuracy([a1, a2, old, sched], secs);
    expect(r.series.analytical_reasoning).toHaveLength(1);
    expect(r.series.analytical_reasoning[0]!.accuracy).toBe(100);
    expect(r.totals.logical_reasoning.questions).toBe(51); // s4 excluded
    expect(r.series.unscored_variable).toEqual([]);
  });
  it("filters by date range", () => {
    const r = sectionAccuracy([a1, a2, old], secs, { from: "2025-01-01" });
    expect(r.series.analytical_reasoning).toEqual([]);
  });
});

describe("lsat study sessions", () => {
  const ss = (p: Partial<StatSession>): StatSession => ({
    id: p.id ?? `x${++seq}`,
    scheduledOn: p.scheduledOn ?? "2026-12-01",
    status: p.status ?? "planned",
    plannedMinutes: p.plannedMinutes ?? 60,
    actualMinutes: p.actualMinutes === undefined ? null : p.actualMinutes,
  });
  it("sums weekly minutes, fills empty weeks with 0 recorded and skips moved sessions", () => {
    const w = weeklyMinutes([
      ss({ scheduledOn: "2026-11-02", status: "completed", actualMinutes: 90 }),
      ss({ scheduledOn: "2026-11-04", status: "completed", actualMinutes: null }),
      ss({ scheduledOn: "2026-11-05", status: "rescheduled", plannedMinutes: 45 }),
      ss({ scheduledOn: "2026-11-18", status: "planned", plannedMinutes: 30 }),
    ]);
    expect(w.map((x) => x.week)).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"]);
    expect(w[0]).toMatchObject({ actual: 90, planned: 120, completedWithoutMinutes: 1 });
    expect(w[1]).toMatchObject({ actual: 0, planned: 0 });
    expect(w[2]).toMatchObject({ actual: 0, planned: 30 });
    expect(weeklyMinutes([])).toEqual([]);
  });
  it("counts completed against due sessions", () => {
    const c = sessionConsistency(
      [
        ss({ scheduledOn: "2026-12-01", status: "completed" }),
        ss({ scheduledOn: "2026-12-02", status: "missed" }),
        ss({ scheduledOn: "2026-12-03", status: "rescheduled" }),
        ss({ scheduledOn: "2026-12-03", status: "planned" }), // overdue
        ss({ scheduledOn: "2026-12-05", status: "planned" }), // today: not yet due
        ss({ scheduledOn: "2026-12-09", status: "planned" }), // future
      ],
      "2026-12-05",
    );
    expect(c).toMatchObject({ due: 3, completed: 1, missed: 1, overdue: 1 });
    expect(c.completionRate).toBeCloseTo(100 / 3, 10);
    expect(sessionConsistency([], "2026-12-05").completionRate).toBeNull();
  });
  it("counts the streak of weeks meeting the goal without letting this week break it", () => {
    const sessions = [
      ss({ scheduledOn: "2026-11-10", status: "completed", actualMinutes: 300 }), // wk 11-09 met
      ss({ scheduledOn: "2026-11-17", status: "completed", actualMinutes: 200 }), // wk 11-16 not
      ss({ scheduledOn: "2026-11-24", status: "completed", actualMinutes: 150 }), // wk 11-23
      ss({ scheduledOn: "2026-11-26", status: "completed", actualMinutes: 150 }), // = 300 met
      ss({ scheduledOn: "2026-12-01", status: "completed", actualMinutes: 100 }), // current wk
    ];
    const g = goalStreak(sessions, 300, "2026-12-05")!;
    expect(g.streak).toBe(1);
    expect(g.includesCurrentWeek).toBe(false);
    expect(g.weeks).toHaveLength(12);
    expect(g.weeks[g.weeks.length - 1]).toMatchObject({ week: "2026-11-30", minutes: 100 });
    const g2 = goalStreak(
      [...sessions, ss({ scheduledOn: "2026-12-02", status: "completed", actualMinutes: 200 })],
      300,
      "2026-12-05",
    )!;
    expect(g2.streak).toBe(2);
    expect(g2.includesCurrentWeek).toBe(true);
    expect(goalStreak(sessions, 0, "2026-12-05")).toBeNull();
  });
});

describe("lsat journal summaries", () => {
  it("returns categories and mistakes logged at least twice, most frequent first", () => {
    const r = recurringCategories([
      {
        sectionType: "logical_reasoning",
        questionCategory: "lr_reasoning_error",
        mistakeType: "rushed",
      },
      {
        sectionType: "logical_reasoning",
        questionCategory: "lr_reasoning_error",
        mistakeType: "rushed",
      },
      {
        sectionType: "logical_reasoning",
        questionCategory: "lr_reasoning_error",
        mistakeType: null,
      },
      {
        sectionType: "reading_comprehension",
        questionCategory: "rc_inference",
        mistakeType: "rushed",
      },
      {
        sectionType: "reading_comprehension",
        questionCategory: "rc_inference",
        mistakeType: "too_strong",
      },
      { sectionType: "unscored_variable", questionCategory: "rc_inference", mistakeType: null },
    ]);
    expect(r.categories).toEqual([
      { key: "lr_reasoning_error", section: "logical_reasoning", count: 3 },
      { key: "rc_inference", section: "reading_comprehension", count: 2 },
    ]);
    expect(r.mistakes).toEqual([{ key: "rushed", count: 3 }]);
  });
  it("uses a vocabulary that matches the section", () => {
    expect(categoryAllowed("logical_reasoning", "lr_main_point")).toBe(true);
    expect(categoryAllowed("logical_reasoning", "rc_inference")).toBe(false);
    expect(categoryAllowed("unscored_variable", "rc_inference")).toBe(true);
    expect(categoryAllowed("analytical_reasoning", "ar_grouping")).toBe(true);
    for (const list of Object.values(QUESTION_CATEGORIES))
      expect(new Set(list.map((c) => c.key)).size).toBe(list.length);
    expect(new Set(MISTAKE_TYPES.map((m) => m.key)).size).toBe(MISTAKE_TYPES.length);
  });
  it("detects pasted answer choices", () => {
    expect(looksLikePastedQuestion("I picked (B) because it sounded right")).toBe(false);
    expect(looksLikePastedQuestion("(A) foo (B) bar (C) baz (D) qux")).toBe(true);
    expect(looksLikePastedQuestion(null)).toBe(false);
  });
});

describe("lsat validation", () => {
  it("only the earlier format allows Analytical Reasoning", () => {
    expect(allowedSectionTypes("current")).not.toContain("analytical_reasoning");
    expect(allowedSectionTypes("unknown")).not.toContain("analytical_reasoning");
    expect(allowedSectionTypes("pre_2024_with_ar")).toContain("analytical_reasoning");
  });
  it("checks an official attempt's format against its date", () => {
    expect(officialFormatConflict("official", "pre_2024_with_ar", "2024-08-10")).toMatch(
      /August 2024/,
    );
    expect(officialFormatConflict("official", "current", "2024-06-08")).toMatch(
      /before August 2024/,
    );
    expect(officialFormatConflict("official", "current", "2024-08-10")).toBeNull();
    expect(officialFormatConflict("official", "pre_2024_with_ar", "2023-06-01")).toBeNull();
    expect(officialFormatConflict("practice", "pre_2024_with_ar", "2026-01-01")).toBeNull();
    expect(officialFormatConflict("official", "unknown", "2020-01-01")).toBeNull();
  });
  it("enforces score/status/date rules", () => {
    const base = { kind: "practice" as const, format: "current" as const, testDate: "2026-11-01" };
    expect(attemptRuleError({ ...base, status: "completed", score: 165 }, "2026-12-05")).toBeNull();
    expect(attemptRuleError({ ...base, status: "scheduled", score: 165 }, "2026-12-05")).toMatch(
      /Only a completed/,
    );
    expect(attemptRuleError({ ...base, status: "completed", score: null }, "2026-12-05")).toMatch(
      /Enter the scaled score/,
    );
    expect(
      attemptRuleError(
        { ...base, kind: "official", status: "completed", score: null },
        "2026-12-05",
      ),
    ).toBeNull(); // awaiting score release
    expect(
      attemptRuleError(
        { ...base, testDate: "2027-01-13", status: "completed", score: 160 },
        "2026-12-05",
      ),
    ).toMatch(/future/);
    expect(
      attemptRuleError(
        { ...base, testDate: "2027-01-13", status: "scheduled", score: null },
        "2026-12-05",
      ),
    ).toBeNull();
  });
  it("validates sections: AR, positions, counts, unscored", () => {
    const s = (p: Partial<Parameters<typeof sectionRuleError>[1]>) => ({
      position: 1,
      sectionType: "logical_reasoning" as const,
      questionCount: 25,
      correctCount: 20,
      unansweredCount: 1,
      ...p,
    });
    expect(sectionRuleError("current", s({}), [])).toBeNull();
    expect(sectionRuleError("current", s({ sectionType: "analytical_reasoning" }), [])).toMatch(
      /no Analytical Reasoning/,
    );
    expect(sectionRuleError("unknown", s({ sectionType: "analytical_reasoning" }), [])).toMatch(
      /earlier format/,
    );
    expect(
      sectionRuleError("pre_2024_with_ar", s({ sectionType: "analytical_reasoning" }), []),
    ).toBeNull();
    expect(sectionRuleError("current", s({ position: 5 }), [])).toMatch(/between 1 and 4/);
    expect(sectionRuleError("pre_2024_with_ar", s({ position: 5 }), [])).toBeNull();
    const existing = [{ id: "e1", position: 1, sectionType: "unscored_variable" as const }];
    expect(sectionRuleError("current", s({}), existing)).toMatch(/already a section in position 1/);
    expect(sectionRuleError("current", s({}), existing, "e1")).toBeNull(); // editing itself
    expect(
      sectionRuleError("current", s({ position: 2, sectionType: "unscored_variable" }), existing),
    ).toMatch(/already has an unscored/);
    const four = [1, 2, 3, 4].map((n) => ({
      id: `f${n}`,
      position: n,
      sectionType: "logical_reasoning" as const,
    }));
    expect(sectionRuleError("current", s({ position: 4 }), four.slice(0, 3))).toBeNull();
    expect(sectionRuleError("pre_2024_with_ar", s({ position: 5 }), four)).toBeNull();
    expect(sectionRuleError("current", s({ correctCount: 26 }), [])).toMatch(/Correct answers/);
    expect(sectionRuleError("current", s({ unansweredCount: 30, correctCount: null }), [])).toMatch(
      /Unanswered/,
    );
    expect(sectionRuleError("current", s({ correctCount: 20, unansweredCount: 6 }), [])).toMatch(
      /Correct plus unanswered/,
    );
    expect(
      sectionRuleError("current", s({ questionCount: null, correctCount: 30 }), []),
    ).toBeNull();
  });
  it("blocks format changes that would strand sections", () => {
    const ar = [{ id: "a", position: 3, sectionType: "analytical_reasoning" as const }];
    expect(formatChangeError("current", ar)).toMatch(/Analytical Reasoning/);
    expect(formatChangeError("pre_2024_with_ar", ar)).toBeNull();
    const five = [1, 2, 3, 4, 5].map((n) => ({
      id: `x${n}`,
      position: n,
      sectionType: "logical_reasoning" as const,
    }));
    expect(formatChangeError("current", five)).toMatch(/at most 4/);
  });
});

describe("official LSAT selection (school comparisons, advisor)", () => {
  const row = (p: Record<string, unknown>) => ({
    test: "lsat",
    lsatScore: 160,
    isPlanned: false,
    attemptKind: "official",
    attemptStatus: "completed",
    testDate: "2026-01-01",
    ...p,
  });
  it("ignores practice, diagnostic, simulated, scheduled, cancelled and GRE rows", () => {
    const rows = [
      row({ lsatScore: 158 }),
      row({ lsatScore: 175, attemptKind: "practice" }),
      row({ lsatScore: 176, attemptKind: "diagnostic" }),
      row({ lsatScore: 177, attemptKind: "simulated" }),
      row({ lsatScore: 178, attemptStatus: "cancelled" }),
      row({ lsatScore: null, attemptStatus: "scheduled", isPlanned: true }),
      row({ test: "gre", lsatScore: null }),
      row({ lsatScore: 162, testDate: "2025-06-01" }),
    ];
    expect(highestOfficialLsat(rows)).toBe(162);
    expect(latestOfficialLsat(rows)).toEqual({ score: 158, testDate: "2026-01-01" });
    expect(highestOfficialLsat([row({ attemptKind: "practice" })])).toBeNull();
    expect(latestOfficialLsat([])).toBeNull();
  });
  it("treats legacy rows without kind/status as official completed", () => {
    expect(isOfficialCompletedLsat({ test: "lsat", lsatScore: 150, isPlanned: false })).toBe(true);
  });
});

describe("next scheduled official LSAT", () => {
  const row = (p: Record<string, unknown>) => ({
    test: "lsat",
    lsatScore: null,
    isPlanned: true,
    attemptKind: "official",
    attemptStatus: "scheduled",
    testDate: "2027-01-13",
    ...p,
  });
  it("ignores scheduled practice, diagnostic and simulated tests", () => {
    const rows = [
      row({ attemptKind: "practice", testDate: "2026-12-14" }),
      row({ attemptKind: "diagnostic", testDate: "2026-12-15" }),
      row({ attemptKind: "simulated", testDate: "2026-12-16" }),
      row({ testDate: "2027-02-12" }),
      row({}),
    ];
    expect(nextScheduledOfficialLsat(rows, "2026-12-12")).toBe("2027-01-13");
  });
  it("ignores past dates, undated rows, completed attempts and other tests", () => {
    const rows = [
      row({ testDate: "2026-11-11" }),
      row({ testDate: null }),
      row({ isPlanned: false, attemptStatus: "completed", lsatScore: 160 }),
      row({ test: "mpre", testDate: "2026-12-20" }),
    ];
    expect(nextScheduledOfficialLsat(rows, "2026-12-12")).toBeNull();
    // A test on today's date still counts as upcoming.
    expect(nextScheduledOfficialLsat([row({ testDate: "2026-12-12" })], "2026-12-12")).toBe(
      "2026-12-12",
    );
  });
});

describe("admissions tests vs the MPRE", () => {
  it("treats only the LSAT and GRE as admissions tests", () => {
    expect(isAdmissionsTest("lsat")).toBe(true);
    expect(isAdmissionsTest("gre")).toBe(true);
    expect(isAdmissionsTest("mpre")).toBe(false);
  });
  it("labels every stored test code by its own name", () => {
    expect(testLabel("mpre")).toBe("MPRE");
    expect(testLabel("gre")).toBe("GRE");
    expect(testLabel("lsat")).toBe("LSAT");
    expect(testLabel("jd_next")).toBe("JD-Next");
    expect(testLabel("other")).toBe("Other test");
  });
});

describe("school comparison arithmetic", () => {
  it("computes differences and the descriptive band", () => {
    const c = compareScore(165, { p25: 160, p50: 165, p75: 168 })!;
    expect(c).toMatchObject({ vs25: 5, vs50: 0, vs75: -3, band: "at_median" });
    const missing = compareScore(165, { p25: null, p50: null, p75: null })!;
    expect(missing).toMatchObject({
      vs25: null,
      vs50: null,
      vs75: null,
      band: "insufficient_data",
    });
    expect(compareScore(null, { p25: 1, p50: 2, p75: 3 })).toBeNull();
  });
});

describe("lsat csv", () => {
  it("escapes formula-leading cells and quotes delimiters", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-2")).toBe("'-2");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("\tx")).toBe("'\tx");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=1,2")).toBe('"\'=1,2"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(true)).toBe("yes");
    expect(csvCell(165)).toBe("165");
  });
  it("writes one row per section and one row for an attempt without sections", () => {
    const attempt = {
      id: "a1",
      testDate: "2026-01-01",
      attemptKind: "practice",
      testFormat: "current",
      attemptStatus: "completed",
      lsatScore: 160,
      provider: "=HYPERLINK(evil)",
      testName: "PT 1",
      timed: true,
      writingCompleted: null,
      verificationSource: null,
      verifiedOn: null,
      notes: null,
    };
    const csv = buildLsatCsv(
      [attempt, { ...attempt, id: "a2" }],
      [
        {
          testScoreId: "a1",
          position: 2,
          sectionType: "reading_comprehension",
          questionCount: 27,
          correctCount: 20,
          unansweredCount: 0,
          timeSpentSeconds: 2100,
          timeLimitSeconds: 2100,
          completed: true,
          difficulty: null,
          notes: null,
        },
        {
          testScoreId: "a1",
          position: 1,
          sectionType: "logical_reasoning",
          questionCount: 25,
          correctCount: 21,
          unansweredCount: null,
          timeSpentSeconds: null,
          timeLimitSeconds: null,
          completed: true,
          difficulty: "harder",
          notes: null,
        },
      ],
    );
    const lines = csv.trimEnd().split("\r\n");
    expect(lines[0]).toBe(CSV_HEADER.join(","));
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain(",1,logical_reasoning,25,21,");
    expect(lines[2]).toContain(",2,reading_comprehension,");
    expect(lines[1]).toContain("'=HYPERLINK(evil)");
    expect(lines[3]!.startsWith("a2,")).toBe(true);
    expect(lines[3]!.split(",")).toHaveLength(CSV_HEADER.length);
  });
});
