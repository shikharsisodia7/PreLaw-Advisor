import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import {
  admissionsCycles,
  applications,
  barPassageReports,
  conditionalScholarshipStatistics,
  costOfAttendanceComponents,
  employmentOutcomes,
  employmentReports,
  financialScenarios,
  lawSchools,
  savedSchools,
  tuitionCosts,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { share } from "@/components/data/value";
import { withUserScope } from "@/lib/db/user-scope";
import { sourcesFor } from "@/server/school";
import type { SourceRef } from "@/components/data/source";

export type Scenario = typeof financialScenarios.$inferSelect;
export type ScenarioWithSchool = Scenario & {
  schoolName: string | null;
  schoolSlug: string | null;
};

const withSchool = {
  scenario: financialScenarios,
  schoolName: lawSchools.name,
  schoolSlug: lawSchools.slug,
};

const flatten = (r: { scenario: Scenario; schoolName: string | null; schoolSlug: string | null }) =>
  ({ ...r.scenario, schoolName: r.schoolName, schoolSlug: r.schoolSlug }) as ScenarioWithSchool;

/** The signed-in student's scenarios, newest first (RLS-scoped). */
export async function listScenarios(userId: string): Promise<ScenarioWithSchool[]> {
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select(withSchool)
      .from(financialScenarios)
      .leftJoin(lawSchools, eq(lawSchools.id, financialScenarios.lawSchoolId))
      .orderBy(desc(financialScenarios.updatedAt)),
  );
  return rows.map(flatten);
}

export async function getScenarios(userId: string, ids: string[]): Promise<ScenarioWithSchool[]> {
  if (!ids.length) return [];
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select(withSchool)
      .from(financialScenarios)
      .leftJoin(lawSchools, eq(lawSchools.id, financialScenarios.lawSchoolId))
      .where(inArray(financialScenarios.id, ids)),
  );
  const byId = new Map(rows.map((r) => [r.scenario.id, flatten(r)]));
  return ids.map((id) => byId.get(id)).filter((x): x is ScenarioWithSchool => !!x);
}

export async function getScenario(userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await getScenarios(userId, [id]))[0] ?? null;
}

export type SchoolOption = { id: string; name: string; group: "mine" | "all" };

/** Schools for pickers: the student's saved and application schools first, then every school. */
export async function schoolOptions(userId: string): Promise<SchoolOption[]> {
  const mine = await withUserScope(userId, async (tx) => {
    const saved = await tx
      .select({ id: lawSchools.id, name: lawSchools.name })
      .from(savedSchools)
      .innerJoin(lawSchools, eq(lawSchools.id, savedSchools.lawSchoolId));
    const apps = await tx
      .select({ id: lawSchools.id, name: lawSchools.name })
      .from(applications)
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId));
    return [...saved, ...apps];
  });
  const all = await getDb()
    .select({ id: lawSchools.id, name: lawSchools.name })
    .from(lawSchools)
    .orderBy(asc(lawSchools.name));
  const mineIds = new Set(mine.map((m) => m.id));
  const uniqueMine = [...new Map(mine.map((m) => [m.id, m])).values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  return [
    ...uniqueMine.map((s) => ({ ...s, group: "mine" as const })),
    ...all.filter((s) => !mineIds.has(s.id)).map((s) => ({ ...s, group: "all" as const })),
  ];
}

export type ApplicationOption = { id: string; label: string; lawSchoolId: string };

/** The student's applications, for linking a scenario or an interview answer. */
export async function applicationOptions(userId: string): Promise<ApplicationOption[]> {
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({
        id: applications.id,
        name: lawSchools.name,
        lawSchoolId: applications.lawSchoolId,
        cycle: admissionsCycles.label,
        track: applications.track,
      })
      .from(applications)
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
      .innerJoin(admissionsCycles, eq(admissionsCycles.id, applications.cycleId))
      .orderBy(asc(lawSchools.name)),
  );
  return rows.map((r) => ({
    id: r.id,
    lawSchoolId: r.lawSchoolId,
    label: `${r.name} (${r.cycle}${r.track === "part_time" ? ", part-time" : ""})`,
  }));
}

export type Residency = "resident" | "nonresident";
/** Which published tuition to prefill: full-time or part-time. Never one in place of the other. */
export type StudyTrack = "full_time" | "part_time";
const TRACK_LABEL = { full_time: "full-time", part_time: "part-time" } as const;
export type LivingBasis = "off" | "on" | "home";
const LIVING_COMPONENT = {
  off: "living_off_campus",
  on: "living_on_campus",
  home: "living_at_home",
} as const;
const LIVING_LABEL = { off: "off campus", on: "on campus", home: "at home" } as const;

export type Prefill = {
  schoolId: string;
  schoolName: string;
  track: StudyTrack;
  academicYear: string | null;
  reportYear: number | null;
  /** Only fields with a verified published figure are present. */
  values: Partial<
    Record<
      | "tuitionAnnual"
      | "feesAnnual"
      | "housingAnnual"
      | "foodPersonalAnnual"
      | "transportationAnnual"
      | "booksAnnual"
      | "healthInsuranceAnnual"
      | "otherAnnual",
      number
    >
  >;
  /** Human-readable notes on what each prefilled field holds. */
  notes: string[];
  /** Fields left blank because nothing verified was published. */
  missing: string[];
  prefillSource: string | null;
  source: SourceRef | null;
};

type Db = ReturnType<typeof getDb>;
type CoaRow = typeof costOfAttendanceComponents.$inferSelect;

async function latestCostOfAttendanceYear(db: Db, schoolId: string): Promise<string | null> {
  const [c] = await db
    .select({ y: costOfAttendanceComponents.academicYear })
    .from(costOfAttendanceComponents)
    .where(
      and(
        eq(costOfAttendanceComponents.lawSchoolId, schoolId),
        eq(costOfAttendanceComponents.verificationStatus, "verified"),
      ),
    )
    .orderBy(desc(costOfAttendanceComponents.academicYear))
    .limit(1);
  return c?.y ?? null;
}

const DETAILED_COSTS: [string, keyof Prefill["values"], string][] = [
  ["housing_food", "housingAnnual", "Housing"],
  ["personal", "foodPersonalAnnual", "Food & personal"],
  ["transportation", "transportationAnnual", "Transportation"],
  ["books_supplies", "booksAnnual", "Books & supplies"],
  ["health_insurance", "healthInsuranceAnnual", "Health insurance"],
  ["other", "otherAnnual", "Other costs"],
];

/** Fill living-cost fields from cost-of-attendance rows; returns the rows it chose between. */
function applyLivingCosts(
  coa: CoaRow[],
  residency: Residency,
  living: LivingBasis,
  out: Pick<Prefill, "values" | "notes" | "missing">,
): { livingRow: CoaRow | undefined; housingFood: CoaRow | undefined } {
  const { values, notes, missing } = out;
  const pick = (component: string) =>
    coa.find(
      (c) =>
        c.component === component &&
        c.amount !== null &&
        (c.residency === "any" || c.residency === residency),
    );
  const fillFrom = (lines: [string, keyof Prefill["values"], string][]) => {
    for (const [component, field, label] of lines) {
      const row = pick(component);
      if (row) values[field] = Number(row.amount);
      else missing.push(label);
    }
  };
  const livingRow = pick(LIVING_COMPONENT[living]);
  const housingFood = pick("housing_food");
  if (housingFood) {
    fillFrom(DETAILED_COSTS);
  } else if (livingRow) {
    values.housingAnnual = Number(livingRow.amount);
    notes.push(
      `Housing holds the school's total living-expense estimate (${LIVING_LABEL[living]}), which covers housing, food and personal costs. Food & personal is left blank so it is not counted twice.`,
    );
  } else {
    missing.push(`Living expenses (${LIVING_LABEL[living]})`);
  }
  if (!housingFood) {
    // Separately published lines (transportation, books, insurance, other) are still used.
    fillFrom(DETAILED_COSTS.slice(2));
  }
  return { livingRow, housingFood };
}

function reportYearFromAcademicYear(academicYear: string | null): number | null {
  if (!academicYear) return null;
  return Number(academicYear.slice(0, 4)) || null;
}

/**
 * The academic year to read tuition from, and that year's verified rows for the track. Full-time
 * uses the latest year with ANY verified full-time row, so a school that now bills by the credit
 * is not prefilled with an annual figure from an older report. Part-time uses the latest year with
 * any verified full- or part-time row, so a part-time figure from a year the school has since
 * stopped reporting is never used; if that year has no part-time row, nothing is filled.
 */
async function tuitionRowsFor(db: Db, schoolId: string, track: StudyTrack) {
  const tracks: StudyTrack[] = track === "full_time" ? ["full_time"] : ["full_time", "part_time"];
  const rows = await db
    .select()
    .from(tuitionCosts)
    .where(
      and(
        eq(tuitionCosts.lawSchoolId, schoolId),
        inArray(tuitionCosts.track, tracks),
        eq(tuitionCosts.verificationStatus, "verified"),
      ),
    )
    .orderBy(desc(tuitionCosts.academicYear));
  const latestYear = rows[0]?.academicYear ?? null;
  return {
    latestYear,
    ofYear: rows.filter((r) => r.academicYear === latestYear && r.track === track),
  };
}

/** The "left blank" line for tuition when no annual figure was published for the track. */
function missingTuitionText(
  track: StudyTrack,
  residency: Residency,
  latestYear: string | null,
  perCredit: boolean,
  anyRowForTrack: boolean,
): string {
  const what = `Tuition (${TRACK_LABEL[track]}, ${residency})`;
  if (perCredit) return `${what}: billed per credit in ${latestYear}, so no annual figure`;
  if (track === "part_time" && latestYear && !anyRowForTrack)
    return `${what}: the school published no part-time tuition for ${latestYear}, and the full-time figure is not used in its place`;
  if (track === "part_time")
    return `${what}: not published, and the full-time figure is not used in its place`;
  return what;
}

type TuitionRow = Awaited<ReturnType<typeof tuitionRowsFor>>["ofYear"][number];

/**
 * The matching row's tuition and fees into `values`. A figure the school did not publish is
 * named in `missing` instead (`missingTuition` words the tuition line).
 */
function applyTuitionAndFees(
  t: TuitionRow | undefined,
  track: StudyTrack,
  out: { values: Prefill["values"]; missing: string[] },
  missingTuition: () => string,
): void {
  if (t?.tuition !== null && t?.tuition !== undefined) out.values.tuitionAnnual = Number(t.tuition);
  else out.missing.push(missingTuition());
  if (t?.fees !== null && t?.fees !== undefined) out.values.feesAnnual = Number(t.fees);
  else out.missing.push(track === "part_time" ? "Fees (part-time)" : "Fees");
}

/** Verified cost-of-attendance components for the year, or none when there is no year. */
async function livingComponents(db: Db, schoolId: string, academicYear: string | null) {
  if (!academicYear) return [];
  return await db
    .select()
    .from(costOfAttendanceComponents)
    .where(
      and(
        eq(costOfAttendanceComponents.lawSchoolId, schoolId),
        eq(costOfAttendanceComponents.academicYear, academicYear),
        eq(costOfAttendanceComponents.track, "full_time"),
        eq(costOfAttendanceComponents.verificationStatus, "verified"),
      ),
    );
}

/**
 * The school's latest VERIFIED published tuition, fees and cost-of-attendance figures, mapped to
 * scenario fields. Standard 509 report year N carries tuition for academic year N–(N+1)
 * (docs/data-sources.md). Anything not published stays out of `values`. Part-time tuition comes
 * only from the school's published part-time row; the full-time figure is never copied into it.
 */
export async function prefillFromSchool(
  schoolId: string,
  residency: Residency,
  living: LivingBasis,
  track: StudyTrack = "full_time",
): Promise<Prefill | null> {
  if (!/^[0-9a-f-]{36}$/i.test(schoolId)) return null;
  const db = getDb();
  const [school] = await db
    .select({ id: lawSchools.id, name: lawSchools.name })
    .from(lawSchools)
    .where(eq(lawSchools.id, schoolId))
    .limit(1);
  if (!school) return null;
  const { latestYear, ofYear } = await tuitionRowsFor(db, schoolId, track);
  const t = ofYear.find((r) => r.residency === residency && r.basis === "annual");
  const perCredit = !t && ofYear.some((r) => r.basis === "per_credit");
  const values: Prefill["values"] = {};
  const notes: string[] = [];
  const missing: string[] = [];
  let academicYear = latestYear;
  if (!academicYear) {
    // No tuition row: still look for the latest verified cost-of-attendance year.
    academicYear = await latestCostOfAttendanceYear(db, schoolId);
  }
  applyTuitionAndFees(t, track, { values, missing }, () =>
    missingTuitionText(track, residency, latestYear, perCredit, ofYear.length > 0),
  );

  // Living-expense estimates are published once per school (stored under the full-time track).
  const coa = await livingComponents(db, schoolId, academicYear);
  const { livingRow, housingFood } = applyLivingCosts(coa, residency, living, {
    values,
    notes,
    missing,
  });
  if (track === "part_time" && (livingRow || housingFood))
    notes.push(
      "The school publishes one living-expense estimate, not a separate part-time figure. Change the living lines if your costs differ.",
    );

  const snapshotIds = [t?.snapshotId, livingRow?.snapshotId, housingFood?.snapshotId];
  const sources = await sourcesFor(snapshotIds);
  const firstSnap = snapshotIds.find((id) => id && sources.has(id));
  const source = firstSnap ? (sources.get(firstSnap) ?? null) : null;
  const reportYear = t?.reportYear ?? reportYearFromAcademicYear(academicYear);
  const any = Object.keys(values).length > 0;
  const livingNote =
    values.housingAnnual !== undefined && !housingFood ? `, living ${LIVING_LABEL[living]}` : "";
  return {
    schoolId: school.id,
    schoolName: school.name,
    track,
    academicYear,
    reportYear,
    values,
    notes,
    missing,
    prefillSource: any
      ? `ABA Standard 509, ${reportYear} report (${academicYear}, ${TRACK_LABEL[track]} ${residency}${livingNote}) for ${school.name}`.slice(
          0,
          300,
        )
      : null,
    source,
  };
}

export type ConditionalStats = {
  academicYear: string;
  reportYear: number;
  offers: boolean | null;
  studentsReceiving: number | null;
  reducedOrEliminated: number | null;
  source: SourceRef | null;
};

/** The school's latest verified conditional-scholarship disclosure, if any. */
export async function latestConditionalStats(schoolId: string): Promise<ConditionalStats | null> {
  const [row] = await getDb()
    .select()
    .from(conditionalScholarshipStatistics)
    .where(
      and(
        eq(conditionalScholarshipStatistics.lawSchoolId, schoolId),
        eq(conditionalScholarshipStatistics.verificationStatus, "verified"),
      ),
    )
    .orderBy(
      desc(conditionalScholarshipStatistics.reportYear),
      desc(conditionalScholarshipStatistics.academicYear),
    )
    .limit(1);
  if (!row) return null;
  const sources = await sourcesFor([row.snapshotId]);
  return {
    academicYear: row.academicYear,
    reportYear: row.reportYear,
    offers: row.offersConditionalScholarships,
    studentsReceiving: row.studentsReceiving,
    reducedOrEliminated: row.reducedOrEliminated,
    source: row.snapshotId ? (sources.get(row.snapshotId) ?? null) : null,
  };
}

export type PublishedOutcomes = {
  employment: {
    reportYear: number;
    graduationYear: number;
    totalGraduates: number | null;
    /** Full-time, long-term bar-passage-required jobs. */
    barRequired: number | null;
    barRequiredPct: number | null;
    /** Full-time, long-term J.D.-advantage jobs. */
    jdAdvantage: number | null;
    jdAdvantagePct: number | null;
    source: SourceRef | null;
  } | null;
  bar: {
    reportYear: number;
    graduationYear: number;
    passPct: number | null;
    source: SourceRef | null;
  } | null;
};

/**
 * The school's latest verified employment report (full-time, long-term bar-passage-required and
 * J.D.-advantage jobs as shares of graduates) and latest verified first-time bar passage rate,
 * each with its own year and source. Shown beside debt figures; never combined into a score.
 */
export async function publishedOutcomes(schoolId: string): Promise<PublishedOutcomes> {
  const db = getDb();
  const [emp] = await db
    .select()
    .from(employmentReports)
    .where(
      and(
        eq(employmentReports.lawSchoolId, schoolId),
        eq(employmentReports.verificationStatus, "verified"),
      ),
    )
    .orderBy(desc(employmentReports.reportYear))
    .limit(1);
  const [bar] = await db
    .select()
    .from(barPassageReports)
    .where(
      and(
        eq(barPassageReports.lawSchoolId, schoolId),
        eq(barPassageReports.kind, "first_time"),
        eq(barPassageReports.verificationStatus, "verified"),
      ),
    )
    .orderBy(desc(barPassageReports.reportYear))
    .limit(1);
  const status = emp
    ? await db
        .select({ category: employmentOutcomes.category, ftLt: employmentOutcomes.ftLt })
        .from(employmentOutcomes)
        .where(
          and(
            eq(employmentOutcomes.reportId, emp.id),
            eq(employmentOutcomes.dimension, "status"),
            inArray(employmentOutcomes.category, ["bar_passage_required", "jd_advantage"]),
          ),
        )
    : [];
  const ftLt = (c: string) => status.find((o) => o.category === c)?.ftLt ?? null;
  const sources = await sourcesFor([emp?.snapshotId, bar?.snapshotId]);
  const src = (id: string | null | undefined) => (id ? (sources.get(id) ?? null) : null);
  const barRequired = ftLt("bar_passage_required");
  const jdAdvantage = ftLt("jd_advantage");
  return {
    employment: emp
      ? {
          reportYear: emp.reportYear,
          graduationYear: emp.graduationYear,
          totalGraduates: emp.totalGraduates,
          barRequired,
          barRequiredPct: share(barRequired, emp.totalGraduates),
          jdAdvantage,
          jdAdvantagePct: share(jdAdvantage, emp.totalGraduates),
          source: src(emp.snapshotId),
        }
      : null,
    bar: bar
      ? {
          reportYear: bar.reportYear,
          graduationYear: bar.graduationYear,
          passPct: bar.passPct,
          source: src(bar.snapshotId),
        }
      : null,
  };
}

/** Read the scenario form's fields into the server action's input shape. */
export function scenarioFromForm(fd: FormData) {
  const s = (k: string) => {
    const x = fd.get(k);
    return typeof x === "string" ? x : "";
  };
  const b = (k: string) => fd.get(k) === "on" || fd.get(k) === "true";
  return {
    id: s("id") || null,
    name: s("name"),
    lawSchoolId: s("lawSchoolId"),
    applicationId: s("applicationId"),
    years: s("years"),
    tuitionAnnual: s("tuitionAnnual"),
    feesAnnual: s("feesAnnual"),
    housingAnnual: s("housingAnnual"),
    foodPersonalAnnual: s("foodPersonalAnnual"),
    transportationAnnual: s("transportationAnnual"),
    booksAnnual: s("booksAnnual"),
    healthInsuranceAnnual: s("healthInsuranceAnnual"),
    otherAnnual: s("otherAnnual"),
    annualIncreasePct: s("annualIncreasePct"),
    scholarshipAnnual: s("scholarshipAnnual"),
    scholarshipConditional: b("scholarshipConditional"),
    scholarshipConditions: s("scholarshipConditions"),
    grantsAnnual: s("grantsAnnual"),
    savingsTotal: s("savingsTotal"),
    familySupportAnnual: s("familySupportAnnual"),
    workIncomeAnnual: s("workIncomeAnnual"),
    loanInterestRatePct: s("loanInterestRatePct"),
    loanOriginationFeePct: s("loanOriginationFeePct"),
    repaymentYears: s("repaymentYears"),
    prefillSource: s("prefillSource"),
    notes: s("notes"),
  };
}
