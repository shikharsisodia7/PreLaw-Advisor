import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  accreditationStatus,
  barReportKind,
  cohort,
  costComponent,
  directoryStatus,
  institutionType,
  programTrack,
  residency,
  tuitionBasis,
  verificationStatus,
} from "./enums";
import { sourceSnapshots } from "./provenance";

/**
 * Provenance columns carried by every sourced fact row. The snapshot supplies URL, source
 * organization/title, retrieval time and the raw document; these columns record how the
 * value was verified. Built by a function so each table gets fresh column builders.
 */
export const provenanceColumns = () => ({
  snapshotId: uuid("snapshot_id").references((): AnyPgColumn => sourceSnapshots.id, {
    onDelete: "restrict",
  }),
  verificationStatus: verificationStatus("verification_status").notNull().default("unverified"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  parserVersion: text("parser_version"),
  confidence: real("confidence"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const lawSchools = pgTable(
  "law_schools",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    /** schoolCode used by the ABA Required Disclosures system. Stable across years. */
    abaSchoolCode: integer("aba_school_code").unique(),
    /** Official name as printed on the school's ABA 509 report. */
    name: text("name").notNull(),
    /** Short name used on the ABA Council-approved list (e.g. "Arkansas - Little Rock"). */
    abaListName: text("aba_list_name"),
    /** Upper-case name used in ABA disclosure compilations (join key only). */
    abaDisclosureName: text("aba_disclosure_name"),
    streetAddress: text("street_address"),
    city: text("city"),
    state: text("state"), // USPS code, e.g. "CA"; "PR" for Puerto Rico
    postalCode: text("postal_code"),
    phone: text("phone"),
    websiteUrl: text("website_url"),
    admissionsUrl: text("admissions_url"),
    financialAidUrl: text("financial_aid_url"),
    /**
     * J.D. admissions office email from the school's own admissions pages (drizzle/0038). Set
     * only through review; the approving revision names the page it was read on.
     */
    admissionsEmail: text("admissions_email"),
    institutionType: institutionType("institution_type"),
    approvalYear: integer("approval_year"),
    accreditationStatus: accreditationStatus("accreditation_status").notNull(),
    directoryStatus: directoryStatus("directory_status").notNull().default("active"),
    /** ABA part-time program list membership; null means not yet determined. */
    offersPartTime: boolean("offers_part_time"),
    offersFullTime: boolean("offers_full_time"),
    /** ABA list of schools with approved distance-education J.D. programs. */
    offersDistanceJd: boolean("offers_distance_jd"),
    religiousAffiliation: boolean("religious_affiliation"),
    independentSchool: boolean("independent_school"),
    identitySnapshotId: uuid("identity_snapshot_id").references(
      (): AnyPgColumn => sourceSnapshots.id,
    ),
    listSnapshotId: uuid("list_snapshot_id").references((): AnyPgColumn => sourceSnapshots.id),
    searchText: text("search_text"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("law_schools_state_idx").on(t.state),
    index("law_schools_status_idx").on(t.accreditationStatus, t.directoryStatus),
    index("law_schools_search_idx").using(
      "gin",
      sql`to_tsvector('english', coalesce(${t.searchText}, ''))`,
    ),
  ],
);

export const lawSchoolAliases = pgTable(
  "law_school_aliases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    normalized: text("normalized").notNull(),
    source: text("source").notNull(),
  },
  (t) => [
    uniqueIndex("law_school_aliases_uq").on(t.lawSchoolId, t.normalized),
    index("law_school_aliases_norm_idx").on(t.normalized),
  ],
);

/** History of accreditation status observations; law_schools holds the current value. */
export const accreditationRecords = pgTable(
  "accreditation_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    status: accreditationStatus("status").notNull(),
    authority: text("authority").notNull(), // "ABA Council" or a state authority name
    approvalYear: integer("approval_year"),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    notes: text("notes"),
    ...provenanceColumns(),
  },
  (t) => [index("accreditation_records_school_idx").on(t.lawSchoolId, t.observedAt)],
);

// ── ABA Standard 509 ────────────────────────────────────────────────────────

/** "The Basics" section of a 509 report, one row per school per report year. */
export const aba509Basics = pgTable(
  "aba509_basics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    schoolType: text("school_type"),
    applicationDeadlineText: text("application_deadline_text"),
    applicationFeeText: text("application_fee_text"),
    applicationFeeAmount: numeric("application_fee_amount", {
      precision: 10,
      scale: 2,
      mode: "number",
    }),
    financialAidDeadlineText: text("financial_aid_deadline_text"),
    term: text("term"),
    beginningMonths: text("beginning_months"),
    conferralMonths: text("conferral_months"),
    creditHoursRequired: integer("credit_hours_required"),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("aba509_basics_uq").on(t.lawSchoolId, t.reportYear)],
);

/**
 * First-year class admissions statistics. `reportYear` is the 509 report year, which
 * describes the class entering in the fall of that year. One row per cohort
 * (all / full_time / part_time); a part_time row exists only when the school reports
 * part-time enrollees, so "no part-time program" is never shown as a zero.
 */
export const admissionsStatistics = pgTable(
  "admissions_statistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    cohort: cohort("cohort").notNull(),
    applications: integer("applications"),
    offers: integer("offers"),
    acceptanceRate: numeric("acceptance_rate", { precision: 6, scale: 2, mode: "number" }),
    enrolleesFromPool: integer("enrollees_from_pool"),
    otherFirstYearEnrollees: integer("other_first_year_enrollees"),
    firstYearEnrollment: integer("first_year_enrollment"),
    gpa25: numeric("gpa_25", { precision: 4, scale: 2, mode: "number" }),
    gpa50: numeric("gpa_50", { precision: 4, scale: 2, mode: "number" }),
    gpa75: numeric("gpa_75", { precision: 4, scale: 2, mode: "number" }),
    gpaExcluded: integer("gpa_excluded"),
    lsatEnrollees: integer("lsat_enrollees"),
    lsat25: integer("lsat_25"),
    lsat50: integer("lsat_50"),
    lsat75: integer("lsat_75"),
    greEnrollees: integer("gre_enrollees"),
    greVerbal25: integer("gre_verbal_25"),
    greVerbal50: integer("gre_verbal_50"),
    greVerbal75: integer("gre_verbal_75"),
    greQuant25: integer("gre_quant_25"),
    greQuant50: integer("gre_quant_50"),
    greQuant75: integer("gre_quant_75"),
    greWriting25: numeric("gre_writing_25", { precision: 3, scale: 1, mode: "number" }),
    greWriting50: numeric("gre_writing_50", { precision: 3, scale: 1, mode: "number" }),
    greWriting75: numeric("gre_writing_75", { precision: 3, scale: 1, mode: "number" }),
    jdNextEnrollees: integer("jd_next_enrollees"),
    jdNext25: integer("jd_next_25"),
    jdNext50: integer("jd_next_50"),
    jdNext75: integer("jd_next_75"),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("admissions_statistics_uq").on(t.lawSchoolId, t.reportYear, t.cohort),
    index("admissions_statistics_year_idx").on(t.reportYear, t.cohort),
    check("admissions_lsat_range", sql`(${t.lsat50} is null or ${t.lsat50} between 120 and 180)`),
    check("admissions_gpa_range", sql`(${t.gpa50} is null or ${t.gpa50} between 0 and 4.33)`),
  ],
);

export const enrollmentStatistics = pgTable(
  "enrollment_statistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    totalJd: integer("total_jd"),
    jd1: integer("jd1"),
    jd2: integer("jd2"),
    jd3: integer("jd3"),
    jd4: integer("jd4"),
    jdDegreesAwarded: integer("jd_degrees_awarded"),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("enrollment_statistics_uq").on(t.lawSchoolId, t.reportYear)],
);

export const scholarshipStatistics = pgTable(
  "scholarship_statistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    cohort: cohort("cohort").notNull(),
    totalStudents: integer("total_students"),
    receivingGrants: integer("receiving_grants"),
    receivingGrantsPct: numeric("receiving_grants_pct", { precision: 6, scale: 2, mode: "number" }),
    lessThanHalf: integer("less_than_half"),
    lessThanHalfPct: numeric("less_than_half_pct", { precision: 6, scale: 2, mode: "number" }),
    halfToFull: integer("half_to_full"),
    halfToFullPct: numeric("half_to_full_pct", { precision: 6, scale: 2, mode: "number" }),
    fullTuition: integer("full_tuition"),
    fullTuitionPct: numeric("full_tuition_pct", { precision: 6, scale: 2, mode: "number" }),
    moreThanFull: integer("more_than_full"),
    moreThanFullPct: numeric("more_than_full_pct", { precision: 6, scale: 2, mode: "number" }),
    grant25: numeric("grant_25", { precision: 10, scale: 0, mode: "number" }),
    grant50: numeric("grant_50", { precision: 10, scale: 0, mode: "number" }),
    grant75: numeric("grant_75", { precision: 10, scale: 0, mode: "number" }),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("scholarship_statistics_uq").on(t.lawSchoolId, t.reportYear, t.cohort)],
);

/** Conditional-scholarship retention, as reported per entering academic year. */
export const conditionalScholarshipStatistics = pgTable(
  "conditional_scholarship_statistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    academicYear: text("academic_year").notNull(), // e.g. "2024-2025"
    offersConditionalScholarships: boolean("offers_conditional_scholarships"),
    studentsReceiving: integer("students_receiving"),
    reducedOrEliminated: integer("reduced_or_eliminated"),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("conditional_scholarship_uq").on(t.lawSchoolId, t.reportYear, t.academicYear),
  ],
);

export const tuitionCosts = pgTable(
  "tuition_costs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    academicYear: text("academic_year").notNull(), // e.g. "2025-2026"
    track: programTrack("track").notNull(),
    residency: residency("residency").notNull(),
    basis: tuitionBasis("basis").notNull(),
    tuition: numeric("tuition", { precision: 10, scale: 0, mode: "number" }),
    fees: numeric("fees", { precision: 10, scale: 0, mode: "number" }),
    tuitionGuarantee: boolean("tuition_guarantee"),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("tuition_costs_uq").on(
      t.lawSchoolId,
      t.academicYear,
      t.track,
      t.residency,
      t.basis,
    ),
    check("tuition_nonnegative", sql`(${t.tuition} is null or ${t.tuition} >= 0)`),
  ],
);

/**
 * Cost-of-attendance components. `isSchoolEstimate` distinguishes figures published by the
 * school / in its ABA report from anything PreLaw Advisor computes (computed totals are never
 * stored here — they are derived at render time and labelled as calculations).
 */
export const costOfAttendanceComponents = pgTable(
  "cost_of_attendance_components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    academicYear: text("academic_year").notNull(),
    component: costComponent("component").notNull(),
    label: text("label").notNull(),
    amount: numeric("amount", { precision: 10, scale: 0, mode: "number" }),
    track: programTrack("track").notNull().default("full_time"),
    residency: residency("residency").notNull().default("any"),
    isSchoolEstimate: boolean("is_school_estimate").notNull().default(true),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("coa_components_uq").on(
      t.lawSchoolId,
      t.academicYear,
      t.component,
      t.track,
      t.residency,
      t.label,
    ),
    check("coa_nonnegative", sql`(${t.amount} is null or ${t.amount} >= 0)`),
  ],
);

export const attritionStatistics = pgTable(
  "attrition_statistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    jdLevel: text("jd_level").notNull(), // jd1 | jd2 | jd3 | jd4 | upper_level
    academic: integer("academic"),
    other: integer("other"),
    academicPct: numeric("academic_pct", { precision: 6, scale: 2, mode: "number" }),
    otherPct: numeric("other_pct", { precision: 6, scale: 2, mode: "number" }),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("attrition_statistics_uq").on(t.lawSchoolId, t.reportYear, t.jdLevel)],
);

export const transferStatistics = pgTable(
  "transfer_statistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    transfersIn: integer("transfers_in"),
    transfersOut: integer("transfers_out"),
    transferGpa25: numeric("transfer_gpa_25", { precision: 4, scale: 2, mode: "number" }),
    transferGpa50: numeric("transfer_gpa_50", { precision: 4, scale: 2, mode: "number" }),
    transferGpa75: numeric("transfer_gpa_75", { precision: 4, scale: 2, mode: "number" }),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("transfer_statistics_uq").on(t.lawSchoolId, t.reportYear)],
);

export const facultyStatistics = pgTable(
  "faculty_statistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    fullTimeFaculty: integer("full_time_faculty"),
    nonFullTimeFaculty: integer("non_full_time_faculty"),
    totalFaculty: integer("total_faculty"),
    totalLibrarians: integer("total_librarians"),
    // Gender and people-of-color counts as printed in the 509 Faculty Resources section.
    // "AGI" is the ABA's "another gender identity"; "PNR" is "prefer not to report".
    fullTimeMen: integer("full_time_men"),
    fullTimeWomen: integer("full_time_women"),
    fullTimeAnotherGender: integer("full_time_another_gender"),
    fullTimeGenderNotReported: integer("full_time_gender_not_reported"),
    fullTimePeopleOfColor: integer("full_time_people_of_color"),
    nonFullTimeMen: integer("non_full_time_men"),
    nonFullTimeWomen: integer("non_full_time_women"),
    nonFullTimeAnotherGender: integer("non_full_time_another_gender"),
    nonFullTimeGenderNotReported: integer("non_full_time_gender_not_reported"),
    nonFullTimePeopleOfColor: integer("non_full_time_people_of_color"),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("faculty_statistics_uq").on(t.lawSchoolId, t.reportYear)],
);

/**
 * J.D. enrollment by race/ethnicity and gender (509 "JD Enrollment and Ethnicity"), one row per
 * school, report year and group. Groups follow the ABA's own categories; `people_of_color` is
 * the ABA's printed subtotal, not a sum computed here.
 */
export const DEMOGRAPHIC_GROUPS = [
  "hispanic",
  "american_indian",
  "asian",
  "black",
  "native_hawaiian",
  "multiracial",
  "people_of_color",
  "white",
  "nonresident",
  "unknown",
  "total",
] as const;
export type DemographicGroup = (typeof DEMOGRAPHIC_GROUPS)[number];

export const enrollmentDemographics = pgTable(
  "enrollment_demographics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    group: text("group").$type<DemographicGroup>().notNull(),
    total: integer("total"),
    men: integer("men"),
    women: integer("women"),
    anotherGender: integer("another_gender"),
    genderNotReported: integer("gender_not_reported"),
    jd1: integer("jd1"),
    jdDegreesAwarded: integer("jd_degrees_awarded"),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("enrollment_demographics_uq").on(t.lawSchoolId, t.reportYear, t.group),
    check(
      "enrollment_demographics_group",
      sql`${t.group} in ('hispanic','american_indian','asian','black','native_hawaiian','multiracial','people_of_color','white','nonresident','unknown','total')`,
    ),
  ],
);

export const curricularStatistics = pgTable(
  "curricular_statistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    courseTitlesBeyondFirstYear: integer("course_titles_beyond_first_year"),
    clinicPositionsAvailable: integer("clinic_positions_available"),
    clinicPositionsFilled: integer("clinic_positions_filled"),
    fieldPlacementsFilled: integer("field_placements_filled"),
    simulationPositionsAvailable: integer("simulation_positions_available"),
    simulationPositionsFilled: integer("simulation_positions_filled"),
    coCurricularOfferings: integer("co_curricular_offerings"),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("curricular_statistics_uq").on(t.lawSchoolId, t.reportYear)],
);

// ── Employment outcomes ─────────────────────────────────────────────────────

/**
 * One ABA employment summary per school per report year. The graduating class is stored
 * separately from the report year (report year N describes the class that graduated in N-1,
 * measured ten months after graduation) so the two are never conflated.
 */
export const employmentReports = pgTable(
  "employment_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    graduationYear: integer("graduation_year").notNull(),
    totalGraduates: integer("total_graduates"),
    employedInForeignCountries: integer("employed_in_foreign_countries"),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("employment_reports_uq").on(t.lawSchoolId, t.reportYear)],
);

/**
 * Each row is one ABA category in one dimension, keeping the ABA's full-time/part-time and
 * long-term/short-term breakdown. Categories are never merged.
 */
export const employmentOutcomes = pgTable(
  "employment_outcomes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reportId: uuid("report_id")
      .notNull()
      .references(() => employmentReports.id, { onDelete: "cascade" }),
    dimension: text("dimension").notNull(), // status | employer_type | firm_size | funded | location
    category: text("category").notNull(),
    label: text("label").notNull(),
    ftLt: integer("ft_lt"),
    ftSt: integer("ft_st"),
    ptLt: integer("pt_lt"),
    ptSt: integer("pt_st"),
    total: integer("total"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [uniqueIndex("employment_outcomes_uq").on(t.reportId, t.dimension, t.category)],
);

// ── Bar passage ─────────────────────────────────────────────────────────────

export const barPassageReports = pgTable(
  "bar_passage_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    reportYear: integer("report_year").notNull(),
    kind: barReportKind("kind").notNull(),
    /** Calendar year of graduation for the cohort measured. */
    graduationYear: integer("graduation_year").notNull(),
    graduates: integer("graduates"),
    didNotTake: integer("did_not_take"),
    noInformation: integer("no_information"),
    priorYearFirstTimeTakers: integer("prior_year_first_time_takers"),
    tookBeforeGraduation: integer("took_before_graduation"),
    tookAfterGraduation: integer("took_after_graduation"),
    takers: integer("takers"),
    passers: integer("passers"),
    alternativePathways: integer("alternative_pathways"),
    passPct: numeric("pass_pct", { precision: 6, scale: 2, mode: "number" }),
    /** Weighted average of the jurisdictions' pass rates (first-time only). */
    weightedJurisdictionPct: numeric("weighted_jurisdiction_pct", {
      precision: 6,
      scale: 2,
      mode: "number",
    }),
    differencePct: numeric("difference_pct", { precision: 6, scale: 2, mode: "number" }),
    passPctInclAltPathways: numeric("pass_pct_incl_alt_pathways", {
      precision: 6,
      scale: 2,
      mode: "number",
    }),
    /** Ultimate passage measurement window, e.g. "within two years of graduation". */
    measurementPeriod: text("measurement_period"),
    ...provenanceColumns(),
  },
  (t) => [uniqueIndex("bar_passage_reports_uq").on(t.lawSchoolId, t.reportYear, t.kind)],
);

export const barPassageOutcomes = pgTable(
  "bar_passage_outcomes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reportId: uuid("report_id")
      .notNull()
      .references(() => barPassageReports.id, { onDelete: "cascade" }),
    jurisdiction: text("jurisdiction").notNull(),
    takers: integer("takers"),
    passers: integer("passers"),
    passPct: numeric("pass_pct", { precision: 6, scale: 2, mode: "number" }),
    jurisdictionPct: numeric("jurisdiction_pct", { precision: 6, scale: 2, mode: "number" }),
    differencePct: numeric("difference_pct", { precision: 6, scale: 2, mode: "number" }),
  },
  (t) => [uniqueIndex("bar_passage_outcomes_uq").on(t.reportId, t.jurisdiction)],
);

// ── Programs ────────────────────────────────────────────────────────────────

/**
 * Normalized program taxonomy. `programs.kind` references `key`. Categories keep degree
 * types (J.D. formats, post-J.D., non-J.D. master's, certificates, joint degrees) apart from
 * curricular and experiential offerings, and apart from areas of law.
 */
export const programTypes = pgTable(
  "program_types",
  {
    key: text("key").primaryKey(),
    name: text("name").notNull(),
    pluralName: text("plural_name").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    /** How the ABA Council's authority relates to this type (approval vs. acquiescence). */
    abaRelationship: text("aba_relationship"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "program_types_category",
      sql`${t.category} in ('jd_format','post_jd','non_jd_masters','certificate','joint_degree','curricular','experiential','center','cocurricular','other')`,
    ),
  ],
);

/**
 * A structured academic or experiential offering published on a school's own website.
 * Programs are never deleted when a school stops listing them: `status` becomes "removed"
 * and `removedAt` records when, so history and provenance survive.
 */
export const programs = pgTable(
  "programs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    kind: text("kind")
      .notNull()
      .references(() => programTypes.key),
    name: text("name").notNull(),
    description: text("description"),
    partnerDegree: text("partner_degree"), // e.g. "MBA" for a J.D./MBA
    /** Normalized pairing for joint degrees, e.g. "J.D./M.B.A.". */
    degreePairing: text("degree_pairing"),
    url: text("url"),
    /** The official page the program was read from. */
    sourceUrl: text("source_url"),
    /** Verbatim text on that page naming the program. */
    evidenceExcerpt: text("evidence_excerpt"),
    status: text("status").notNull().default("active"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("programs_uq").on(t.lawSchoolId, t.kind, t.name),
    index("programs_kind_idx").on(t.kind),
    index("programs_pairing_idx").on(t.degreePairing),
    check("programs_status", sql`${t.status} in ('active','removed')`),
    index("programs_search_idx").using(
      "gin",
      sql`to_tsvector('english', ${t.name} || ' ' || coalesce(${t.description}, ''))`,
    ),
  ],
);
