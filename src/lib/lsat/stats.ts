/**
 * Descriptive statistics over a student's own LSAT attempts. Everything here describes what the
 * student entered. Nothing predicts a future score, and official, practice, diagnostic and
 * simulated attempts are always summarized separately (never pooled).
 */
import type { AttemptKind, AttemptStatus, TestFormat } from "@/db/schema/workspace";
import type { LsatSectionType } from "@/db/schema/lsat";
import { addDays, weekStart } from "./dates";
import { ATTEMPT_KINDS, SECTION_TYPES } from "./taxonomy";
import { ordinal } from "@/lib/compare";

export type StatAttempt = {
  id: string;
  testDate: string | null;
  kind: AttemptKind;
  status: AttemptStatus;
  format: TestFormat;
  score: number | null;
  timed: boolean | null;
  isPlanned?: boolean;
  testName?: string | null;
  /** Tie-breaker for attempts on the same date: when the row was entered. */
  createdAt?: Date | string | null;
};

export type StatSection = {
  testScoreId: string;
  sectionType: LsatSectionType;
  questionCount: number | null;
  correctCount: number | null;
};

export type DateRange = { from?: string | null; to?: string | null };

export const VOLATILITY_MIN_ATTEMPTS = 3;
export const PRACTICE_WINDOW_DAYS = 60;

/** A completed attempt with a scaled score. Only these enter score statistics. */
export function isScored(a: StatAttempt): a is StatAttempt & { score: number } {
  return a.status === "completed" && a.score !== null && !a.isPlanned;
}

function createdKey(a: StatAttempt): number {
  if (!a.createdAt) return 0;
  const t = new Date(a.createdAt).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Oldest first by test date; undated attempts sort last; then by entry time, then id. */
export function compareAttempts(a: StatAttempt, b: StatAttempt): number {
  if (a.testDate && b.testDate && a.testDate !== b.testDate)
    return a.testDate < b.testDate ? -1 : 1;
  if (a.testDate && !b.testDate) return -1;
  if (!a.testDate && b.testDate) return 1;
  const c = createdKey(a) - createdKey(b);
  if (c !== 0) return c;
  if (a.id < b.id) return -1;
  return a.id > b.id ? 1 : 0;
}

export function sortAttempts<T extends StatAttempt>(list: readonly T[]): T[] {
  return [...list].sort(compareAttempts);
}

export function hasRange(r: DateRange | undefined): boolean {
  return !!(r && (r.from || r.to));
}

/** Inclusive date-range test. With a range set, an undated item is outside it. */
export function inRange(date: string | null, r: DateRange | undefined): boolean {
  if (!hasRange(r)) return true;
  if (!date) return false;
  if (r!.from && date < r!.from) return false;
  if (r!.to && date > r!.to) return false;
  return true;
}

export function mean(xs: readonly number[]): number | null {
  if (!xs.length) return null;
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

export function median(xs: readonly number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Sample standard deviation (n − 1 denominator). Null with fewer than two values. */
export function sampleStdDev(xs: readonly number[]): number | null {
  if (xs.length < 2) return null;
  const m = mean(xs)!;
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

export type KindSummary = {
  kind: AttemptKind;
  count: number;
  highest: number | null;
  lowest: number | null;
  mean: number | null;
  median: number | null;
  first: { id: string; score: number; date: string } | null;
  latest: { id: string; score: number; date: string } | null;
  /** Latest minus first, across dated attempts in the range. Null with fewer than two. */
  improvement: number | null;
  volatility: number | null;
  /** Why volatility is not shown, when it is not. */
  volatilityNote: string | null;
  /** Scored attempts with no test date (only counted when no date range is set). */
  undated: number;
};

/** Summary of one attempt kind. Never mixes kinds. */
export function summarizeKind(
  attempts: readonly StatAttempt[],
  kind: AttemptKind,
  range?: DateRange,
): KindSummary {
  const rows = sortAttempts(
    attempts.filter((a) => a.kind === kind && isScored(a) && inRange(a.testDate, range)),
  ) as (StatAttempt & { score: number })[];
  const scores = rows.map((r) => r.score);
  const dated = rows.filter((r) => r.testDate);
  const first = dated[0];
  const last = dated.at(-1);
  const vol = scores.length >= VOLATILITY_MIN_ATTEMPTS ? sampleStdDev(scores) : null;
  const rangeNote = hasRange(range) ? " in the selected dates" : "";
  const verb = scores.length === 1 ? "is" : "are";
  return {
    kind,
    count: rows.length,
    highest: scores.length ? Math.max(...scores) : null,
    lowest: scores.length ? Math.min(...scores) : null,
    mean: mean(scores),
    median: median(scores),
    first: first ? { id: first.id, score: first.score, date: first.testDate! } : null,
    latest: last ? { id: last.id, score: last.score, date: last.testDate! } : null,
    improvement: dated.length >= 2 ? last!.score - first!.score : null,
    volatility: vol,
    volatilityNote:
      scores.length >= VOLATILITY_MIN_ATTEMPTS
        ? null
        : `Shown once there are at least ${VOLATILITY_MIN_ATTEMPTS} scored attempts of this kind${rangeNote}; there ${verb} ${scores.length}.`,
    undated: rows.length - dated.length,
  };
}

export function summarizeAllKinds(attempts: readonly StatAttempt[], range?: DateRange) {
  return ATTEMPT_KINDS.map((k) => summarizeKind(attempts, k, range));
}

export type PracticeComparison = {
  officialId: string;
  officialDate: string;
  officialScore: number;
  practiceCount: number;
  practiceMean: number | null;
  /** Official score minus the mean practice score. Descriptive only. */
  difference: number | null;
};

/**
 * For each scored official attempt, the mean of the scored practice attempts taken in the
 * `windowDays` days before it (the official test date itself excluded). Describes the past.
 */
export function practiceVsOfficial(
  attempts: readonly StatAttempt[],
  windowDays = PRACTICE_WINDOW_DAYS,
  range?: DateRange,
): PracticeComparison[] {
  const practice = attempts.filter(
    (a): a is StatAttempt & { score: number; testDate: string } =>
      a.kind === "practice" && isScored(a) && !!a.testDate,
  );
  return sortAttempts(
    attempts.filter(
      (a) => a.kind === "official" && isScored(a) && !!a.testDate && inRange(a.testDate, range),
    ),
  ).map((o) => {
    const od = o.testDate!;
    const start = addDays(od, -windowDays);
    const window = practice.filter((p) => p.testDate >= start && p.testDate < od);
    const m = mean(window.map((p) => p.score));
    return {
      officialId: o.id,
      officialDate: od,
      officialScore: o.score!,
      practiceCount: window.length,
      practiceMean: m,
      difference: m === null ? null : o.score! - m,
    };
  });
}

export type ScorePoint = {
  id: string;
  date: string;
  score: number;
  testName: string | null;
  format: TestFormat;
};

/** Dated, scored attempts of each kind in the range, oldest first. */
export function scoreSeries(
  attempts: readonly StatAttempt[],
  range?: DateRange,
): Record<AttemptKind, ScorePoint[]> {
  const out = Object.fromEntries(ATTEMPT_KINDS.map((k) => [k, [] as ScorePoint[]])) as Record<
    AttemptKind,
    ScorePoint[]
  >;
  for (const a of sortAttempts(attempts)) {
    if (!isScored(a) || !a.testDate || !inRange(a.testDate, range)) continue;
    out[a.kind].push({
      id: a.id,
      date: a.testDate,
      score: a.score,
      testName: a.testName ?? null,
      format: a.format,
    });
  }
  return out;
}

export type ProgressionRow = ScorePoint & { n: number; change: number | null };

/** Practice attempts in order, numbered, with the change from the previous one. */
export function practiceProgression(
  attempts: readonly StatAttempt[],
  range?: DateRange,
): ProgressionRow[] {
  return scoreSeries(attempts, range).practice.map((p, i, all) => ({
    ...p,
    n: i + 1,
    change: i === 0 ? null : p.score - all[i - 1]!.score,
  }));
}

export type AccuracyPoint = {
  attemptId: string;
  date: string;
  kind: AttemptKind;
  correct: number;
  questions: number;
  /** 0–100 */
  accuracy: number;
  sections: number;
};

export type SectionAccuracy = {
  series: Record<LsatSectionType, AccuracyPoint[]>;
  totals: Record<
    LsatSectionType,
    { correct: number; questions: number; sections: number; missingCounts: number }
  >;
};

/** Attempt statuses whose entered sections describe questions actually worked. */
const WORKED = new Set<AttemptStatus>(["completed", "incomplete", "cancelled"]);

/**
 * Accuracy per section type per attempt, only from sections where the student entered both the
 * question count and the number correct. Two sections of the same type in one attempt are
 * combined (total correct over total questions). Nothing is estimated for missing sections.
 */
export function sectionAccuracy(
  attempts: readonly StatAttempt[],
  sections: readonly StatSection[],
  range?: DateRange,
): SectionAccuracy {
  const series = Object.fromEntries(
    SECTION_TYPES.map((t) => [t, [] as AccuracyPoint[]]),
  ) as SectionAccuracy["series"];
  const totals = Object.fromEntries(
    SECTION_TYPES.map((t) => [t, { correct: 0, questions: 0, sections: 0, missingCounts: 0 }]),
  ) as SectionAccuracy["totals"];
  const byAttempt = new Map<string, StatSection[]>();
  for (const s of sections) {
    const l = byAttempt.get(s.testScoreId) ?? [];
    l.push(s);
    byAttempt.set(s.testScoreId, l);
  }
  for (const a of sortAttempts(attempts)) {
    if (!WORKED.has(a.status) || !a.testDate || !inRange(a.testDate, range)) continue;
    const secs = byAttempt.get(a.id) ?? [];
    for (const t of SECTION_TYPES) {
      const ofType = secs.filter((s) => s.sectionType === t);
      if (!ofType.length) continue;
      const usable = ofType.filter((s) => s.questionCount !== null && s.correctCount !== null);
      totals[t].missingCounts += ofType.length - usable.length;
      if (!usable.length) continue;
      const correct = usable.reduce((s, x) => s + x.correctCount!, 0);
      const questions = usable.reduce((s, x) => s + x.questionCount!, 0);
      totals[t].correct += correct;
      totals[t].questions += questions;
      totals[t].sections += usable.length;
      series[t].push({
        attemptId: a.id,
        date: a.testDate,
        kind: a.kind,
        correct,
        questions,
        accuracy: (correct / questions) * 100,
        sections: usable.length,
      });
    }
  }
  return { series, totals };
}

export type TimedGroup = {
  key: "timed" | "untimed" | "unrecorded";
  count: number;
  mean: number | null;
  median: number | null;
};

/**
 * Scores of non-official attempts grouped by whether they were timed. Official attempts are
 * left out because every official administration is timed.
 */
export function timedComparison(attempts: readonly StatAttempt[], range?: DateRange): TimedGroup[] {
  const rows = attempts.filter(
    (a) => a.kind !== "official" && isScored(a) && inRange(a.testDate, range),
  ) as (StatAttempt & { score: number })[];
  const group = (key: TimedGroup["key"], pick: (a: StatAttempt) => boolean): TimedGroup => {
    const s = rows.filter(pick).map((r) => r.score);
    return { key, count: s.length, mean: mean(s), median: median(s) };
  };
  return [
    group("timed", (a) => a.timed === true),
    group("untimed", (a) => a.timed === false),
    group("unrecorded", (a) => a.timed === null),
  ];
}

export type StatSession = {
  id: string;
  scheduledOn: string;
  status: "planned" | "completed" | "missed" | "rescheduled" | "skipped";
  plannedMinutes: number | null;
  actualMinutes: number | null;
};

export type WeekMinutes = {
  week: string;
  /** Minutes recorded on completed sessions. */
  actual: number;
  /** Minutes planned on sessions that were not moved to another date. */
  planned: number;
  completedWithoutMinutes: number;
};

/**
 * Study minutes per Monday-start week from the student's own sessions. Weeks between the first
 * and last session in the range are all listed, so a week with nothing recorded shows 0
 * recorded minutes rather than disappearing.
 */
export function weeklyMinutes(sessions: readonly StatSession[], range?: DateRange): WeekMinutes[] {
  const rows = sessions.filter((s) => inRange(s.scheduledOn, range));
  if (!rows.length) return [];
  const map = new Map<string, WeekMinutes>();
  const weeks = rows.map((s) => weekStart(s.scheduledOn)).sort(ordinal);
  for (let w = weeks[0]!; w <= weeks.at(-1)!; w = addDays(w, 7))
    map.set(w, { week: w, actual: 0, planned: 0, completedWithoutMinutes: 0 });
  for (const s of rows) {
    const w = map.get(weekStart(s.scheduledOn))!;
    if (s.status !== "rescheduled") w.planned += s.plannedMinutes ?? 0;
    if (s.status === "completed") {
      if (s.actualMinutes === null) w.completedWithoutMinutes += 1;
      else w.actual += s.actualMinutes;
    }
  }
  return [...map.values()];
}

export type JournalLike = {
  sectionType: LsatSectionType;
  questionCategory: string | null;
  mistakeType: string | null;
};

export type Recurring = { key: string; section?: LsatSectionType; count: number };

/** Categories and mistake types logged at least `min` times, most frequent first. */
export function recurringCategories(entries: readonly JournalLike[], min = 2) {
  const cat = new Map<string, Recurring>();
  const mis = new Map<string, Recurring>();
  for (const e of entries) {
    if (e.questionCategory) {
      const k = `${e.sectionType}|${e.questionCategory}`;
      const r = cat.get(k) ?? { key: e.questionCategory, section: e.sectionType, count: 0 };
      r.count += 1;
      cat.set(k, r);
    }
    if (e.mistakeType) {
      const r = mis.get(e.mistakeType) ?? { key: e.mistakeType, count: 0 };
      r.count += 1;
      mis.set(e.mistakeType, r);
    }
  }
  const order = (a: Recurring, b: Recurring) => b.count - a.count || a.key.localeCompare(b.key);
  return {
    categories: [...cat.values()].filter((r) => r.count >= min).sort(order),
    mistakes: [...mis.values()].filter((r) => r.count >= min).sort(order),
  };
}

export type TargetGap = { against: number | null; gap: number | null };

/** Target minus a score (positive = points still to the target). Null when either is missing. */
export function targetGap(target: number | null | undefined, score: number | null | undefined) {
  if (target === null || target === undefined || score === null || score === undefined) return null;
  return target - score;
}

/** "+3", "−2", "0". Uses a real minus sign. */
export function signed(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const v = Number(n.toFixed(digits));
  if (v === 0) return digits ? (0).toFixed(digits) : "0";
  return `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(digits)}`;
}

export function fmt(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

/** Day number helper for chart x positions. */
export { dayNumber as toDay } from "./dates";
