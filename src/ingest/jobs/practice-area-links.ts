import { and, eq, sql } from "drizzle-orm";
import { lawSchools, programPracticeAreaLinks, programs } from "@/db/schema";
import { EVIDENCE_KINDS, matchAreas } from "@/lib/taxonomy/area-match";
import { setCoverageState } from "../coverage-states";
import { applyRecord, type RunContext } from "../store";
import type { CheckResult } from "../validate";
import { loadAreaIds } from "./taxonomy";

export const PARSER_VERSION_AREA_LINKS = "area-keyword-v1";

export type AreaLinksOptions = { school?: string; area?: string };

/** A keyword match is a lead for a reviewer. It is never published on its own. */
const REVIEW: CheckResult = {
  rule: "keyword_match_requires_admin_review",
  passed: false,
  message: "Proposed from the wording of a program name",
};

type AreaLinkStats = {
  programs: number;
  proposed: number;
  schools: number;
  byArea: Record<string, number>;
};
type VerifiedProgram = {
  id: string;
  lawSchoolId: string;
  slug: string;
  kind: string;
  name: string;
  sourceUrl: string | null;
  snapshotId: string | null;
};

/** Propose a link for every area of law the program's name matches, one at a time. */
async function proposeAreaLinks(
  ctx: RunContext,
  p: VerifiedProgram,
  areaIds: Map<string, string>,
  onlyArea: string | undefined,
  stats: AreaLinkStats,
) {
  for (const m of matchAreas(p.name, p.kind)) {
    if (onlyArea && m.slug !== onlyArea) continue;
    const areaId = areaIds.get(m.slug);
    if (!areaId) continue;
    const res = await applyRecord(ctx, {
      table: programPracticeAreaLinks,
      tableName: "program_practice_area_links",
      key: { programId: p.id, practiceAreaId: areaId },
      values: {
        lawSchoolId: p.lawSchoolId,
        matchMethod: "keyword",
        matchedTerm: m.term,
        sourceUrl: p.sourceUrl,
      },
      lawSchoolId: p.lawSchoolId,
      snapshotId: p.snapshotId,
      parserVersion: PARSER_VERSION_AREA_LINKS,
      checks: [REVIEW],
      confidence: m.confidence,
      evidence: `“${p.name}” (${p.kind}) → ${m.slug}, matched on “${m.term}”`,
    });
    if (res.action === "pending") {
      stats.proposed++;
      stats.byArea[m.slug] = (stats.byArea[m.slug] ?? 0) + 1;
    }
  }
}

/**
 * Propose links between VERIFIED programs and areas of law. Programs still awaiting review
 * are skipped: evidence must rest on a program that is itself published.
 */
export async function runAreaLinksJob(ctx: RunContext, opts: AreaLinksOptions = {}) {
  const areaIds = await loadAreaIds(ctx.db);
  if (opts.area && !areaIds.has(opts.area)) throw new Error(`Unknown area "${opts.area}"`);
  const rows = await ctx.db
    .select({
      id: programs.id,
      lawSchoolId: programs.lawSchoolId,
      slug: lawSchools.slug,
      kind: programs.kind,
      name: programs.name,
      sourceUrl: programs.sourceUrl,
      snapshotId: programs.snapshotId,
    })
    .from(programs)
    .innerJoin(lawSchools, eq(lawSchools.id, programs.lawSchoolId))
    .where(and(eq(programs.verificationStatus, "verified"), eq(programs.status, "active")));

  const stats = { programs: 0, proposed: 0, schools: 0, byArea: {} as Record<string, number> };
  const schools = new Set<string>();
  for (const p of rows) {
    if (opts.school && !p.slug.includes(opts.school)) continue;
    if (!EVIDENCE_KINDS.has(p.kind)) continue;
    stats.programs++;
    schools.add(p.lawSchoolId);
    await proposeAreaLinks(ctx, p, areaIds, opts.area, stats);
  }
  stats.schools = schools.size;
  await refreshProgramStates(ctx);
  await refreshAreaMappingStates(ctx);
  return stats;
}

/**
 * Bring each school's program state in line with what review decided. The crawl leaves a
 * school at "awaiting review"; once its queue is empty the state is "verified" when programs
 * were published, and "could not be read" when every name read was rejected.
 */
export async function refreshProgramStates(ctx: RunContext) {
  const rows = await ctx.db.execute<{
    id: string;
    website_url: string | null;
    verified: number;
    pending: number;
    state: string | null;
  }>(sql`
    select s.id, s.website_url,
      (select count(*)::int from programs p where p.law_school_id = s.id and p.verification_status = 'verified' and p.status = 'active') as verified,
      (select count(*)::int from candidate_changes c where c.law_school_id = s.id and c.entity_table = 'programs' and c.status = 'pending') as pending,
      (select cs.state from school_coverage_states cs where cs.law_school_id = s.id and cs.dimension = 'programOfferings' and cs.cycle_id is null) as state
    from law_schools s where s.directory_status = 'active'`);
  for (const r of rows.rows) {
    if (r.pending > 0) continue;
    if (r.verified > 0) {
      await setCoverageState(ctx, {
        lawSchoolId: r.id,
        dimension: "programOfferings",
        state: "verified_present",
        reason: `${r.verified} program(s) read from the school's own site and reviewed.`,
        sourceUrl: r.website_url,
      });
    } else if (r.state === "pending_review") {
      await setCoverageState(ctx, {
        lawSchoolId: r.id,
        dimension: "programOfferings",
        state: "parse_failed",
        reason:
          "Official pages were retrieved, but none of the names read from them was a specific program.",
        sourceUrl: r.website_url,
      });
    }
  }
}

/**
 * Record, per school, where its area mapping stands. A school whose verified programs match
 * no area is "not published", which is an answer, not a gap.
 */
export async function refreshAreaMappingStates(ctx: RunContext) {
  const rows = await ctx.db.execute<{
    id: string;
    verified_programs: number;
    verified_links: number;
    pending_links: number;
    pending_programs: number;
    program_state: string | null;
    program_reason: string | null;
  }>(sql`
    select s.id,
      (select count(*)::int from programs p where p.law_school_id = s.id and p.verification_status = 'verified' and p.status = 'active') as verified_programs,
      (select count(*)::int from program_practice_area_links l where l.law_school_id = s.id and l.verification_status = 'verified') as verified_links,
      (select count(*)::int from candidate_changes c where c.law_school_id = s.id and c.entity_table = 'program_practice_area_links' and c.status = 'pending') as pending_links,
      (select count(*)::int from candidate_changes c where c.law_school_id = s.id and c.entity_table = 'programs' and c.status = 'pending') as pending_programs,
      cs.state as program_state, cs.reason as program_reason
    from law_schools s
    left join school_coverage_states cs on cs.law_school_id = s.id
      and cs.dimension = 'programOfferings' and cs.cycle_id is null
    where s.directory_status = 'active'`);
  for (const r of rows.rows) {
    if (r.pending_links > 0 || r.pending_programs > 0) {
      await setCoverageState(ctx, {
        lawSchoolId: r.id,
        dimension: "practiceAreaMapping",
        state: "pending_review",
        reason: `${r.pending_links} proposed area link(s) and ${r.pending_programs} program(s) await review.`,
      });
    } else if (r.verified_links > 0) {
      await setCoverageState(ctx, {
        lawSchoolId: r.id,
        dimension: "practiceAreaMapping",
        state: "verified_present",
        reason: `${r.verified_links} verified link(s) between the school's programs and areas of law.`,
      });
    } else if (r.verified_programs > 0) {
      await setCoverageState(ctx, {
        lawSchoolId: r.id,
        dimension: "practiceAreaMapping",
        state: "verified_not_published",
        reason: `The school's ${r.verified_programs} verified program(s) name no area of law in the catalog.`,
      });
    } else if (r.program_state === "retrieval_blocked" || r.program_state === "parse_failed") {
      // With no verified programs the mapping cannot be assessed. It carries the reason the
      // programs could not be read, and stays unresolved: a blocked site is not evidence.
      await setCoverageState(ctx, {
        lawSchoolId: r.id,
        dimension: "practiceAreaMapping",
        state: r.program_state,
        reason: `No verified programs to link to areas of law. ${r.program_reason ?? ""}`.trim(),
      });
    }
  }
}
