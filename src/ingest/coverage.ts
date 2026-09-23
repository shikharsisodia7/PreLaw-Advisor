import fs from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";

export const COVERAGE_DIMENSIONS = [
  "schoolBasics",
  "current509",
  "historical509",
  "employment",
  "barPassage",
  "currentAdmissionsRequirements",
  "currentApplicationDeadline",
  "costData",
  "verifiedSources",
] as const;

export type CoverageDimension = (typeof COVERAGE_DIMENSIONS)[number];

export const DIMENSION_LABELS: Record<CoverageDimension, string> = {
  schoolBasics: "School basics (name, city, state, website)",
  current509: "Current Standard 509 admissions statistics",
  historical509: "Historical 509 (≥ 2 report years)",
  employment: "Latest employment outcomes",
  barPassage: "Latest bar-passage outcomes",
  currentAdmissionsRequirements: "Current-cycle admissions requirements (verified)",
  currentApplicationDeadline: "Current-cycle application deadline (verified)",
  costData: "Current tuition / cost data",
  verifiedSources: "Identity + latest facts traceable to verified sources",
};

export type SchoolCoverage = {
  slug: string;
  name: string;
  state: string | null;
  accreditationStatus: string;
} & Record<CoverageDimension, boolean>;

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
  percentages: Record<CoverageDimension, number>;
  schools: SchoolCoverage[];
  complete: boolean;
  summaryText: string;
};

type Row = {
  slug: string;
  name: string;
  state: string | null;
  city: string | null;
  website_url: string | null;
  accreditation_status: string;
  identity_snapshot_id: string | null;
  has_current_509: boolean;
  years_509: number;
  has_employment: boolean;
  has_bar: boolean;
  has_requirements: boolean;
  has_deadline: boolean;
  has_cost: boolean;
  unverified_latest: boolean;
};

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

  const rows = (
    await db.execute<Row>(sql`
      select s.slug, s.name, s.state, s.city, s.website_url, s.accreditation_status, s.identity_snapshot_id,
        exists(select 1 from admissions_statistics a where a.law_school_id = s.id and a.report_year = ${latest.y509} and a.cohort = 'all' and a.verification_status = 'verified') as has_current_509,
        (select count(distinct report_year)::int from admissions_statistics a where a.law_school_id = s.id and a.verification_status = 'verified') as years_509,
        exists(select 1 from employment_reports e where e.law_school_id = s.id and e.report_year = ${latest.yemp} and e.verification_status = 'verified') as has_employment,
        exists(select 1 from bar_passage_reports b where b.law_school_id = s.id and b.report_year = ${latest.ybar} and b.verification_status = 'verified') as has_bar,
        exists(select 1 from admissions_requirements r join admissions_cycles c on c.id = r.cycle_id where r.law_school_id = s.id and c.label = ${cycle.label} and r.verification_status = 'verified') as has_requirements,
        exists(select 1 from application_deadlines d join admissions_cycles c on c.id = d.cycle_id where d.law_school_id = s.id and c.label = ${cycle.label} and d.verification_status = 'verified' and d.kind in ('regular','priority','final','rolling')) as has_deadline,
        exists(select 1 from tuition_costs t where t.law_school_id = s.id and t.academic_year = ${latest.ay} and t.verification_status = 'verified') as has_cost,
        exists(select 1 from admissions_statistics a where a.law_school_id = s.id and a.report_year = ${latest.y509} and a.verification_status <> 'verified') as unverified_latest
      from law_schools s
      where s.directory_status = 'active'
      order by s.name`)
  ).rows;

  const schools: SchoolCoverage[] = rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    state: r.state,
    accreditationStatus: r.accreditation_status,
    schoolBasics: !!(r.name && r.city && r.state && r.website_url),
    current509: r.has_current_509,
    historical509: r.years_509 >= 2,
    employment: r.has_employment,
    barPassage: r.has_bar,
    currentAdmissionsRequirements: r.has_requirements,
    currentApplicationDeadline: r.has_deadline,
    costData: r.has_cost,
    verifiedSources: !!r.identity_snapshot_id && r.has_current_509 && !r.unverified_latest,
  }));

  const pct = (d: CoverageDimension) =>
    schools.length
      ? Math.round((schools.filter((s) => s[d]).length / schools.length) * 1000) / 10
      : 0;
  const percentages = Object.fromEntries(COVERAGE_DIMENSIONS.map((d) => [d, pct(d)])) as Record<
    CoverageDimension,
    number
  >;
  const byStatus: Record<string, number> = {};
  for (const s of schools)
    byStatus[s.accreditationStatus] = (byStatus[s.accreditationStatus] ?? 0) + 1;
  const complete = COVERAGE_DIMENSIONS.every((d) => percentages[d] >= 99);

  const summaryText = [
    `PreLaw Advisor data coverage — ${new Date().toISOString().slice(0, 10)} (cycle ${cycle.label})`,
    `Active schools: ${schools.length} (${Object.entries(byStatus)
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ")})`,
    `Latest verified years: 509 ${latest.y509 ?? "—"}, employment ${latest.yemp ?? "—"}, bar ${latest.ybar ?? "—"}, tuition ${latest.ay ?? "—"}`,
    ...COVERAGE_DIMENSIONS.map(
      (d) => `  ${DIMENSION_LABELS[d].padEnd(58)} ${percentages[d].toFixed(1).padStart(5)}%`,
    ),
    complete
      ? "Dataset meets the coverage bar on every dimension."
      : "Dataset is NOT complete: at least one core dimension is below 99%.",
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
    schools,
    complete,
    summaryText,
  };
}

export async function writeCoverageFiles(
  report: CoverageReport,
  out: { json: string; md: string },
): Promise<string[]> {
  await fs.mkdir(path.dirname(out.json), { recursive: true });
  await fs.mkdir(path.dirname(out.md), { recursive: true });
  await fs.writeFile(out.json, JSON.stringify(report, null, 2));
  const yes = (b: boolean) => (b ? "✓" : "—");
  const md = [
    `# Data coverage report`,
    ``,
    `Generated ${report.generatedAt} for application cycle **${report.cycle}**. Produced by \`npm run data:coverage\`; ✓ means the data is present **and verified**, — means missing, unverified or not yet collected.`,
    ``,
    "```",
    report.summaryText,
    "```",
    ``,
    `| School | State | ${COVERAGE_DIMENSIONS.map((d) => DIMENSION_LABELS[d].split(" (")[0]).join(" | ")} |`,
    `|---|---|${COVERAGE_DIMENSIONS.map(() => ":-:").join("|")}|`,
    ...report.schools.map(
      (s) =>
        `| ${s.name} | ${s.state ?? ""} | ${COVERAGE_DIMENSIONS.map((d) => yes(s[d])).join(" | ")} |`,
    ),
    ``,
  ].join("\n");
  await fs.writeFile(out.md, md);
  return [out.json, out.md];
}
