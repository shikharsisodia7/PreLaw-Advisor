/**
 * Study-plan consistency from the student's own sessions. These numbers describe what was
 * planned and recorded. They make no claim that more study time raises a score.
 */
import { addDays, weekStart } from "./dates";
import type { StatSession } from "./stats";
import { ordinal } from "@/lib/compare";

export type Consistency = {
  /** Sessions whose date has arrived and that were not moved to another date. */
  due: number;
  completed: number;
  missed: number;
  skipped: number;
  /** Planned sessions whose date has passed with no outcome recorded. */
  overdue: number;
  /** completed / due as a percentage, or null when nothing is due yet. */
  completionRate: number | null;
};

export function sessionConsistency(
  sessions: readonly StatSession[],
  today: string,
  range?: { from?: string | null; to?: string | null },
): Consistency {
  const rows = sessions.filter(
    (s) =>
      s.status !== "rescheduled" &&
      s.scheduledOn <= today &&
      (!range?.from || s.scheduledOn >= range.from) &&
      (!range?.to || s.scheduledOn <= range.to),
  );
  const count = (st: StatSession["status"]) => rows.filter((s) => s.status === st).length;
  const completed = count("completed");
  const overdue = rows.filter((s) => s.status === "planned" && s.scheduledOn < today).length;
  // A planned session dated today is not yet overdue, so it is not counted as due.
  const due = rows.filter((s) => !(s.status === "planned" && s.scheduledOn === today)).length;
  return {
    due,
    completed,
    missed: count("missed"),
    skipped: count("skipped"),
    overdue,
    completionRate: due ? (completed / due) * 100 : null,
  };
}

export type GoalStreak = {
  goalMinutes: number;
  /** Consecutive weeks, ending with the most recent counted week, that met the goal. */
  streak: number;
  /** Whether the current (unfinished) week has already met the goal and is in the streak. */
  includesCurrentWeek: boolean;
  weeks: { week: string; minutes: number; met: boolean }[];
};

/**
 * Weeks meeting a weekly-minutes goal, from completed sessions' recorded minutes. The current
 * week counts toward the streak only once it has met the goal, so an unfinished week never
 * breaks a streak. `weeksBack` limits the table returned.
 */
export function goalStreak(
  sessions: readonly StatSession[],
  goalMinutes: number,
  today: string,
  weeksBack = 12,
): GoalStreak | null {
  if (Number.isNaN(goalMinutes) || goalMinutes <= 0) return null;
  const minutes = new Map<string, number>();
  for (const s of sessions) {
    if (s.status !== "completed" || s.actualMinutes === null) continue;
    const w = weekStart(s.scheduledOn);
    minutes.set(w, (minutes.get(w) ?? 0) + s.actualMinutes);
  }
  const current = weekStart(today);
  const met = (w: string) => (minutes.get(w) ?? 0) >= goalMinutes;
  const includesCurrentWeek = met(current);
  let streak = 0;
  let w = includesCurrentWeek ? current : addDays(current, -7);
  const earliest = [...minutes.keys()].sort(ordinal)[0];
  while (earliest && w >= earliest && met(w)) {
    streak += 1;
    w = addDays(w, -7);
  }
  const weeks = Array.from({ length: weeksBack }, (_, i) => {
    const wk = addDays(current, -7 * (weeksBack - 1 - i));
    return { week: wk, minutes: minutes.get(wk) ?? 0, met: met(wk) };
  });
  return { goalMinutes, streak, includesCurrentWeek, weeks };
}
