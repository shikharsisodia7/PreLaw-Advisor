import type { DeadlineKind, SavedOpportunityStatus } from "@/db/schema/opportunities";
import { SAVED_DONE_STATUSES, SAVED_STATUSES } from "./labels";

/*
 * Application tracking for saved opportunities (pure; shared by the saved page, the calendar
 * export, notifications and tests). Dates are date-only strings and are compared as strings,
 * never converted through Date.
 */

export type TrackedSaved = {
  id: string;
  status: SavedOpportunityStatus;
  ownDeadline: string | null;
  /** The published listing, or null when it is no longer public. */
  listing: {
    slug: string;
    title: string;
    organization: string;
    deadlineKind: DeadlineKind;
    deadline: string | null;
  } | null;
};

export type TrackedDate = {
  /** Stable across exports, so calendar apps update rather than duplicate. */
  uid: string;
  kind: "listing_deadline" | "own_deadline";
  date: string;
  title: string;
  organization: string;
  slug: string;
};

/** True while the student still has something to do before applying. */
export function stillToApply(status: SavedOpportunityStatus): boolean {
  return !SAVED_DONE_STATUSES.includes(status);
}

/**
 * Upcoming dates for saved opportunities the student has not applied to or set aside: the
 * listing's published fixed deadline (today or later) and the student's own target date.
 * Unpublished listings contribute nothing.
 */
export function trackedDates(rows: TrackedSaved[], today: string): TrackedDate[] {
  const out: TrackedDate[] = [];
  for (const r of rows) {
    const l = r.listing;
    if (!l || !stillToApply(r.status)) continue;
    if (l.deadlineKind === "fixed" && l.deadline && l.deadline >= today)
      out.push({
        uid: `saved-opportunity-${r.id}-deadline`,
        kind: "listing_deadline",
        date: l.deadline,
        title: l.title,
        organization: l.organization,
        slug: l.slug,
      });
    if (r.ownDeadline && r.ownDeadline >= today)
      out.push({
        uid: `saved-opportunity-${r.id}-own`,
        kind: "own_deadline",
        date: r.ownDeadline,
        title: l.title,
        organization: l.organization,
        slug: l.slug,
      });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.uid.localeCompare(b.uid));
}

/** The date to sort a saved item by: its nearest upcoming tracked date, else null. */
export function nextTrackedDate(r: TrackedSaved, today: string): string | null {
  return trackedDates([r], today)[0]?.date ?? null;
}

/** How many saved items are in each status (every status present, zero when none). */
export function statusCounts(rows: { status: SavedOpportunityStatus }[]) {
  const counts = Object.fromEntries(SAVED_STATUSES.map((s) => [s, 0])) as Record<
    SavedOpportunityStatus,
    number
  >;
  for (const r of rows) counts[r.status]++;
  return counts;
}

/**
 * Saved items in the order the page shows them: items with an upcoming date first (nearest
 * first), then items still to apply to, then the rest; most recently updated breaks ties.
 */
export function sortTracked<T extends TrackedSaved & { updatedAt: Date }>(
  rows: T[],
  today: string,
): T[] {
  const rank = (r: T) => {
    if (nextTrackedDate(r, today)) return 0;
    return stillToApply(r.status) ? 1 : 2;
  };
  return [...rows].sort((a, b) => {
    const d = rank(a) - rank(b);
    if (d) return d;
    const da = nextTrackedDate(a, today) ?? "";
    const db = nextTrackedDate(b, today) ?? "";
    if (da !== db) return da.localeCompare(db);
    return b.updatedAt.getTime() - a.updatedAt.getTime();
  });
}
