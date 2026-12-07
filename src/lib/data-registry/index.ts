/** Evidence hierarchy for data sources (migration 0019). Lower number = higher authority. */
export const AUTHORITY_LEVELS: Record<number, string> = {
  1: "Official law school page",
  2: "LSAC publication",
  3: "ABA publication",
  4: "NCBE publication",
  5: "Other official government source",
  6: "State bar authority",
  7: "Authorized institutional publication",
  8: "Labeled secondary source",
};

export function authorityLabel(level: number): string {
  return AUTHORITY_LEVELS[level] ?? "Unclassified";
}

/**
 * Whether a value from `incoming` may replace one that came from `existing` without review.
 * Equal or higher authority (lower or equal number) may; lower authority may not.
 */
export function mayReplaceWithoutReview(existingLevel: number, incomingLevel: number): boolean {
  return incomingLevel <= existingLevel;
}

export type Freshness = "never_retrieved" | "no_schedule" | "current" | "due" | "overdue";

/**
 * How current a source is relative to its verification frequency. "due" covers the last 10%
 * of the interval; "overdue" is past it. Times are compared as instants (not calendar dates).
 */
export function sourceFreshness(
  lastRetrievedAt: Date | null,
  frequencyDays: number | null,
  now: Date = new Date(),
): { state: Freshness; ageDays: number | null } {
  if (!lastRetrievedAt) return { state: "never_retrieved", ageDays: null };
  const ageDays = Math.max(0, Math.floor((now.getTime() - lastRetrievedAt.getTime()) / 86_400_000));
  if (!frequencyDays) return { state: "no_schedule", ageDays };
  if (ageDays > frequencyDays) return { state: "overdue", ageDays };
  if (ageDays >= Math.floor(frequencyDays * 0.9)) return { state: "due", ageDays };
  return { state: "current", ageDays };
}

export const FRESHNESS_LABELS: Record<Freshness, string> = {
  never_retrieved: "Never retrieved",
  no_schedule: "No schedule set",
  current: "Current",
  due: "Re-verification due soon",
  overdue: "Overdue for re-verification",
};
