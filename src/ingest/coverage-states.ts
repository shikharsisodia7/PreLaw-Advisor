import { and, eq, isNull } from "drizzle-orm";
import { COVERAGE_STATES, schoolCoverageStates, type CoverageState } from "@/db/schema";
import type { Database } from "@/lib/db/client";
import type { RunContext } from "./store";

/**
 * Coverage dimensions that carry an explicit state. Quantitative ABA dimensions derive their
 * state from the fact tables; these are the ones where "no value" needs an explanation.
 */
export const STATE_DIMENSIONS = [
  "applicationRequirements",
  "applicationDeadline",
  "testPolicy",
  "essays",
  "recommendations",
  "programOfferings",
  "practiceAreaMapping",
] as const;
export type StateDimension = (typeof STATE_DIMENSIONS)[number];

/** Dimensions recorded per application cycle. */
export const CYCLE_DIMENSIONS: ReadonlySet<string> = new Set([
  "applicationRequirements",
  "applicationDeadline",
  "testPolicy",
  "essays",
  "recommendations",
]);

/** A state that settles the question: the value exists, or its absence is explained. */
export const RESOLVED_STATES: ReadonlySet<CoverageState> = new Set([
  "verified_present",
  "verified_not_published",
  "verified_not_applicable",
  "verified_rolling_no_fixed_deadline",
  "verified_source_unavailable",
]);

export function isCoverageState(v: string): v is CoverageState {
  return (COVERAGE_STATES as readonly string[]).includes(v);
}

export function isResolved(state: string | null | undefined): boolean {
  return !!state && RESOLVED_STATES.has(state as CoverageState);
}

export const COVERAGE_STATE_LABELS: Record<CoverageState, string> = {
  verified_present: "Verified",
  verified_not_published: "Not published by the school",
  verified_not_applicable: "Not applicable",
  verified_rolling_no_fixed_deadline: "Rolling admission, no fixed deadline",
  verified_source_unavailable: "No official source exists",
  retrieval_blocked: "Retrieval blocked",
  pending_review: "Awaiting review",
  parse_failed: "Could not be read",
  stale: "Out of date",
};

export type SetStateArgs = {
  lawSchoolId: string;
  cycleId?: string | null;
  dimension: StateDimension;
  state: CoverageState;
  reason: string;
  sourceUrl?: string | null;
  snapshotId?: string | null;
  /** Who decided. Defaults to the running job. */
  determinedBy?: string;
  /**
   * Leave a resolved state alone unless the new state is resolved too. Crawls pass this so a
   * blocked or empty fetch never erases what a reviewer or an earlier run established.
   */
  keepVerified?: boolean;
};

/**
 * Decide whether `next` may replace `current`. Pure, so the precedence rules are tested
 * without a database:
 *  - a reviewer's decision is never overwritten by ingestion, except by verified data;
 *  - with `keepVerified`, an unresolved state never replaces a resolved one.
 */
export function shouldReplaceState(
  current: { state: string; determinedBy: string } | null,
  next: { state: CoverageState; determinedBy: string; keepVerified?: boolean },
): boolean {
  if (!current) return true;
  const currentByReviewer = !current.determinedBy.startsWith("ingestion:");
  const nextByReviewer = !next.determinedBy.startsWith("ingestion:");
  if (currentByReviewer && !nextByReviewer && next.state !== "verified_present") return false;
  if (next.keepVerified && isResolved(current.state) && !isResolved(next.state)) return false;
  return true;
}

export async function setCoverageStateDb(
  db: Database,
  a: SetStateArgs & { determinedBy: string; runId?: string | null },
): Promise<boolean> {
  const cycleId = a.cycleId ?? null;
  const where = and(
    eq(schoolCoverageStates.lawSchoolId, a.lawSchoolId),
    eq(schoolCoverageStates.dimension, a.dimension),
    cycleId ? eq(schoolCoverageStates.cycleId, cycleId) : isNull(schoolCoverageStates.cycleId),
  );
  const existing = (await db.select().from(schoolCoverageStates).where(where).limit(1))[0] ?? null;
  if (!shouldReplaceState(existing, a)) return false;
  const now = new Date();
  const values = {
    state: a.state,
    reason: a.reason.slice(0, 1000),
    sourceUrl: a.sourceUrl ?? null,
    snapshotId: a.snapshotId ?? null,
    runId: a.runId ?? null,
    determinedBy: a.determinedBy,
    determinedAt: now,
    updatedAt: now,
  };
  if (existing)
    await db
      .update(schoolCoverageStates)
      .set(values)
      .where(eq(schoolCoverageStates.id, existing.id));
  else
    await db
      .insert(schoolCoverageStates)
      .values({ lawSchoolId: a.lawSchoolId, cycleId, dimension: a.dimension, ...values });
  return true;
}

export async function setCoverageState(ctx: RunContext, a: SetStateArgs): Promise<boolean> {
  if (ctx.dryRun) return false;
  return setCoverageStateDb(ctx.db, {
    ...a,
    determinedBy: a.determinedBy ?? `ingestion:${ctx.job}`,
    runId: ctx.runId,
  });
}
