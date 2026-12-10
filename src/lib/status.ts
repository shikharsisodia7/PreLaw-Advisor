/** Status vocabularies and completion logic for the applicant workspace. */

export const SAVED_STATUSES = [
  "researching",
  "considering",
  "applying",
  "submitted",
  "complete",
  "interview",
  "waitlisted",
  "admitted",
  "rejected",
  "withdrawn",
  "deposited",
  "attending",
] as const;
export type SavedStatus = (typeof SAVED_STATUSES)[number];

export const APPLICATION_STATUSES = [
  "planning",
  "in_progress",
  "ready_to_submit",
  "submitted",
  "complete",
  "under_review",
  "interview",
  "interview_completed",
  "waitlisted",
  "deferred",
  "admitted",
  "rejected",
  "withdrawn",
  "deposited",
  "attending",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const CHECKLIST_STATUSES = [
  "not_started",
  "in_progress",
  // Waiting on someone else: a recommender, a registrar, a fee waiver decision (0028).
  "waiting",
  "ready",
  "submitted",
  "complete",
  "not_applicable",
] as const;
export type ChecklistStatus = (typeof CHECKLIST_STATUSES)[number];

export const RECOMMENDATION_STATUSES = [
  "planned",
  "requested",
  "confirmed",
  "submitted",
  "complete",
] as const;
export type RecommendationStatus = (typeof RECOMMENDATION_STATUSES)[number];

/** Applications the student is still preparing (not yet submitted). */
export const PREPARING_STATUSES = ["planning", "in_progress", "ready_to_submit"] as const;

export const ESSAY_STATUSES = ["not_started", "drafting", "revising", "final"] as const;

export function humanize(s: string): string {
  const special: Record<string, string> = {
    in_progress: "In progress",
    not_started: "Not started",
    not_applicable: "Not applicable",
    under_review: "Under review",
    ready_to_submit: "Ready to submit",
    planning: "Not started",
    waiting: "Waiting on someone else",
    interview: "Interview requested",
    interview_completed: "Interview completed",
    // PreLaw Advisor never submits anything: the student submits through LSAC or the school.
    submitted: "Submitted externally",
    between_25_50: "25th–median",
  };
  if (special[s]) return special[s]!;
  const t = s.replaceAll("_", " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Overall completion for an application from its checklist. "Not applicable" items are
 * excluded from the denominator; "submitted" and "complete" count as done; "ready" counts
 * as done-but-not-submitted for the "ready to submit" signal.
 */
export function checklistProgress(statuses: ChecklistStatus[]): {
  applicable: number;
  done: number;
  ready: number;
  percent: number;
  label: "No checklist" | "Not started" | "In progress" | "Ready to submit" | "Complete";
} {
  const applicable = statuses.filter((s) => s !== "not_applicable");
  const done = applicable.filter((s) => s === "submitted" || s === "complete").length;
  const ready = applicable.filter((s) => s === "ready").length;
  const n = applicable.length;
  if (n === 0) return { applicable: 0, done: 0, ready: 0, percent: 0, label: "No checklist" };
  const percent = Math.round((done / n) * 100);
  let label: "Not started" | "In progress" | "Ready to submit" | "Complete";
  if (done === n) label = "Complete";
  else if (done + ready === n) label = "Ready to submit";
  else if (applicable.every((s) => s === "not_started")) label = "Not started";
  else label = "In progress";
  return { applicable: n, done, ready, percent, label };
}

/** Saved-school status implied by an application status (used to keep lists in sync). */
export function savedStatusForApplication(s: ApplicationStatus): SavedStatus {
  switch (s) {
    case "planning":
    case "in_progress":
    case "ready_to_submit":
      return "applying";
    case "submitted":
    case "under_review":
    case "deferred":
      return "submitted";
    case "interview_completed":
      return "interview";
    case "complete":
      return "complete";
    default:
      return s;
  }
}

export function toneForStatus(
  s: string,
): "neutral" | "primary" | "success" | "warning" | "danger" | "info" {
  if (["admitted", "deposited", "attending", "complete", "final", "submitted"].includes(s))
    return "success";
  if (["rejected", "withdrawn"].includes(s)) return "danger";
  if (
    [
      "waitlisted",
      "deferred",
      "interview",
      "interview_completed",
      "under_review",
      "ready_to_submit",
      "requested",
      "confirmed",
      "ready",
      "waiting",
      "revising",
    ].includes(s)
  )
    return "warning";
  if (["in_progress", "drafting", "applying", "considering"].includes(s)) return "info";
  return "neutral";
}
