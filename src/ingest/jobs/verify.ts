import { and, eq, max, sql } from "drizzle-orm";
import {
  admissionsCycles,
  admissionsStatistics,
  applicationDeadlines,
  barPassageReports,
  employmentReports,
  lawSchools,
  sourceSnapshots,
} from "@/db/schema";
import { gpaChecks, lsatChecks, validUrl } from "../validate";
import type { Database } from "@/lib/db/client";
import { recordError, type RunContext } from "../store";

const FACT_TABLES = [
  "aba509_basics",
  "admissions_statistics",
  "enrollment_statistics",
  "enrollment_demographics",
  "scholarship_statistics",
  "conditional_scholarship_statistics",
  "tuition_costs",
  "cost_of_attendance_components",
  "attrition_statistics",
  "transfer_statistics",
  "faculty_statistics",
  "curricular_statistics",
  "employment_reports",
  "bar_passage_reports",
  "admissions_requirements",
  "application_deadlines",
  "essay_prompts",
  "test_policies",
  "recommendation_requirements",
  "programs",
] as const;

type LatestYears = {
  y509: number | null | undefined;
  yEmp: number | null | undefined;
  yBar: number | null | undefined;
};

/** A deadline more than two months before its cycle starts or after it ends. */
function outsideCycleWindow(d: { starts: string; ends: string; date: string }): boolean {
  const earliest = new Date(`${d.starts}T00:00:00Z`);
  earliest.setUTCMonth(earliest.getUTCMonth() - 2);
  const latestAllowed = new Date(`${d.ends}T00:00:00Z`);
  latestAllowed.setUTCMonth(latestAllowed.getUTCMonth() + 2);
  const dt = new Date(`${d.date}T00:00:00Z`);
  return dt < earliest || dt > latestAllowed;
}

/** Which of the latest report years (509, employment, bar) a school has no row for. */
async function missingLatestReports(
  db: Database,
  schoolId: string,
  latest: LatestYears,
): Promise<string[]> {
  const missing: string[] = [];
  const has = async (q: Promise<unknown[]>) => (await q).length > 0;
  if (
    latest.y509 &&
    !(await has(
      db
        .select({ id: admissionsStatistics.id })
        .from(admissionsStatistics)
        .where(
          and(
            eq(admissionsStatistics.lawSchoolId, schoolId),
            eq(admissionsStatistics.reportYear, latest.y509),
          ),
        )
        .limit(1),
    ))
  )
    missing.push(`509 ${latest.y509}`);
  if (
    latest.yEmp &&
    !(await has(
      db
        .select({ id: employmentReports.id })
        .from(employmentReports)
        .where(
          and(
            eq(employmentReports.lawSchoolId, schoolId),
            eq(employmentReports.reportYear, latest.yEmp),
          ),
        )
        .limit(1),
    ))
  )
    missing.push(`employment ${latest.yEmp}`);
  if (
    latest.yBar &&
    !(await has(
      db
        .select({ id: barPassageReports.id })
        .from(barPassageReports)
        .where(
          and(
            eq(barPassageReports.lawSchoolId, schoolId),
            eq(barPassageReports.reportYear, latest.yBar),
          ),
        )
        .limit(1),
    ))
  )
    missing.push(`bar ${latest.yBar}`);
  return missing;
}

/** Report a school that is missing the latest reports or has an invalid website URL. */
async function checkSchoolRecord(
  ctx: RunContext,
  s: { id: string; name: string; website: string | null },
  latest: LatestYears,
  stale: { school: string; missing: string[] }[],
) {
  const missing = await missingLatestReports(ctx.db, s.id, latest);
  if (missing.length) {
    stale.push({ school: s.name, missing });
    await recordError(ctx, {
      stage: "validate",
      code: "stale_school_data",
      message: `${s.name} is missing ${missing.join(", ")}`,
      lawSchoolId: s.id,
    });
  }
  const url = validUrl("website_url", s.website);
  if (!url.passed)
    await recordError(ctx, {
      stage: "validate",
      code: "invalid_url",
      message: `${s.name}: ${url.message}`,
      lawSchoolId: s.id,
    });
}

/**
 * Cross-record data-health checks over canonical data. Import-time validation already gates
 * each record; this job re-checks invariants across records and years and reports:
 *  - verification-status counts per fact table
 *  - stale schools (missing the latest available report year)
 *  - invalid URLs on school records and snapshots
 *  - deadlines outside their cycle window
 *  - stored statistics that violate range/ordering rules (defence in depth)
 */
export async function runVerifyJob(ctx: RunContext) {
  const { db } = ctx;
  const statusCounts: Record<string, Record<string, number>> = {};
  for (const t of FACT_TABLES) {
    const rows = await db.execute<{ status: string; n: string }>(
      sql`select verification_status as status, count(*)::text as n from ${sql.identifier(t)} group by 1`,
    );
    statusCounts[t] = Object.fromEntries(rows.rows.map((r) => [r.status, Number(r.n)]));
  }

  // Latest years available across the directory.
  const [latest509] = await db
    .select({ y: max(admissionsStatistics.reportYear) })
    .from(admissionsStatistics);
  const [latestEmp] = await db
    .select({ y: max(employmentReports.reportYear) })
    .from(employmentReports);
  const [latestBar] = await db
    .select({ y: max(barPassageReports.reportYear) })
    .from(barPassageReports);

  const schools = await db
    .select({
      id: lawSchools.id,
      name: lawSchools.name,
      code: lawSchools.abaSchoolCode,
      website: lawSchools.websiteUrl,
      status: lawSchools.directoryStatus,
    })
    .from(lawSchools);
  const stale: { school: string; missing: string[] }[] = [];
  const latestYears: LatestYears = { y509: latest509?.y, yEmp: latestEmp?.y, yBar: latestBar?.y };
  for (const s of schools) {
    if (s.status !== "active" || s.code === null) continue;
    await checkSchoolRecord(ctx, s, latestYears, stale);
  }

  // Snapshot URLs must be valid absolute URLs.
  const badSnapshots = await db.execute<{ id: string; url: string }>(
    sql`select id, url from ${sourceSnapshots} where url !~ '^https?://[^/]+'`,
  );
  for (const r of badSnapshots.rows) {
    await recordError(ctx, {
      stage: "validate",
      code: "invalid_snapshot_url",
      message: `Snapshot ${r.id} has invalid URL ${r.url}`,
    });
  }

  // Deadlines must fall within (or shortly before) their cycle.
  const deadlines = await db
    .select({
      id: applicationDeadlines.id,
      lawSchoolId: applicationDeadlines.lawSchoolId,
      date: applicationDeadlines.deadlineDate,
      starts: admissionsCycles.startsOn,
      ends: admissionsCycles.endsOn,
      label: admissionsCycles.label,
    })
    .from(applicationDeadlines)
    .innerJoin(admissionsCycles, eq(applicationDeadlines.cycleId, admissionsCycles.id));
  for (const d of deadlines) {
    if (outsideCycleWindow(d)) {
      await recordError(ctx, {
        stage: "validate",
        code: "deadline_outside_cycle",
        message: `Deadline ${d.date} is outside cycle ${d.label}`,
        lawSchoolId: d.lawSchoolId,
      });
    }
  }

  // Defence in depth: re-check stored admissions statistics.
  const stats = await db
    .select({
      id: admissionsStatistics.id,
      lawSchoolId: admissionsStatistics.lawSchoolId,
      year: admissionsStatistics.reportYear,
      cohort: admissionsStatistics.cohort,
      l25: admissionsStatistics.lsat25,
      l50: admissionsStatistics.lsat50,
      l75: admissionsStatistics.lsat75,
      g25: admissionsStatistics.gpa25,
      g50: admissionsStatistics.gpa50,
      g75: admissionsStatistics.gpa75,
      status: admissionsStatistics.verificationStatus,
    })
    .from(admissionsStatistics);
  let statFailures = 0;
  for (const s of stats) {
    if (s.status !== "verified") continue;
    const bad = [...lsatChecks(s.l25, s.l50, s.l75), ...gpaChecks(s.g25, s.g50, s.g75)].filter(
      (c) => !c.passed,
    );
    if (bad.length) {
      statFailures++;
      await recordError(ctx, {
        stage: "validate",
        code: "stored_stat_invalid",
        message: `${s.year}/${s.cohort}: ${bad.map((b) => b.rule).join(", ")}`,
        lawSchoolId: s.lawSchoolId,
      });
    }
  }

  return {
    statusCounts,
    latestYears: {
      aba509: latest509?.y ?? null,
      employment: latestEmp?.y ?? null,
      bar: latestBar?.y ?? null,
    },
    staleSchools: stale.length,
    statFailures,
    deadlinesChecked: deadlines.length,
  };
}
