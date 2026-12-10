import { sql } from "drizzle-orm";
import type { CoverageState } from "@/db/schema";
import { setCoverageState, type StateDimension } from "../coverage-states";
import type { RunContext } from "../store";

export type CrawlOutcome = "blocked" | "unreachable" | "no_findings" | "findings";

export type AdmissionsFacts = {
  accreditationStatus: string;
  hasWebsite: boolean;
  verified: boolean;
  pending: boolean;
  /** Deadline dimension only: a verified statement that admission is rolling. */
  rollingVerified?: boolean;
  outcome: CrawlOutcome | null;
};

/**
 * The coverage state of one admissions dimension for one school, or null when nothing is
 * known yet. Pure, so every branch is tested without a database.
 *
 * A value is never invented to reach a state: a school with rolling admission and no
 * published deadline resolves to "rolling, no fixed deadline", not to a date.
 */
export function resolveAdmissionsState(
  dimension: StateDimension,
  f: AdmissionsFacts,
): { state: CoverageState; reason: string } | null {
  if (f.verified)
    return { state: "verified_present", reason: "Verified against the school's official page." };
  if (dimension === "applicationDeadline" && f.rollingVerified)
    return {
      state: "verified_rolling_no_fixed_deadline",
      reason:
        "The school states that it admits on a rolling basis and no fixed application deadline has been verified.",
    };
  if (f.accreditationStatus === "aba_teach_out")
    return {
      state: "verified_not_applicable",
      reason:
        "The ABA Council list shows this school on a teach-out plan, so it is not admitting a new J.D. class.",
    };
  if (f.pending)
    return {
      state: "pending_review",
      reason: "Values were read from the school's site and await review.",
    };
  if (!f.hasWebsite)
    return {
      state: "verified_source_unavailable",
      reason: "No official website is published for this school by the ABA.",
    };
  if (f.outcome === "blocked" || f.outcome === "unreachable")
    return {
      state: "retrieval_blocked",
      reason:
        f.outcome === "blocked"
          ? "The school's site refused automated retrieval."
          : "The school's site could not be reached.",
    };
  if (f.outcome === "no_findings" || f.outcome === "findings")
    return {
      state: "parse_failed",
      reason:
        "Official admissions pages were retrieved, but this item could not be read from them.",
    };
  return null;
}

const TABLE_FOR: Record<string, string> = {
  applicationRequirements: "admissions_requirements",
  applicationDeadline: "application_deadlines",
  testPolicy: "test_policies",
  essays: "essay_prompts",
  recommendations: "recommendation_requirements",
};

type Row = {
  id: string;
  accreditation_status: string;
  website_url: string | null;
  v_req: boolean;
  v_deadline: boolean;
  v_test: boolean;
  v_essay: boolean;
  v_rec: boolean;
  rolling: boolean;
  p_req: boolean;
  p_deadline: boolean;
  p_test: boolean;
  p_essay: boolean;
  p_rec: boolean;
  any_success: boolean;
  any_error: string | null;
};

/** The crawl outcome recorded on a school's targets when this run did not crawl it. */
function storedOutcome(r: Row): CrawlOutcome | null {
  if (r.any_success) return "no_findings";
  if (!r.any_error) return null;
  return /robots|40[136]|429|503/.test(r.any_error) ? "blocked" : "unreachable";
}

/** Write the state of every admissions dimension for every active school and the cycle. */
export async function refreshAdmissionsStates(
  ctx: RunContext,
  cycle: { id: string; label: string },
  outcomes: Map<string, CrawlOutcome> = new Map(),
) {
  const pending = (table: string) => sql`exists(select 1 from candidate_changes c
    where c.law_school_id = s.id and c.entity_table = ${table} and c.status = 'pending'
      and c.entity_key->>'cycleId' = ${cycle.id})`;
  const rows = await ctx.db.execute<Row>(sql`
    select s.id, s.accreditation_status, s.website_url,
      exists(select 1 from admissions_requirements r where r.law_school_id = s.id and r.cycle_id = ${cycle.id} and r.verification_status = 'verified') as v_req,
      exists(select 1 from application_deadlines d where d.law_school_id = s.id and d.cycle_id = ${cycle.id} and d.verification_status = 'verified' and d.kind in ('regular','priority','final')) as v_deadline,
      exists(select 1 from test_policies t where t.law_school_id = s.id and t.cycle_id = ${cycle.id} and t.verification_status = 'verified') as v_test,
      exists(select 1 from essay_prompts e where e.law_school_id = s.id and e.cycle_id = ${cycle.id} and e.verification_status = 'verified') as v_essay,
      exists(select 1 from recommendation_requirements q where q.law_school_id = s.id and q.cycle_id = ${cycle.id} and q.verification_status = 'verified') as v_rec,
      exists(select 1 from admissions_requirements r where r.law_school_id = s.id and r.cycle_id = ${cycle.id} and r.verification_status = 'verified' and r.rolling_admissions = true) as rolling,
      ${pending("admissions_requirements")} as p_req,
      ${pending("application_deadlines")} as p_deadline,
      ${pending("test_policies")} as p_test,
      ${pending("essay_prompts")} as p_essay,
      ${pending("recommendation_requirements")} as p_rec,
      exists(select 1 from crawl_targets ct where ct.law_school_id = s.id and ct.last_success_at is not null) as any_success,
      (select ct.last_error from crawl_targets ct where ct.law_school_id = s.id and ct.last_error is not null order by ct.last_fetched_at desc nulls last limit 1) as any_error
    from law_schools s where s.directory_status = 'active'`);

  const tally: Record<string, Record<string, number>> = {};
  for (const r of rows.rows) {
    const outcome: CrawlOutcome | null = outcomes.get(r.id) ?? storedOutcome(r);
    const dims: [StateDimension, boolean, boolean][] = [
      ["applicationRequirements", r.v_req, r.p_req],
      ["applicationDeadline", r.v_deadline, r.p_deadline],
      ["testPolicy", r.v_test, r.p_test],
      ["essays", r.v_essay, r.p_essay],
      ["recommendations", r.v_rec, r.p_rec],
    ];
    for (const [dimension, verified, isPending] of dims) {
      const res = resolveAdmissionsState(dimension, {
        accreditationStatus: r.accreditation_status,
        hasWebsite: !!r.website_url,
        verified,
        pending: isPending,
        rollingVerified: r.rolling,
        outcome,
      });
      if (!res) continue;
      await setCoverageState(ctx, {
        lawSchoolId: r.id,
        cycleId: cycle.id,
        dimension,
        state: res.state,
        reason: res.reason,
        sourceUrl: r.website_url,
        keepVerified: true,
      });
      const counts = tally[dimension] ?? {};
      tally[dimension] = counts;
      counts[res.state] = (counts[res.state] ?? 0) + 1;
    }
  }
  return tally;
}

export { TABLE_FOR as ADMISSIONS_DIMENSION_TABLES };
