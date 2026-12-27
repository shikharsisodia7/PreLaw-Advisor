import "server-only";
import { cache } from "react";
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import {
  aba509Basics,
  accreditationRecords,
  admissionsCycles,
  admissionsRequirements,
  admissionsStatistics,
  applicantProfiles,
  applicantTestScores,
  applicationDeadlines,
  applications,
  attritionStatistics,
  barPassageOutcomes,
  barPassageReports,
  conditionalScholarshipStatistics,
  costOfAttendanceComponents,
  curricularStatistics,
  dataSources,
  employmentOutcomes,
  employmentReports,
  DEMOGRAPHIC_GROUPS,
  enrollmentDemographics,
  enrollmentStatistics,
  essayPrompts,
  facultyStatistics,
  lawSchoolAliases,
  lawSchools,
  programs,
  recommendationRequirements,
  savedSchools,
  scholarshipStatistics,
  sourceSnapshots,
  testPolicies,
  transferStatistics,
  tuitionCosts,
} from "@/db/schema";
import type { SourceRef } from "@/components/data/source";
import { currentCycle } from "@/lib/cycles";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { highestOfficialLsat } from "@/lib/lsat/official";
import { publicCached } from "@/lib/public-cache";

export const SCHOOL_TABS = [
  { key: "overview", label: "Overview" },
  { key: "admissions", label: "Admissions" },
  { key: "requirements", label: "Application Requirements" },
  { key: "costs", label: "Costs & Aid" },
  { key: "outcomes", label: "Outcomes" },
  { key: "bar", label: "Bar Passage" },
  { key: "programs", label: "Programs" },
  { key: "areas", label: "Areas of Law" },
  { key: "application", label: "My Application" },
  { key: "sources", label: "Sources" },
] as const;
export type SchoolTab = (typeof SCHOOL_TABS)[number]["key"];

/**
 * One lookup per request: the profile's metadata and page both ask for the same school.
 * Across requests the row comes from the public data cache.
 */
export const getSchoolBySlug = cache(
  publicCached("school.bySlug", async (slug: string) => {
    const rows = await getDb().select().from(lawSchools).where(eq(lawSchools.slug, slug)).limit(1);
    return rows[0] ?? null;
  }),
);
export type School = NonNullable<Awaited<ReturnType<typeof getSchoolBySlug>>>;

/** Resolve snapshot ids to citation data (organization, title, URL, dates). */
async function sourcesForUncached(
  ids: (string | null | undefined)[],
): Promise<Map<string, SourceRef>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  const out = new Map<string, SourceRef>();
  if (!unique.length) return out;
  const rows = await getDb()
    .select({
      id: sourceSnapshots.id,
      url: sourceSnapshots.url,
      title: sourceSnapshots.title,
      retrievedAt: sourceSnapshots.retrievedAt,
      effectiveYear: sourceSnapshots.effectiveYear,
      effectiveCycle: sourceSnapshots.effectiveCycle,
      organization: dataSources.organization,
    })
    .from(sourceSnapshots)
    .innerJoin(dataSources, eq(dataSources.id, sourceSnapshots.dataSourceId))
    .where(inArray(sourceSnapshots.id, unique));
  for (const r of rows) {
    out.set(r.id, {
      organization: r.organization,
      title: r.title,
      url: r.url,
      retrievedAt: r.retrievedAt,
      effectiveYear: r.effectiveYear,
      effectiveCycle: r.effectiveCycle,
    });
  }
  return out;
}

export function withVerification<
  T extends { snapshotId: string | null; verificationStatus: string; verifiedAt: Date | null },
>(row: T | null | undefined, sources: Map<string, SourceRef>): SourceRef | null {
  if (!row?.snapshotId) return null;
  const s = sources.get(row.snapshotId);
  return s
    ? { ...s, verificationStatus: row.verificationStatus, verifiedAt: row.verifiedAt }
    : null;
}

/** Years for which verified 509 admissions statistics exist, newest first. */
async function stat509YearsUncached(schoolId: string): Promise<number[]> {
  const rows = await getDb()
    .selectDistinct({ y: admissionsStatistics.reportYear })
    .from(admissionsStatistics)
    .where(
      and(
        eq(admissionsStatistics.lawSchoolId, schoolId),
        eq(admissionsStatistics.verificationStatus, "verified"),
      ),
    )
    .orderBy(desc(admissionsStatistics.reportYear));
  return rows.map((r) => r.y);
}

export function pickYear(available: number[], requested: string | undefined): number | null {
  const n = Number(requested);
  if (requested && available.includes(n)) return n;
  return available[0] ?? null;
}

async function loadAdmissionsUncached(schoolId: string, year: number) {
  const db = getDb();
  const [stats, basics, enrollment, attrition, transfers, demographics] = await Promise.all([
    db
      .select()
      .from(admissionsStatistics)
      .where(
        and(
          eq(admissionsStatistics.lawSchoolId, schoolId),
          eq(admissionsStatistics.reportYear, year),
          eq(admissionsStatistics.verificationStatus, "verified"),
        ),
      ),
    db
      .select()
      .from(aba509Basics)
      .where(
        and(
          eq(aba509Basics.lawSchoolId, schoolId),
          eq(aba509Basics.reportYear, year),
          eq(aba509Basics.verificationStatus, "verified"),
        ),
      ),
    db
      .select()
      .from(enrollmentStatistics)
      .where(
        and(
          eq(enrollmentStatistics.lawSchoolId, schoolId),
          eq(enrollmentStatistics.reportYear, year),
          eq(enrollmentStatistics.verificationStatus, "verified"),
        ),
      ),
    db
      .select()
      .from(attritionStatistics)
      .where(
        and(
          eq(attritionStatistics.lawSchoolId, schoolId),
          eq(attritionStatistics.reportYear, year),
          eq(attritionStatistics.verificationStatus, "verified"),
        ),
      ),
    db
      .select()
      .from(transferStatistics)
      .where(
        and(
          eq(transferStatistics.lawSchoolId, schoolId),
          eq(transferStatistics.reportYear, year),
          eq(transferStatistics.verificationStatus, "verified"),
        ),
      ),
    db
      .select()
      .from(enrollmentDemographics)
      .where(
        and(
          eq(enrollmentDemographics.lawSchoolId, schoolId),
          eq(enrollmentDemographics.reportYear, year),
          eq(enrollmentDemographics.verificationStatus, "verified"),
        ),
      ),
  ]);
  const pending = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(sql`candidate_changes`)
    .where(
      sql`law_school_id = ${schoolId} and entity_table = 'admissions_statistics' and status = 'pending' and (entity_key->>'reportYear')::int = ${year}`,
    );
  const sources = await sourcesFor(
    [...stats, ...basics, ...enrollment, ...attrition, ...transfers, ...demographics].map(
      (r) => r.snapshotId,
    ),
  );
  return {
    all: stats.find((s) => s.cohort === "all") ?? null,
    ft: stats.find((s) => s.cohort === "full_time") ?? null,
    pt: stats.find((s) => s.cohort === "part_time") ?? null,
    basics: basics[0] ?? null,
    enrollment: enrollment[0] ?? null,
    attrition,
    transfers: transfers[0] ?? null,
    demographics: [...demographics].sort(
      (a, b) => DEMOGRAPHIC_GROUPS.indexOf(a.group) - DEMOGRAPHIC_GROUPS.indexOf(b.group),
    ),
    pendingReview: pending[0]?.n ?? 0,
    sources,
  };
}

async function loadCostsUncached(schoolId: string, year: number) {
  const db = getDb();
  const academicYear = `${year}-${year + 1}`;
  const [tuition, coa, grants, conditional] = await Promise.all([
    db
      .select()
      .from(tuitionCosts)
      .where(
        and(
          eq(tuitionCosts.lawSchoolId, schoolId),
          eq(tuitionCosts.academicYear, academicYear),
          eq(tuitionCosts.verificationStatus, "verified"),
        ),
      ),
    db
      .select()
      .from(costOfAttendanceComponents)
      .where(
        and(
          eq(costOfAttendanceComponents.lawSchoolId, schoolId),
          eq(costOfAttendanceComponents.academicYear, academicYear),
          eq(costOfAttendanceComponents.verificationStatus, "verified"),
        ),
      ),
    db
      .select()
      .from(scholarshipStatistics)
      .where(
        and(
          eq(scholarshipStatistics.lawSchoolId, schoolId),
          eq(scholarshipStatistics.reportYear, year),
          eq(scholarshipStatistics.verificationStatus, "verified"),
        ),
      ),
    db
      .select()
      .from(conditionalScholarshipStatistics)
      .where(
        and(
          eq(conditionalScholarshipStatistics.lawSchoolId, schoolId),
          eq(conditionalScholarshipStatistics.reportYear, year),
          eq(conditionalScholarshipStatistics.verificationStatus, "verified"),
        ),
      )
      .orderBy(desc(conditionalScholarshipStatistics.academicYear)),
  ]);
  const sources = await sourcesFor(
    [...tuition, ...coa, ...grants, ...conditional].map((r) => r.snapshotId),
  );
  return { academicYear, tuition, coa, grants, conditional, sources };
}

async function employmentYearsUncached(schoolId: string): Promise<number[]> {
  const rows = await getDb()
    .select({ y: employmentReports.reportYear })
    .from(employmentReports)
    .where(
      and(
        eq(employmentReports.lawSchoolId, schoolId),
        eq(employmentReports.verificationStatus, "verified"),
      ),
    )
    .orderBy(desc(employmentReports.reportYear));
  return rows.map((r) => r.y);
}

async function loadEmploymentUncached(schoolId: string, year: number) {
  const db = getDb();
  const report = (
    await db
      .select()
      .from(employmentReports)
      .where(
        and(
          eq(employmentReports.lawSchoolId, schoolId),
          eq(employmentReports.reportYear, year),
          eq(employmentReports.verificationStatus, "verified"),
        ),
      )
      .limit(1)
  )[0];
  if (!report) return null;
  const outcomes = await db
    .select()
    .from(employmentOutcomes)
    .where(eq(employmentOutcomes.reportId, report.id))
    .orderBy(asc(employmentOutcomes.sortOrder));
  const sources = await sourcesFor([report.snapshotId]);
  return { report, outcomes, sources };
}

async function barYearsUncached(schoolId: string): Promise<number[]> {
  const rows = await getDb()
    .selectDistinct({ y: barPassageReports.reportYear })
    .from(barPassageReports)
    .where(
      and(
        eq(barPassageReports.lawSchoolId, schoolId),
        eq(barPassageReports.verificationStatus, "verified"),
      ),
    )
    .orderBy(desc(barPassageReports.reportYear));
  return rows.map((r) => r.y);
}

async function loadBarUncached(schoolId: string, year: number) {
  const db = getDb();
  const reports = await db
    .select()
    .from(barPassageReports)
    .where(
      and(
        eq(barPassageReports.lawSchoolId, schoolId),
        eq(barPassageReports.reportYear, year),
        eq(barPassageReports.verificationStatus, "verified"),
      ),
    );
  const first = reports.find((r) => r.kind === "first_time") ?? null;
  const ultimate = reports.find((r) => r.kind === "ultimate") ?? null;
  const jurisdictions = first
    ? await db
        .select()
        .from(barPassageOutcomes)
        .where(eq(barPassageOutcomes.reportId, first.id))
        .orderBy(desc(barPassageOutcomes.takers))
    : [];
  const history = await db
    .select({
      reportYear: barPassageReports.reportYear,
      kind: barPassageReports.kind,
      graduationYear: barPassageReports.graduationYear,
      passPct: barPassageReports.passPct,
      jurisdictionPct: barPassageReports.weightedJurisdictionPct,
    })
    .from(barPassageReports)
    .where(
      and(
        eq(barPassageReports.lawSchoolId, schoolId),
        eq(barPassageReports.verificationStatus, "verified"),
      ),
    )
    .orderBy(asc(barPassageReports.reportYear));
  const sources = await sourcesFor(reports.map((r) => r.snapshotId));
  return { first, ultimate, jurisdictions, history, sources };
}

async function loadCurricularUncached(schoolId: string, year: number) {
  const db = getDb();
  const [cur, fac] = await Promise.all([
    db
      .select()
      .from(curricularStatistics)
      .where(
        and(
          eq(curricularStatistics.lawSchoolId, schoolId),
          eq(curricularStatistics.reportYear, year),
          eq(curricularStatistics.verificationStatus, "verified"),
        ),
      ),
    db
      .select()
      .from(facultyStatistics)
      .where(
        and(
          eq(facultyStatistics.lawSchoolId, schoolId),
          eq(facultyStatistics.reportYear, year),
          eq(facultyStatistics.verificationStatus, "verified"),
        ),
      ),
  ]);
  const progs = await db
    .select()
    .from(programs)
    .where(
      and(
        eq(programs.lawSchoolId, schoolId),
        eq(programs.verificationStatus, "verified"),
        eq(programs.status, "active"),
      ),
    )
    .orderBy(asc(programs.kind), asc(programs.name));
  const sources = await sourcesFor([...cur, ...fac, ...progs].map((r) => r.snapshotId));
  return { curricular: cur[0] ?? null, faculty: fac[0] ?? null, programs: progs, sources };
}

async function cyclesForSchoolUncached(schoolId: string) {
  const db = getDb();
  const rows = await db
    .selectDistinct({
      id: admissionsCycles.id,
      label: admissionsCycles.label,
      entryYear: admissionsCycles.entryYear,
    })
    .from(admissionsCycles)
    .leftJoin(
      admissionsRequirements,
      and(
        eq(admissionsRequirements.cycleId, admissionsCycles.id),
        eq(admissionsRequirements.lawSchoolId, schoolId),
      ),
    )
    .leftJoin(
      applicationDeadlines,
      and(
        eq(applicationDeadlines.cycleId, admissionsCycles.id),
        eq(applicationDeadlines.lawSchoolId, schoolId),
      ),
    )
    .orderBy(desc(admissionsCycles.entryYear));
  return rows;
}

async function loadRequirementsUncached(schoolId: string, cycleLabel: string) {
  const db = getDb();
  const cycle = (
    await db.select().from(admissionsCycles).where(eq(admissionsCycles.label, cycleLabel)).limit(1)
  )[0];
  if (!cycle)
    return {
      cycle: null,
      requirements: [],
      deadlines: [],
      essays: [],
      tests: [],
      recs: null,
      pendingCount: 0,
      states: {} as Record<string, { state: string; reason: string } | undefined>,
      sources: new Map<string, SourceRef>(),
    };
  const v = "verified" as const;
  const [requirements, deadlines, essays, tests, recs] = await Promise.all([
    db
      .select()
      .from(admissionsRequirements)
      .where(
        and(
          eq(admissionsRequirements.lawSchoolId, schoolId),
          eq(admissionsRequirements.cycleId, cycle.id),
          eq(admissionsRequirements.verificationStatus, v),
        ),
      ),
    db
      .select()
      .from(applicationDeadlines)
      .where(
        and(
          eq(applicationDeadlines.lawSchoolId, schoolId),
          eq(applicationDeadlines.cycleId, cycle.id),
          eq(applicationDeadlines.verificationStatus, v),
        ),
      )
      .orderBy(asc(applicationDeadlines.deadlineDate)),
    db
      .select()
      .from(essayPrompts)
      .where(
        and(
          eq(essayPrompts.lawSchoolId, schoolId),
          eq(essayPrompts.cycleId, cycle.id),
          eq(essayPrompts.verificationStatus, v),
        ),
      ),
    db
      .select()
      .from(testPolicies)
      .where(
        and(
          eq(testPolicies.lawSchoolId, schoolId),
          eq(testPolicies.cycleId, cycle.id),
          eq(testPolicies.verificationStatus, v),
        ),
      ),
    db
      .select()
      .from(recommendationRequirements)
      .where(
        and(
          eq(recommendationRequirements.lawSchoolId, schoolId),
          eq(recommendationRequirements.cycleId, cycle.id),
          eq(recommendationRequirements.verificationStatus, v),
        ),
      ),
  ]);
  const pending = await db.execute<{ n: number }>(
    sql`select count(*)::int as n from candidate_changes where law_school_id = ${schoolId} and status = 'pending'
        and entity_table in ('admissions_requirements','application_deadlines','essay_prompts','test_policies','recommendation_requirements')
        and entity_key->>'cycleId' = ${cycle.id}`,
  );
  const states = await db.execute<{ dimension: string; state: string; reason: string }>(
    sql`select dimension, state, reason from school_coverage_states
        where law_school_id = ${schoolId} and cycle_id = ${cycle.id}`,
  );
  const sources = await sourcesFor(
    [...requirements, ...deadlines, ...essays, ...tests, ...recs].map((r) => r.snapshotId),
  );
  return {
    cycle,
    /** Why a value is absent for this cycle (rolling admission, not published, blocked…). */
    states: Object.fromEntries(
      states.rows.map((r) => [r.dimension, { state: r.state, reason: r.reason }]),
    ) as Record<string, { state: string; reason: string } | undefined>,
    requirements,
    deadlines,
    essays,
    tests,
    recs: recs[0] ?? null,
    pendingCount: pending.rows[0]?.n ?? 0,
    sources,
  };
}

async function loadIdentityUncached(school: School) {
  const db = getDb();
  const [aliases, accreditation] = await Promise.all([
    db.select().from(lawSchoolAliases).where(eq(lawSchoolAliases.lawSchoolId, school.id)),
    db
      .select()
      .from(accreditationRecords)
      .where(eq(accreditationRecords.lawSchoolId, school.id))
      .orderBy(desc(accreditationRecords.observedAt)),
  ]);
  const sources = await sourcesFor([
    school.identitySnapshotId,
    school.listSnapshotId,
    ...accreditation.map((a) => a.snapshotId),
  ]);
  return { aliases, accreditation, sources };
}

/** All snapshots behind any data for this school (Sources tab). */
async function allSourcesForSchoolUncached(schoolId: string) {
  const res = await getDb().execute<{
    id: string;
    title: string;
    url: string;
    retrieved_at: string;
    effective_year: number | null;
    effective_cycle: string | null;
    organization: string;
    tables: string;
  }>(sql`
    with used as (
      select snapshot_id, 'Standard 509 admissions' as t from admissions_statistics where law_school_id = ${schoolId}
      union select snapshot_id, 'Standard 509 basics' from aba509_basics where law_school_id = ${schoolId}
      union select snapshot_id, 'Tuition' from tuition_costs where law_school_id = ${schoolId}
      union select snapshot_id, 'Living expenses' from cost_of_attendance_components where law_school_id = ${schoolId}
      union select snapshot_id, 'Grants & scholarships' from scholarship_statistics where law_school_id = ${schoolId}
      union select snapshot_id, 'Employment outcomes' from employment_reports where law_school_id = ${schoolId}
      union select snapshot_id, 'Bar passage' from bar_passage_reports where law_school_id = ${schoolId}
      union select snapshot_id, 'Admissions requirements' from admissions_requirements where law_school_id = ${schoolId}
      union select snapshot_id, 'Application deadlines' from application_deadlines where law_school_id = ${schoolId}
      union select snapshot_id, 'Essay prompts' from essay_prompts where law_school_id = ${schoolId}
      union select identity_snapshot_id, 'School identity (509 report)' from law_schools where id = ${schoolId}
      union select list_snapshot_id, 'ABA Council-approved list' from law_schools where id = ${schoolId}
    )
    select s.id, s.title, s.url, s.retrieved_at, s.effective_year, s.effective_cycle, d.organization, string_agg(distinct u.t, ', ') as tables
    from used u join source_snapshots s on s.id = u.snapshot_id join data_sources d on d.id = s.data_source_id
    group by s.id, d.organization order by s.effective_year desc nulls last, s.title`);
  return res.rows;
}

/** Signed-in user's context for this school (saved state, own scores, existing applications). */
export async function userContextForSchool(userId: string, schoolId: string) {
  return withUserScope(userId, async (tx) => {
    const [saved, profile, scores, apps] = await Promise.all([
      tx.select().from(savedSchools).where(eq(savedSchools.lawSchoolId, schoolId)).limit(1),
      tx.select().from(applicantProfiles).limit(1),
      tx.select().from(applicantTestScores).orderBy(desc(applicantTestScores.createdAt)),
      tx
        .select({
          id: applications.id,
          cycleId: applications.cycleId,
          status: applications.status,
          track: applications.track,
          cycleLabel: admissionsCycles.label,
        })
        .from(applications)
        .innerJoin(admissionsCycles, eq(admissionsCycles.id, applications.cycleId))
        .where(eq(applications.lawSchoolId, schoolId)),
    ]);
    // Only official, completed LSAT attempts count. Practice scores never do.
    const lsat = highestOfficialLsat(scores);
    const gre = scores.find((s) => s.test === "gre" && !s.isPlanned) ?? null;
    const p = profile[0];
    return {
      saved: saved[0] ?? null,
      lsat,
      gpa: p?.casGpa ?? p?.selfReportedGpa ?? null,
      gpaIsCas: p?.casGpa !== null && p?.casGpa !== undefined,
      gre,
      applications: apps,
    };
  });
}

export function defaultCycleLabel(): string {
  return currentCycle().label;
}

export type KeyFact = "admissions" | "tuition" | "employment" | "bar";

/**
 * Every sourced figure on the compare page. Each names the row the figure is read from, chosen
 * exactly as the `school_directory` view (drizzle/0004, 0005) or the compare page's own query
 * chooses it, so a citation always points at the document behind the number shown.
 */
export type FactKey =
  | KeyFact
  | "identity"
  | "councilList"
  | "fullTimeCohort"
  | "partTimeList"
  | "distanceList"
  | "partTimeAdmissions"
  | "tuitionNonresident"
  | "tuitionPerCredit"
  | "grants"
  | "grantsFullTime"
  | "barUltimate"
  | "aba509Basics"
  | "enrollment"
  | "transfers"
  | "faculty"
  | "conditionalScholarships"
  | "livingCost"
  | "testPolicy";

type FactRow = {
  law_school_id: string;
  fact: FactKey;
  snapshot_id: string | null;
  verification_status: string | null;
  verified_at: string | Date | null;
};

/** The latest verified row of `table` per school (`where` and `order` complete the query). */
function latestVerified(fact: FactKey, table: string, ids: SQL, where: string, order: string) {
  return sql`(SELECT DISTINCT ON (law_school_id) law_school_id, ${fact}::text AS fact, snapshot_id,
      verification_status::text AS verification_status, verified_at
    FROM ${sql.raw(table)}
    WHERE law_school_id IN (${ids}) AND verification_status = 'verified' ${sql.raw(where)}
    ORDER BY law_school_id, ${sql.raw(order)})`;
}

/** The ABA list behind a J.D.-format flag: the latest revision that set that field. */
function listFlag(fact: FactKey, field: string, ids: SQL) {
  return sql`(SELECT DISTINCT ON (s.id) s.id AS law_school_id, ${fact}::text AS fact, r.snapshot_id,
      NULL::text AS verification_status, NULL::timestamptz AS verified_at
    FROM law_schools s JOIN record_revisions r ON r.entity_table = 'law_schools' AND r.entity_id = s.id::text
    WHERE s.id IN (${ids}) AND r.snapshot_id IS NOT NULL
      AND (r.field = ${field} OR (r.field = '__created__' AND r.new_value ? ${field}))
    ORDER BY s.id, r.applied_at DESC)`;
}

/** Tuition rows from the latest full-time academic year, as the directory view reads them. */
function tuitionFact(fact: FactKey, residency: string, basis: string, ids: SQL) {
  return sql`(SELECT DISTINCT ON (t.law_school_id) t.law_school_id, ${fact}::text AS fact, t.snapshot_id,
      t.verification_status::text, t.verified_at
    FROM tuition_costs t
    JOIN (SELECT law_school_id, max(academic_year) AS y FROM tuition_costs
          WHERE track = 'full_time' AND verification_status = 'verified' AND law_school_id IN (${ids})
          GROUP BY 1) l ON l.law_school_id = t.law_school_id AND l.y = t.academic_year
    WHERE t.track = 'full_time' AND t.residency = ${residency}::residency
      AND t.basis = ${basis}::tuition_basis AND t.verification_status = 'verified'
    ORDER BY t.law_school_id)`;
}

/**
 * Where each figure for these schools comes from: per school, the source snapshot of the row
 * behind each fact, with its verification status. Facts without a stored source are absent.
 */
async function factSourcesForUncached(
  schoolIds: string[],
  cycleLabel: string = currentCycle().label,
): Promise<Map<string, Map<FactKey, SourceRef>>> {
  const out = new Map<string, Map<FactKey, SourceRef>>();
  if (!schoolIds.length) return out;
  const ids = sql.join(
    schoolIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  const parts: SQL[] = [
    sql`(SELECT id AS law_school_id, 'identity' AS fact, identity_snapshot_id AS snapshot_id,
        NULL::text AS verification_status, NULL::timestamptz AS verified_at
      FROM law_schools WHERE id IN (${ids}) AND identity_snapshot_id IS NOT NULL)`,
    sql`(SELECT id, 'councilList', list_snapshot_id, NULL::text, NULL::timestamptz
      FROM law_schools WHERE id IN (${ids}) AND list_snapshot_id IS NOT NULL)`,
    // offers_full_time is set from a reported full-time first-year cohort (aba509 job).
    latestVerified(
      "fullTimeCohort",
      "admissions_statistics",
      ids,
      "AND cohort = 'full_time'",
      "report_year DESC",
    ),
    listFlag("partTimeList", "offersPartTime", ids),
    listFlag("distanceList", "offersDistanceJd", ids),
    latestVerified(
      "admissions",
      "admissions_statistics",
      ids,
      "AND cohort = 'all'",
      "report_year DESC",
    ),
    latestVerified(
      "partTimeAdmissions",
      "admissions_statistics",
      ids,
      "AND cohort = 'part_time'",
      "report_year DESC",
    ),
    tuitionFact("tuition", "resident", "annual", ids),
    tuitionFact("tuitionNonresident", "nonresident", "annual", ids),
    tuitionFact("tuitionPerCredit", "resident", "per_credit", ids),
    latestVerified(
      "grants",
      "scholarship_statistics",
      ids,
      "AND cohort = 'all'",
      "report_year DESC",
    ),
    latestVerified(
      "grantsFullTime",
      "scholarship_statistics",
      ids,
      "AND cohort = 'full_time'",
      "report_year DESC",
    ),
    latestVerified("employment", "employment_reports", ids, "", "report_year DESC"),
    latestVerified(
      "bar",
      "bar_passage_reports",
      ids,
      "AND kind = 'first_time'",
      "report_year DESC",
    ),
    latestVerified(
      "barUltimate",
      "bar_passage_reports",
      ids,
      "AND kind = 'ultimate'",
      "report_year DESC",
    ),
    latestVerified("aba509Basics", "aba509_basics", ids, "", "report_year DESC"),
    latestVerified("enrollment", "enrollment_statistics", ids, "", "report_year DESC"),
    latestVerified("transfers", "transfer_statistics", ids, "", "report_year DESC"),
    latestVerified("faculty", "faculty_statistics", ids, "", "report_year DESC"),
    latestVerified(
      "conditionalScholarships",
      "conditional_scholarship_statistics",
      ids,
      "",
      "report_year DESC, academic_year DESC",
    ),
    latestVerified(
      "livingCost",
      "cost_of_attendance_components",
      ids,
      "AND component = 'living_off_campus'",
      "academic_year DESC",
    ),
    sql`(SELECT DISTINCT ON (t.law_school_id) t.law_school_id, 'testPolicy', t.snapshot_id,
        t.verification_status::text, t.verified_at
      FROM test_policies t JOIN admissions_cycles c ON c.id = t.cycle_id
      WHERE c.label = ${cycleLabel} AND t.verification_status = 'verified' AND t.law_school_id IN (${ids})
      ORDER BY t.law_school_id, t.verified_at DESC NULLS LAST)`,
  ];
  const r = await getDb().execute<FactRow>(sql.join(parts, sql` UNION ALL `));
  const sources = await sourcesFor(r.rows.map((x) => x.snapshot_id));
  for (const row of r.rows) {
    const s = row.snapshot_id ? sources.get(row.snapshot_id) : undefined;
    if (!s) continue;
    let m = out.get(row.law_school_id);
    if (!m) {
      m = new Map();
      out.set(row.law_school_id, m);
    }
    m.set(row.fact, {
      ...s,
      ...(row.verification_status
        ? { verificationStatus: row.verification_status, verifiedAt: row.verified_at }
        : {}),
    });
  }
  return out;
}

/**
 * Where each headline figure on a school profile comes from: the source snapshot of the latest
 * verified row behind the admissions, tuition, employment and bar-passage figures (the same rows
 * the `school_directory` view reads).
 */
async function keyFactSourcesUncached(schoolId: string): Promise<Map<KeyFact, SourceRef>> {
  const all = (await factSourcesFor([schoolId])).get(schoolId) ?? new Map<FactKey, SourceRef>();
  const out = new Map<KeyFact, SourceRef>();
  for (const k of ["admissions", "tuition", "employment", "bar"] as const) {
    // Tuition reported only per credit is cited from that row.
    const s = all.get(k) ?? (k === "tuition" ? all.get("tuitionPerCredit") : undefined);
    if (s) out.set(k, s);
  }
  return out;
}

export type ContactField = "admissionsEmail" | "financialAidUrl";

/**
 * Where each published contact detail was read: the source page of the approved revision that set
 * the field to its current value, and when it was approved. A value with no such revision gets no
 * citation (and is not shown as verified).
 */
async function contactSourcesUncached(
  school: Pick<School, "id" | "admissionsEmail" | "financialAidUrl">,
): Promise<Map<ContactField, SourceRef>> {
  const r = await getDb().execute<{
    field: ContactField;
    snapshot_id: string | null;
    applied_at: string | Date;
  }>(sql`
    select distinct on (field) field, snapshot_id, applied_at from record_revisions
    where entity_table = 'law_schools' and entity_id = ${school.id}
      and field in ('admissionsEmail', 'financialAidUrl')
      and new_value = case field
        when 'admissionsEmail' then to_jsonb(${school.admissionsEmail}::text)
        else to_jsonb(${school.financialAidUrl}::text) end
    order by field, applied_at desc`);
  const sources = await sourcesFor(r.rows.map((x) => x.snapshot_id));
  const out = new Map<ContactField, SourceRef>();
  for (const row of r.rows) {
    const s = row.snapshot_id ? sources.get(row.snapshot_id) : undefined;
    if (s) out.set(row.field, { ...s, verificationStatus: "verified", verifiedAt: row.applied_at });
  }
  return out;
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const sourcesFor = publicCached("school.sourcesFor", sourcesForUncached);
export const stat509Years = publicCached("school.stat509Years", stat509YearsUncached);
export const loadAdmissions = publicCached("school.loadAdmissions", loadAdmissionsUncached);
export const loadCosts = publicCached("school.loadCosts", loadCostsUncached);
export const employmentYears = publicCached("school.employmentYears", employmentYearsUncached);
export const loadEmployment = publicCached("school.loadEmployment", loadEmploymentUncached);
export const barYears = publicCached("school.barYears", barYearsUncached);
export const loadBar = publicCached("school.loadBar", loadBarUncached);
export const loadCurricular = publicCached("school.loadCurricular", loadCurricularUncached);
export const cyclesForSchool = publicCached("school.cyclesForSchool", cyclesForSchoolUncached);
export const loadRequirements = publicCached("school.loadRequirements", loadRequirementsUncached);
export const loadIdentity = publicCached("school.loadIdentity", loadIdentityUncached);
export const allSourcesForSchool = publicCached(
  "school.allSourcesForSchool",
  allSourcesForSchoolUncached,
);
export const factSourcesFor = publicCached("school.factSourcesFor", factSourcesForUncached);
export const keyFactSources = publicCached("school.keyFactSources", keyFactSourcesUncached);
export const contactSources = publicCached("school.contactSources", contactSourcesUncached);
