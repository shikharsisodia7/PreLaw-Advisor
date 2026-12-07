import type { Availability, DeadlineKind } from "@/db/schema/opportunities";
import { DEFAULT_TIME_ZONE, daysUntil, formatDateOnly, todayIn } from "@/lib/deadlines";

/*
 * Honest availability and deadline display.
 *
 * - A fixed deadline in the past shows "Deadline passed" and is never "accepting".
 * - "Accepting applications" is shown only when a person verified the listing within the
 *   source's verification window; otherwise the reader sees when it was last verified and is
 *   sent to the official page.
 * - No deadline published renders "Not published", never a guess.
 */

export const DEFAULT_VERIFICATION_WINDOW_DAYS = 30;

export type AvailabilityInput = {
  availability: Availability;
  deadlineKind: DeadlineKind;
  /** YYYY-MM-DD (date-only) or null. */
  deadline: string | null;
  lastVerifiedAt: Date | string | null;
  verificationStatus: string;
};

export type AvailabilityDisplay = {
  kind: "deadline_passed" | "accepting" | "upcoming" | "closed" | "check_official" | "not_verified";
  label: string;
  /** Longer sentence for detail pages. */
  detail: string;
  tone: "success" | "warning" | "danger" | "neutral" | "info";
};

/** The calendar date (in `timeZone`) of a timestamp, as YYYY-MM-DD. */
export function dateOfTimestamp(
  ts: Date | string | null | undefined,
  timeZone = DEFAULT_TIME_ZONE,
): string | null {
  if (!ts) return null;
  const d = typeof ts === "string" ? new Date(ts) : ts;
  if (Number.isNaN(d.getTime())) return null;
  return todayIn(timeZone, d);
}

export function deadlinePassed(
  input: { deadlineKind: DeadlineKind; deadline: string | null },
  today: string,
): boolean {
  return input.deadlineKind === "fixed" && !!input.deadline && daysUntil(input.deadline, today) < 0;
}

/** True when a person verified the listing within `windowDays` of `today`. */
export function verifiedWithinWindow(
  input: Pick<AvailabilityInput, "lastVerifiedAt" | "verificationStatus">,
  today: string,
  windowDays: number,
  timeZone = DEFAULT_TIME_ZONE,
): boolean {
  if (input.verificationStatus !== "verified") return false;
  const verifiedOn = dateOfTimestamp(input.lastVerifiedAt, timeZone);
  if (!verifiedOn) return false;
  const age = -daysUntil(verifiedOn, today);
  return age >= 0 && age <= windowDays;
}

export function displayAvailability(
  input: AvailabilityInput,
  opts: { today: string; windowDays?: number | null; timeZone?: string },
): AvailabilityDisplay {
  const windowDays = opts.windowDays ?? DEFAULT_VERIFICATION_WINDOW_DAYS;
  const tz = opts.timeZone ?? DEFAULT_TIME_ZONE;
  const verifiedOn = dateOfTimestamp(input.lastVerifiedAt, tz);
  const lastVerified = verifiedOn
    ? `Last verified ${formatDateOnly(verifiedOn)} — check the official page`
    : "Not verified — check the official page";

  if (deadlinePassed(input, opts.today))
    return {
      kind: "deadline_passed",
      label: "Deadline passed",
      detail: `The published deadline (${formatDateOnly(input.deadline)}) has passed. Check the official page for a future cycle.`,
      tone: "neutral",
    };
  if (input.availability === "closed")
    return {
      kind: "closed",
      label: "Closed",
      detail: verifiedOn
        ? `Recorded as closed when last checked on ${formatDateOnly(verifiedOn)}.`
        : "Recorded as closed.",
      tone: "neutral",
    };
  const fresh = verifiedWithinWindow(input, opts.today, windowDays, tz);
  if (input.availability === "accepting" && fresh)
    return {
      kind: "accepting",
      label: "Accepting applications",
      detail: `A reviewer confirmed on the official page on ${formatDateOnly(verifiedOn)} that applications were open.`,
      tone: "success",
    };
  if (input.availability === "upcoming" && fresh)
    return {
      kind: "upcoming",
      label: "Not yet open",
      detail: `When verified on ${formatDateOnly(verifiedOn)}, applications had not opened yet.`,
      tone: "info",
    };
  if (verifiedOn)
    return {
      kind: "check_official",
      label: lastVerified,
      detail: `${lastVerified}. Availability changes often, so confirm on the organization's own page before applying.`,
      tone: "warning",
    };
  return {
    kind: "not_verified",
    label: lastVerified,
    detail: "No one has verified whether applications are open. Check the official page.",
    tone: "warning",
  };
}

/*
 * Closed and expired listings. The public directory hides them by default (with an explicit
 * "Include closed listings" filter); their detail pages stay reachable and are labelled. A
 * listing is never unpublished automatically.
 */
export type ListingClosure =
  | { kind: "expired"; /** The passed fixed deadline, YYYY-MM-DD. */ date: string }
  | {
      kind: "closed";
      /** When it was recorded closed (date-only), if known. */ date: string | null;
    };

export function listingClosure(
  input: {
    availability: Availability;
    deadlineKind: DeadlineKind;
    deadline: string | null;
    /** When a person recorded it closed (timestamp), if known. */
    closedRecordedAt?: Date | string | null;
  },
  today: string,
  timeZone = DEFAULT_TIME_ZONE,
): ListingClosure | null {
  if (deadlinePassed(input, today)) return { kind: "expired", date: input.deadline! };
  if (input.availability === "closed")
    return { kind: "closed", date: dateOfTimestamp(input.closedRecordedAt, timeZone) };
  return null;
}

/** One sentence for a closed or expired listing, with the date (date-only formatting). */
export function closureNotice(c: ListingClosure): { title: string; detail: string } {
  if (c.kind === "expired")
    return {
      title: `Deadline passed on ${formatDateOnly(c.date)}`,
      detail:
        "The application deadline for this listing has passed. It is kept here so saved links keep working. Check the organization's own page for a future cycle.",
    };
  return {
    title: c.date ? `Closed — recorded on ${formatDateOnly(c.date)}` : "Closed",
    detail:
      "A reviewer recorded that this opportunity is no longer accepting applications. It is kept here so saved links keep working. Check the organization's own page for a future cycle.",
  };
}

/** Date-only deadline text: the date, "Rolling", or "Not published". */
export function displayDeadline(input: {
  deadlineKind: DeadlineKind;
  deadline: string | null;
  deadlineText?: string | null;
}): string {
  if (input.deadlineKind === "fixed" && input.deadline) return formatDateOnly(input.deadline);
  if (input.deadlineKind === "rolling") return "Rolling";
  return "Not published";
}

/** Next re-verification date: `today` plus `days` (date-only arithmetic). */
export function addDays(today: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!m) throw new RangeError(`Not an ISO date: ${today}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return d.toISOString().slice(0, 10);
}

/** A listing is due for re-verification on or after its next_check_due date. */
export function isCheckDue(nextCheckDue: string | null, today: string): boolean {
  return !nextCheckDue || daysUntil(nextCheckDue, today) <= 0;
}

/** Failures in a row before a listing is flagged for a person to look at (never auto-closed). */
export const FAILURE_FLAG_THRESHOLD = 3;
