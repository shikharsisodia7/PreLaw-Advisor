import { daysUntil } from "@/lib/deadlines";

/*
 * Pure helpers for the printable advising summary and application-readiness report in the
 * Advisor Portal. They only reshape what the advisor's loader already returned under RLS; a
 * section the student did not share arrives as null and stays null. Nothing here scores,
 * ranks or predicts: counts and dates as the student entered them.
 */

export type ReadinessApp = {
  id: string;
  school: string;
  cycle: string;
  status: string;
  submittedOn: string | null;
  checklistDone: number;
  checklistTotal: number;
  decision: { outcome: string; decisionDate: string | null } | null;
};

export type ReadinessDeadline = {
  id: string;
  title: string;
  dueDate: string;
  completedAt: Date | null;
};

export type ReadinessScore = {
  test: string;
  attemptKind: string;
  attemptStatus: string | null;
  isPlanned: boolean;
  lsatScore: number | null;
  testDate: string | null;
};

/** Statuses before an application is sent; every later status counts as submitted. */
const BEFORE_SUBMISSION = new Set(["planning", "in_progress", "ready_to_submit"]);

export type AppReadiness = ReadinessApp & {
  /** Checklist items still open (not done and not "not applicable"). */
  openItems: number;
  stage: "decided" | "submitted" | "in_progress";
};

/** Decided once a decision is recorded; submitted once sent (by status or a submitted date). */
function stageOf(a: ReadinessApp): AppReadiness["stage"] {
  if (a.decision) return "decided";
  if (!BEFORE_SUBMISSION.has(a.status) || a.submittedOn) return "submitted";
  return "in_progress";
}

export function applicationReadiness(apps: readonly ReadinessApp[]): AppReadiness[] {
  return apps
    .map((a) => ({
      ...a,
      openItems: Math.max(0, a.checklistTotal - a.checklistDone),
      stage: stageOf(a),
    }))
    .sort((x, y) => {
      const order = { in_progress: 0, submitted: 1, decided: 2 } as const;
      return order[x.stage] - order[y.stage] || x.school.localeCompare(y.school);
    });
}

export type DeadlineAwareness = {
  overdue: (ReadinessDeadline & { days: number })[];
  upcoming: (ReadinessDeadline & { days: number })[];
  doneCount: number;
};

/**
 * Open deadlines split into overdue and the next `windowDays` days, by calendar date only
 * (`today` is a YYYY-MM-DD in the advisor's zone; deadlines are never shifted through UTC).
 */
export function deadlineAwareness(
  deadlines: readonly ReadinessDeadline[],
  today: string,
  windowDays = 60,
): DeadlineAwareness {
  const open = deadlines
    .filter((d) => !d.completedAt)
    .map((d) => ({ ...d, days: daysUntil(d.dueDate, today) }))
    .sort((a, b) => a.days - b.days);
  return {
    overdue: open.filter((d) => d.days < 0),
    upcoming: open.filter((d) => d.days >= 0 && d.days <= windowDays),
    doneCount: deadlines.length - open.length,
  };
}

/** The highest completed official LSAT the student entered, or null (never a practice score). */
export function highestOfficialLsat(scores: readonly ReadinessScore[]): number | null {
  const official = scores
    .filter(
      (s) =>
        s.test === "lsat" &&
        s.attemptKind === "official" &&
        !s.isPlanned &&
        s.lsatScore !== null &&
        (s.attemptStatus === null || s.attemptStatus === "completed"),
    )
    .map((s) => s.lsatScore!);
  return official.length ? Math.max(...official) : null;
}
