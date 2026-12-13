import type { RecordedAvailability, ScholarshipDeadlineKind } from "@/db/schema/scholarships";
import { addDays, formatDateOnly } from "@/lib/deadlines";

/*
 * The public availability of a scholarship, derived on every read from dates (all date-only
 * YYYY-MM-DD strings compared as strings; nothing goes through Date/UTC).
 *
 * Order of rules:
 *   1. Recorded "discontinued" (the provider says the program ended).
 *   2. A fixed deadline before today: closed for this cycle, whatever was recorded.
 *   3. Recorded "closed" (the provider says applications closed).
 *   4. An opening date after today: upcoming.
 *   5. A fixed deadline today or later: accepting when the opening date has passed or the
 *      reviewer read that applications are open; upcoming when the reviewer read that they will
 *      open; otherwise unknown ("check the provider").
 *   6. No fixed deadline (rolling, wording only, or none): a recorded "accepting"/"upcoming"
 *      counts only while the verification is recent (RECORDED_CLAIM_DAYS), because no date
 *      bounds it.
 *
 * The SQL version (`scholarshipStatusSql` in src/server/scholarships.ts) applies the same rules
 * and is checked against this function in tests/integration/scholarships.test.ts.
 */

export const SCHOLARSHIP_STATUSES = [
  "accepting",
  "upcoming",
  "unknown",
  "closed",
  "discontinued",
] as const;
export type ScholarshipStatus = (typeof SCHOLARSHIP_STATUSES)[number];

/** How long a reviewer's "accepting"/"upcoming" reading stands when no date bounds it. */
export const RECORDED_CLAIM_DAYS = 60;

export type StatusInput = {
  availability: RecordedAvailability;
  deadlineKind: ScholarshipDeadlineKind;
  deadline: string | null;
  opensOn: string | null;
  /** Calendar date of the last human verification, YYYY-MM-DD (null when never verified). */
  lastVerifiedOn: string | null;
};

export type StatusReason =
  | "discontinued"
  | "deadline_passed"
  | "recorded_closed"
  | "opens_later"
  | "window_open"
  | "recorded_accepting"
  | "recorded_upcoming"
  | "deadline_ahead"
  | "stale_claim"
  | "no_dates";

export type DerivedStatus = { status: ScholarshipStatus; reason: StatusReason };

const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

function recentlyVerified(lastVerifiedOn: string | null, today: string): boolean {
  return isDate(lastVerifiedOn) && lastVerifiedOn >= addDays(today, -RECORDED_CLAIM_DAYS);
}

function withFutureDeadline(s: StatusInput, today: string): DerivedStatus {
  if ((isDate(s.opensOn) && s.opensOn <= today) || s.availability === "accepting")
    return {
      status: "accepting",
      reason: isDate(s.opensOn) ? "window_open" : "recorded_accepting",
    };
  if (s.availability === "upcoming") return { status: "upcoming", reason: "recorded_upcoming" };
  return { status: "unknown", reason: "deadline_ahead" };
}

function withoutFixedDeadline(s: StatusInput, today: string): DerivedStatus {
  if (s.availability === "accepting" || s.availability === "upcoming") {
    if (!recentlyVerified(s.lastVerifiedOn, today))
      return { status: "unknown", reason: "stale_claim" };
    return s.availability === "accepting"
      ? { status: "accepting", reason: "recorded_accepting" }
      : { status: "upcoming", reason: "recorded_upcoming" };
  }
  return { status: "unknown", reason: "no_dates" };
}

export function scholarshipStatus(s: StatusInput, today: string): DerivedStatus {
  if (s.availability === "discontinued") return { status: "discontinued", reason: "discontinued" };
  const fixed = s.deadlineKind === "fixed" && isDate(s.deadline);
  if (fixed && s.deadline! < today) return { status: "closed", reason: "deadline_passed" };
  if (s.availability === "closed") return { status: "closed", reason: "recorded_closed" };
  if (isDate(s.opensOn) && s.opensOn > today) return { status: "upcoming", reason: "opens_later" };
  if (fixed) return withFutureDeadline(s, today);
  return withoutFixedDeadline(s, today);
}

export const STATUS_LABELS: Record<ScholarshipStatus, string> = {
  accepting: "Accepting applications",
  upcoming: "Upcoming",
  unknown: "Check with the provider",
  closed: "Closed for this cycle",
  discontinued: "Discontinued",
};

export const STATUS_TONES: Record<ScholarshipStatus, "success" | "info" | "neutral" | "warning"> = {
  accepting: "success",
  upcoming: "info",
  unknown: "neutral",
  closed: "warning",
  discontinued: "warning",
};

/** One sentence explaining the status, with the dates it rests on. */
export function statusExplanation(
  s: Omit<StatusInput, "lastVerifiedOn"> & { deadlineText?: string | null },
  d: DerivedStatus,
): string {
  switch (d.reason) {
    case "discontinued":
      return "The provider's page says this scholarship is no longer offered. It stays listed for reference.";
    case "deadline_passed":
      return `The published deadline (${formatDateOnly(s.deadline)}) has passed. Check the provider's page for the next cycle.`;
    case "recorded_closed":
      return "The provider's page said applications are closed when it was last verified.";
    case "opens_later":
      return `Applications open ${formatDateOnly(s.opensOn)}, according to the provider.`;
    case "window_open":
      return `Opened ${formatDateOnly(s.opensOn)}; the deadline is ${formatDateOnly(s.deadline)}.`;
    case "recorded_accepting":
      return s.deadlineKind === "fixed"
        ? `The provider's page said applications were open; the deadline is ${formatDateOnly(s.deadline)}.`
        : "The provider's page said applications were open when it was recently verified.";
    case "recorded_upcoming":
      return "The provider's page said applications will open later; no opening date is published.";
    case "deadline_ahead":
      return `The deadline is ${formatDateOnly(s.deadline)}. The provider does not say whether applications are open yet.`;
    case "stale_claim":
      return "No dated deadline is published and the last verification is not recent. Check the provider's page.";
    case "no_dates":
      return s.deadlineText
        ? `The provider describes the deadline as: “${s.deadlineText}”. Check its page for the exact date.`
        : "The provider does not publish a deadline. Check its page.";
  }
}
