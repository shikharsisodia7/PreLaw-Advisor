import fs from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { CoverageState } from "@/db/schema";
import type { Database } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { COVERAGE_STATE_LABELS, isResolved } from "./coverage-states";

/*
 * Coverage report.
 *
 * Every dimension is reported two ways:
 *   value coverage     the share of schools with a verified value
 *   resolved coverage  the share with a verified value OR a verified explanation of why
 *                      there is none (not applicable, not published, rolling admission …)
 *
 * The aim is near-zero UNRESOLVED schools, not 100% populated fields. A provisionally
 * approved school with no graduating class has no employment data to collect, and saying so
 * is complete coverage.
 */

export const COVERAGE_GROUPS = {
  aba: {
    label: "ABA quantitative data",
    dimensions: [
      "schoolBasics",
      "accreditation",
      "current509",
      "historical509",
      "employment",
      "barPassage",
      "costData",
      "demographics",
      "verifiedSources",
    ],
  },
  admissions: {
    label: "Admissions cycle",
    dimensions: [
      "currentAdmissionsRequirements",
      "currentApplicationDeadline",
      "testPolicy",
      "essays",
      "recommendations",
    ],
  },
  programs: {
    label: "Programs",
    dimensions: ["jdFormats", "programOfferings"],
  },
  taxonomy: {
    label: "Taxonomy",
    dimensions: ["practiceAreaMapping"],
  },
} as const;

export const COVERAGE_DIMENSIONS = [
  "schoolBasics",
  "accreditation",
  "current509",
  "historical509",
  "employment",
  "barPassage",
  "costData",
  "demographics",
  "verifiedSources",
  "currentAdmissionsRequirements",
  "currentApplicationDeadline",
  "testPolicy",
  "essays",
  "recommendations",
  "jdFormats",
  "programOfferings",
  "practiceAreaMapping",
] as const;

export type CoverageDimension = (typeof COVERAGE_DIMENSIONS)[number];

export const DIMENSION_LABELS: Record<CoverageDimension, string> = {
  schoolBasics: "School basics (name, city, state, website)",
  accreditation: "Current ABA accreditation status",
  current509: "Current Standard 509 admissions statistics",
  historical509: "Historical 509 (≥ 2 report years)",
  employment: "Latest employment outcomes",
  barPassage: "Latest bar-passage outcomes",
  costData: "Current tuition / cost data",
  demographics: "Current J.D. enrollment by race, ethnicity and gender",
  verifiedSources: "Identity + latest facts traceable to verified sources",
  currentAdmissionsRequirements: "Current-cycle admissions requirements",
  currentApplicationDeadline: "Current-cycle application deadline",
  testPolicy: "Current-cycle testing policy",
  essays: "Current-cycle essays and statements",
  recommendations: "Current-cycle recommendation letters",
  jdFormats: "J.D. formats (ABA lists)",
  programOfferings: "Program offerings (school site)",
  practiceAreaMapping: "Area-of-law mapping",
};

/** Dimensions whose state is stored in school_coverage_states under another name. */
const STATE_KEY: Partial<Record<CoverageDimension, string>> = {
  currentAdmissionsRequirements: "applicationRequirements",
  currentApplicationDeadline: "applicationDeadline",
  testPolicy: "testPolicy",
  essays: "essays",
  recommendations: "recommendations",
  programOfferings: "programOfferings",
  practiceAreaMapping: "practiceAreaMapping",
};

export type DimensionState = CoverageState | "unresolved";

/**
 * Where a school's coverage state came from, when it is stored in school_coverage_states (the
 * school's own site, crawled or read by a reviewer). Dimensions derived from ABA data have none.
 */
export type CoverageEvidence = {
  storedState: CoverageState;
  sourceUrl: string | null;
  snapshotId: string | null;
  runId: string | null;
  determinedBy: string;
  /** ISO timestamp. */
  determinedAt: string;
};

/** One school and dimension that is neither present nor explained, and why. */
export type UnresolvedCoverage = {
  slug: string;
  name: string;
  dimension: CoverageDimension;
  state: DimensionState;
  reason: string;
  /** "stored": a row in school_coverage_states; "derived": computed from the data itself. */
  basis: "stored" | "derived";
} & Partial<Omit<CoverageEvidence, "storedState">> & { storedState?: CoverageState };

export type SchoolCoverage = {
  slug: string;
  name: string;
  state: string | null;
  accreditationStatus: string;
  states: Record<CoverageDimension, DimensionState>;
  reasons: Partial<Record<CoverageDimension, string>>;
  evidence: Partial<Record<CoverageDimension, CoverageEvidence>>;
} & Record<CoverageDimension, boolean>;

export type ProgramKindCoverage = { kind: string; schools: number; programs: number };

export type CoverageReport = {
  generatedAt: string;
  cycle: string;
  latestYears: {
    aba509: number | null;
    employment: number | null;
    bar: number | null;
    tuitionAcademicYear: string | null;
  };
  schoolCount: number;
  byStatus: Record<string, number>;
  /** Value coverage: share of schools with a verified value. */
  percentages: Record<CoverageDimension, number>;
  /** Resolved coverage: verified value or verified explanation. */
  resolved: Record<CoverageDimension, number>;
  stateCounts: Record<CoverageDimension, Record<string, number>>;
  unresolved: UnresolvedCoverage[];
  programKinds: ProgramKindCoverage[];
  taxonomy: {
    practiceAreas: number;
    subareas: number;
    areaAliases: number;
    verifiedAreaLinks: number;
    schoolsWithAreaLinks: number;
    cipCodes: number;
    cipPrograms: number;
    cipVersion: string | null;
    verifiedPrograms: number;
  };
  schools: SchoolCoverage[];
  complete: boolean;
  summaryText: string;
};

type Row = {
  id: string;
  slug: string;
  name: string;
  state: string | null;
  city: string | null;
  website_url: string | null;
  accreditation_status: string;
  approval_year: number | null;
  aba_school_code: number | null;
  identity_snapshot_id: string | null;
  list_snapshot_id: string | null;
  offers_part_time: boolean | null;
  offers_distance_jd: boolean | null;
  has_current_509: boolean;
  years_509: number;
  has_employment: boolean;
  has_bar: boolean;
  has_requirements: boolean;
  has_deadline: boolean;
  has_test: boolean;
  has_essay: boolean;
  has_rec: boolean;
  has_cost: boolean;
  has_demographics: boolean;
  unverified_latest: boolean;
  programs: number;
  area_links: number;
};

export type AbaFacts = {
  accreditationStatus: string;
  approvalYear: number | null;
  hasAbaCode: boolean;
  present: boolean;
};

/**
 * Why an ABA dataset is absent for a school, when the absence is explained by the school's
 * status. `firstYearWithData` is the first report year in which a school approved in
 * `approvalYear` could appear in the dataset at all. Pure, and tested.
 */
export function resolveAbaState(
  f: AbaFacts,
  latestYear: number | null,
  lagYears: number,
  what: string,
): { state: DimensionState; reason: string } {
  if (f.present) return { state: "verified_present", reason: "" };
  if (f.accreditationStatus === "aba_teach_out")
    return {
      state: "verified_not_applicable",
      reason: `On a teach-out plan per the ABA Council list; the school no longer files ${what}.`,
    };
  if (!f.hasAbaCode)
    return {
      state: "verified_not_applicable",
      reason: `Newly approved; the school has not yet filed ${what} with the ABA.`,
    };
  if (latestYear !== null && f.approvalYear !== null && f.approvalYear + lagYears > latestYear)
    return {
      state: "verified_not_applicable",
      reason: `Approved in ${f.approvalYear}; ${what} for ${latestYear} cannot exist yet.`,
    };
  return { state: "unresolved", reason: `No verified ${what} for the latest year.` };
}

type LatestYears = { y509: number | null; yemp: number | null; ybar: number | null };
type SetState = (
  d: CoverageDimension,
  v: { state: DimensionState; reason: string },
  evidence?: CoverageEvidence,
) => void;

/** States of the dimensions read from ABA data and the Council lists. */
function setAbaStates(r: Row, latest: LatestYears, set: SetState) {
  const facts = (present: boolean): AbaFacts => ({
    accreditationStatus: r.accreditation_status,
    approvalYear: r.approval_year,
    hasAbaCode: r.aba_school_code !== null,
    present,
  });
  const basics = !!(r.name && r.city && r.state && r.website_url);
  set("schoolBasics", {
    state: basics ? "verified_present" : "unresolved",
    reason: basics
      ? ""
      : `Missing ${[!r.city && "city", !r.state && "state", !r.website_url && "website"].filter(Boolean).join(", ")}.`,
  });
  set("accreditation", {
    state: r.list_snapshot_id ? "verified_present" : "unresolved",
    reason: r.list_snapshot_id ? "" : "Not matched to the current ABA Council list.",
  });
  const stillFiling = r.accreditation_status !== "aba_teach_out";
  set(
    "current509",
    resolveAbaState(facts(r.has_current_509), latest.y509, 0, "a Standard 509 report"),
  );
  set(
    "historical509",
    r.years_509 >= 2 || (!stillFiling && r.years_509 >= 1)
      ? { state: "verified_present", reason: "" }
      : resolveAbaState(facts(false), latest.y509, 1, "a second Standard 509 report"),
  );
  // A school's first graduating class is three years after its first entering class.
  set(
    "employment",
    resolveAbaState(facts(r.has_employment), latest.yemp, 3, "employment outcomes"),
  );
  set("barPassage", resolveAbaState(facts(r.has_bar), latest.ybar, 4, "bar passage outcomes"));
  set("costData", resolveAbaState(facts(r.has_cost), latest.y509, 0, "tuition data"));
  set(
    "demographics",
    resolveAbaState(facts(r.has_demographics), latest.y509, 0, "enrollment demographics"),
  );
  const traceable = !!r.identity_snapshot_id && r.has_current_509 && !r.unverified_latest;
  set(
    "verifiedSources",
    traceable
      ? { state: "verified_present", reason: "" }
      : resolveAbaState(facts(false), latest.y509, 0, "a Standard 509 report"),
  );
  const formats = r.offers_part_time !== null && r.offers_distance_jd !== null;
  set("jdFormats", {
    state: formats ? "verified_present" : "unresolved",
    reason: formats ? "" : "Not yet matched to the ABA part-time and distance-education lists.",
  });
}

type StoredState = { state: CoverageState; reason: string; evidence: CoverageEvidence };

const dayOf = (iso: string) => iso.slice(0, 10);

/** States of the dimensions read from the school's own site (crawled, then reviewed). */
function setCrawledStates(
  r: Row,
  storedBy: Map<string, StoredState>,
  set: SetState,
  cycleLabel: string,
) {
  const valuePresent: Partial<Record<CoverageDimension, boolean>> = {
    currentAdmissionsRequirements: r.has_requirements,
    currentApplicationDeadline: r.has_deadline,
    testPolicy: r.has_test,
    essays: r.has_essay,
    recommendations: r.has_rec,
    programOfferings: r.programs > 0,
    practiceAreaMapping: r.area_links > 0,
  };
  for (const d of Object.keys(STATE_KEY) as CoverageDimension[]) {
    const s = storedBy.get(`${r.id}|${STATE_KEY[d]}`);
    if (valuePresent[d])
      set(d, { state: "verified_present", reason: s?.reason ?? "" }, s?.evidence);
    else if (s && s.state !== "verified_present") set(d, s, s.evidence);
    else if (s)
      // The stored state says a value was found, but no verified value is published now (for
      // example the candidate was rejected, or is still waiting for review).
      set(
        d,
        {
          state: "unresolved",
          reason: `Recorded as present by ${s.evidence.determinedBy} on ${dayOf(s.evidence.determinedAt)}, but no verified value is published for the ${cycleLabel} cycle.`,
        },
        s.evidence,
      );
    else
      set(d, {
        state: "unresolved",
        reason: `No verified value, and no check of the school's own site has recorded a result for the ${cycleLabel} cycle.`,
      });
  }
}

export async function buildCoverageReport(db: Database): Promise<CoverageReport> {
  const cycle = currentCycle();
  const latest = (
    await db.execute<{
      y509: number | null;
      yemp: number | null;
      ybar: number | null;
      ay: string | null;
    }>(sql`
      select
        (select max(report_year) from admissions_statistics where verification_status = 'verified') as y509,
        (select max(report_year) from employment_reports where verification_status = 'verified') as yemp,
        (select max(report_year) from bar_passage_reports where verification_status = 'verified') as ybar,
        (select max(academic_year) from tuition_costs where verification_status = 'verified') as ay`)
  ).rows[0]!;

  const verifiedIn = (
    table: string,
    extra = sql``,
  ) => sql`exists(select 1 from ${sql.identifier(table)} t
    join admissions_cycles c on c.id = t.cycle_id
    where t.law_school_id = s.id and c.label = ${cycle.label} and t.verification_status = 'verified' ${extra})`;

  const rows = (
    await db.execute<Row>(sql`
      select s.id, s.slug, s.name, s.state, s.city, s.website_url, s.accreditation_status,
        s.approval_year, s.aba_school_code, s.identity_snapshot_id, s.list_snapshot_id,
        s.offers_part_time, s.offers_distance_jd,
        exists(select 1 from admissions_statistics a where a.law_school_id = s.id and a.report_year = ${latest.y509} and a.cohort = 'all' and a.verification_status = 'verified') as has_current_509,
        (select count(distinct report_year)::int from admissions_statistics a where a.law_school_id = s.id and a.verification_status = 'verified') as years_509,
        exists(select 1 from employment_reports e where e.law_school_id = s.id and e.report_year = ${latest.yemp} and e.verification_status = 'verified') as has_employment,
        exists(select 1 from bar_passage_reports b where b.law_school_id = s.id and b.report_year = ${latest.ybar} and b.verification_status = 'verified') as has_bar,
        ${verifiedIn("admissions_requirements")} as has_requirements,
        ${verifiedIn("application_deadlines", sql`and t.kind in ('regular','priority','final')`)} as has_deadline,
        ${verifiedIn("test_policies")} as has_test,
        ${verifiedIn("essay_prompts")} as has_essay,
        ${verifiedIn("recommendation_requirements")} as has_rec,
        exists(select 1 from tuition_costs t where t.law_school_id = s.id and t.academic_year = ${latest.ay} and t.verification_status = 'verified') as has_cost,
        exists(select 1 from enrollment_demographics g where g.law_school_id = s.id and g.report_year = ${latest.y509} and g."group" = 'total' and g.verification_status = 'verified') as has_demographics,
        exists(select 1 from admissions_statistics a where a.law_school_id = s.id and a.report_year = ${latest.y509} and a.verification_status <> 'verified') as unverified_latest,
        (select count(*)::int from programs p where p.law_school_id = s.id and p.verification_status = 'verified' and p.status = 'active') as programs,
        (select count(*)::int from school_practice_area_evidence e where e.law_school_id = s.id) as area_links
      from law_schools s
      where s.directory_status = 'active'
      order by s.name`)
  ).rows;

  const stored = await db.execute<{
    law_school_id: string;
    dimension: string;
    state: CoverageState;
    reason: string;
    source_url: string | null;
    snapshot_id: string | null;
    run_id: string | null;
    determined_by: string;
    determined_at: string;
  }>(sql`
    select cs.law_school_id, cs.dimension, cs.state, cs.reason, cs.source_url, cs.snapshot_id,
      cs.run_id, cs.determined_by,
      to_char(cs.determined_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as determined_at
    from school_coverage_states cs
    left join admissions_cycles c on c.id = cs.cycle_id
    where cs.cycle_id is null or c.label = ${cycle.label}`);
  const storedBy = new Map<string, StoredState>();
  for (const r of stored.rows)
    storedBy.set(`${r.law_school_id}|${r.dimension}`, {
      state: r.state,
      reason: r.reason,
      evidence: {
        storedState: r.state,
        sourceUrl: r.source_url,
        snapshotId: r.snapshot_id,
        runId: r.run_id,
        determinedBy: r.determined_by,
        determinedAt: r.determined_at,
      },
    });

  const schools: SchoolCoverage[] = rows.map((r) => {
    const states = {} as Record<CoverageDimension, DimensionState>;
    const reasons: Partial<Record<CoverageDimension, string>> = {};
    const evidence: Partial<Record<CoverageDimension, CoverageEvidence>> = {};
    const set: SetState = (d, v, ev) => {
      states[d] = v.state;
      if (v.reason) reasons[d] = v.reason;
      if (ev) evidence[d] = ev;
    };
    setAbaStates(r, latest, set);
    setCrawledStates(r, storedBy, set, cycle.label);

    const flags = Object.fromEntries(
      COVERAGE_DIMENSIONS.map((d) => [d, states[d] === "verified_present"]),
    ) as Record<CoverageDimension, boolean>;
    return {
      slug: r.slug,
      name: r.name,
      state: r.state,
      accreditationStatus: r.accreditation_status,
      states,
      reasons,
      evidence,
      ...flags,
    };
  });

  const n = schools.length || 1;
  const pct = (count: number) => Math.round((count / n) * 1000) / 10;
  const percentages = {} as Record<CoverageDimension, number>;
  const resolved = {} as Record<CoverageDimension, number>;
  const stateCounts = {} as Record<CoverageDimension, Record<string, number>>;
  for (const d of COVERAGE_DIMENSIONS) {
    percentages[d] = pct(schools.filter((s) => s.states[d] === "verified_present").length);
    resolved[d] = pct(schools.filter((s) => isResolved(s.states[d])).length);
    stateCounts[d] = {};
    for (const s of schools) stateCounts[d][s.states[d]] = (stateCounts[d][s.states[d]] ?? 0) + 1;
  }
  const unresolved: UnresolvedCoverage[] = schools.flatMap((s) =>
    COVERAGE_DIMENSIONS.filter((d) => !isResolved(s.states[d])).map((d) => ({
      slug: s.slug,
      name: s.name,
      dimension: d,
      state: s.states[d],
      reason: s.reasons[d] ?? "",
      basis: s.evidence[d] ? ("stored" as const) : ("derived" as const),
      ...s.evidence[d],
    })),
  );

  const kinds = await db.execute<ProgramKindCoverage>(sql`
    select kind, count(distinct law_school_id)::int as schools, count(*)::int as programs
    from programs where verification_status = 'verified' and status = 'active'
    group by kind order by 2 desc`);
  const tax = (
    await db.execute<CoverageReport["taxonomy"] & Record<string, unknown>>(sql`
      select
        (select count(*)::int from practice_areas where status = 'active') as "practiceAreas",
        (select count(*)::int from practice_areas where status = 'active' and parent_id is not null) as "subareas",
        (select count(*)::int from practice_area_aliases al join practice_areas a on a.id = al.practice_area_id where al.alias <> a.name) as "areaAliases",
        (select count(*)::int from school_practice_area_evidence) as "verifiedAreaLinks",
        (select count(distinct law_school_id)::int from school_practice_area_evidence) as "schoolsWithAreaLinks",
        (select count(*)::int from cip_fields) as "cipCodes",
        (select count(*)::int from cip_fields where level = 6) as "cipPrograms",
        (select max(cip_version) from cip_fields) as "cipVersion",
        (select count(*)::int from programs where verification_status = 'verified' and status = 'active') as "verifiedPrograms"`)
  ).rows[0]!;

  const byStatus: Record<string, number> = {};
  for (const s of schools)
    byStatus[s.accreditationStatus] = (byStatus[s.accreditationStatus] ?? 0) + 1;
  const complete = COVERAGE_DIMENSIONS.every((d) => resolved[d] >= 99);

  const line = (d: CoverageDimension) =>
    `  ${DIMENSION_LABELS[d].padEnd(56)} ${percentages[d].toFixed(1).padStart(5)}%  ${resolved[d].toFixed(1).padStart(5)}%`;
  const summaryText = [
    `PreLaw Advisor data coverage — ${new Date().toISOString().slice(0, 10)} (cycle ${cycle.label})`,
    `Active schools: ${schools.length} (${Object.entries(byStatus)
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ")})`,
    `Latest verified years: 509 ${latest.y509 ?? "—"}, employment ${latest.yemp ?? "—"}, bar ${latest.ybar ?? "—"}, tuition ${latest.ay ?? "—"}`,
    `${"".padEnd(58)} value  resolved`,
    ...Object.values(COVERAGE_GROUPS).flatMap((g) => [
      g.label,
      ...g.dimensions.map((d) => line(d as CoverageDimension)),
    ]),
    `Programs: ${tax.verifiedPrograms} verified. Areas of law: ${tax.practiceAreas} (${tax.subareas} subareas), ${tax.verifiedAreaLinks} verified school-program links at ${tax.schoolsWithAreaLinks} schools. Majors: CIP ${tax.cipVersion ?? "—"}, ${tax.cipCodes} codes.`,
    `Unresolved school/dimension pairs: ${unresolved.length}`,
    complete
      ? "Every dimension is resolved for at least 99% of schools."
      : "NOT complete: at least one dimension is resolved for fewer than 99% of schools.",
  ].join("\n");

  return {
    generatedAt: new Date().toISOString(),
    cycle: cycle.label,
    latestYears: {
      aba509: latest.y509,
      employment: latest.yemp,
      bar: latest.ybar,
      tuitionAcademicYear: latest.ay,
    },
    schoolCount: schools.length,
    byStatus,
    percentages,
    resolved,
    stateCounts,
    unresolved,
    programKinds: kinds.rows,
    taxonomy: tax,
    schools,
    complete,
    summaryText,
  };
}

const MARK: Record<string, string> = {
  verified_present: "✓",
  verified_not_published: "NP",
  verified_not_applicable: "NA",
  verified_rolling_no_fixed_deadline: "R",
  verified_source_unavailable: "NS",
  retrieval_blocked: "B",
  pending_review: "P",
  parse_failed: "F",
  stale: "S",
  unresolved: "—",
};

export async function writeCoverageFiles(
  report: CoverageReport,
  out: { json: string; md: string },
): Promise<string[]> {
  await fs.mkdir(path.dirname(out.json), { recursive: true });
  await fs.mkdir(path.dirname(out.md), { recursive: true });
  await fs.writeFile(out.json, JSON.stringify(report, null, 2));
  const short = (d: CoverageDimension) =>
    DIMENSION_LABELS[d].split(" (")[0]!.replace("Current-cycle ", "").replace("Current ", "");
  const groupTable = (dims: readonly string[]) =>
    [
      `| Dimension | Value coverage | Resolved coverage | States |`,
      `|---|--:|--:|---|`,
      ...dims.map((d) => {
        const k = d as CoverageDimension;
        const states = Object.entries(report.stateCounts[k])
          .sort((a, b) => b[1] - a[1])
          .map(([s, c]) => `${s === "unresolved" ? "unresolved" : s} ${c}`)
          .join(", ");
        return `| ${DIMENSION_LABELS[k]} | ${report.percentages[k].toFixed(1)}% | ${report.resolved[k].toFixed(1)}% | ${states} |`;
      }),
    ].join("\n");
  const md = [
    `# Data coverage report`,
    ``,
    `Generated ${report.generatedAt} for application cycle **${report.cycle}**. Produced by \`npm run data:coverage\`.`,
    ``,
    `**Value coverage** is the share of schools with a verified value. **Resolved coverage** adds schools where the absence of a value is itself verified and explained (not applicable, not published, rolling admission). A missing value and a value that does not exist are different things, and only the first is a gap.`,
    ``,
    "```",
    report.summaryText,
    "```",
    ``,
    ...Object.values(COVERAGE_GROUPS).flatMap((g) => [
      `## ${g.label}`,
      ``,
      groupTable(g.dimensions),
      ``,
    ]),
    `## Program types`,
    ``,
    `Verified programs read from schools' own sites. A school with none of a type may still offer it.`,
    ``,
    `| Program type | Schools | Programs |`,
    `|---|--:|--:|`,
    ...report.programKinds.map((k) => `| ${k.kind} | ${k.schools} | ${k.programs} |`),
    ``,
    `## Taxonomies`,
    ``,
    `| Item | Count |`,
    `|---|--:|`,
    `| Areas of law | ${report.taxonomy.practiceAreas} |`,
    `| of which subareas | ${report.taxonomy.subareas} |`,
    `| Area aliases | ${report.taxonomy.areaAliases} |`,
    `| Verified program ↔ area links | ${report.taxonomy.verifiedAreaLinks} |`,
    `| Schools with at least one verified link | ${report.taxonomy.schoolsWithAreaLinks} |`,
    `| CIP ${report.taxonomy.cipVersion ?? ""} codes | ${report.taxonomy.cipCodes} |`,
    `| of which six-digit programs | ${report.taxonomy.cipPrograms} |`,
    ``,
    `## Unresolved`,
    ``,
    report.unresolved.length
      ? `${report.unresolved.length} school/dimension pairs have neither a verified value nor a verified explanation.`
      : `None.`,
    ``,
    ...(report.unresolved.length
      ? [
          `| School | Dimension | State | Reason |`,
          `|---|---|---|---|`,
          ...report.unresolved.map(
            (u) =>
              `| ${u.name} | ${short(u.dimension)} | ${u.state === "unresolved" ? "Unresolved" : COVERAGE_STATE_LABELS[u.state]} | ${u.reason.replaceAll("|", "/")} |`,
          ),
          ``,
        ]
      : []),
    `## Per school`,
    ``,
    `Key: ${Object.entries(MARK)
      .map(
        ([k, v]) =>
          `${v} ${k === "unresolved" ? "unresolved" : COVERAGE_STATE_LABELS[k as CoverageState].toLowerCase()}`,
      )
      .join(" · ")}`,
    ``,
    `| School | State | ${COVERAGE_DIMENSIONS.map(short).join(" | ")} |`,
    `|---|---|${COVERAGE_DIMENSIONS.map(() => ":-:").join("|")}|`,
    ...report.schools.map(
      (s) =>
        `| ${s.name} | ${s.state ?? ""} | ${COVERAGE_DIMENSIONS.map((d) => MARK[s.states[d]]).join(" | ")} |`,
    ),
    ``,
  ].join("\n");
  await fs.writeFile(out.md, md);
  return [out.json, out.md];
}
