import type { SavedScholarshipStatus } from "@/db/schema/scholarships";

/**
 * Outside scholarships a student saved, grouped for financial planning. Only rows the student
 * marked "awarded" are money they reported winning, and only the amount they typed is summed;
 * everything else is an application in progress, never aid.
 */
export type TrackedScholarship = {
  id: string;
  status: SavedScholarshipStatus;
  awardAmountUsd: number | null;
  name: string;
};

export type TrackingSummary<T extends TrackedScholarship> = {
  awarded: T[];
  /** Sum of the amounts the student entered on awarded rows. */
  awardedTotal: number;
  /** Awarded rows with no amount entered (not counted in the total). */
  awardedWithoutAmount: number;
  /** Interested, preparing or submitted: applications, not aid. */
  inProgress: T[];
  notAwarded: number;
};

const IN_PROGRESS: ReadonlySet<SavedScholarshipStatus> = new Set([
  "interested",
  "preparing",
  "submitted",
]);

export function scholarshipTracking<T extends TrackedScholarship>(
  rows: readonly T[],
): TrackingSummary<T> {
  const awarded = rows.filter((r) => r.status === "awarded");
  return {
    awarded,
    awardedTotal: awarded.reduce((s, r) => s + (r.awardAmountUsd ?? 0), 0),
    awardedWithoutAmount: awarded.filter((r) => r.awardAmountUsd === null).length,
    inProgress: rows.filter((r) => IN_PROGRESS.has(r.status)),
    notAwarded: rows.filter((r) => r.status === "not_awarded").length,
  };
}
