import type { PgTable } from "drizzle-orm/pg-core";
import * as s from "@/db/schema";

/**
 * Canonical fact tables that the review queue and manual overrides may modify, keyed by
 * their SQL name. Anything not listed here cannot be changed through the admin tools.
 */
export const ENTITY_TABLES: Record<
  string,
  { table: PgTable; provenance: boolean; childTable?: PgTable }
> = {
  law_schools: { table: s.lawSchools, provenance: false },
  aba509_basics: { table: s.aba509Basics, provenance: true },
  admissions_statistics: { table: s.admissionsStatistics, provenance: true },
  enrollment_statistics: { table: s.enrollmentStatistics, provenance: true },
  enrollment_demographics: { table: s.enrollmentDemographics, provenance: true },
  scholarship_statistics: { table: s.scholarshipStatistics, provenance: true },
  conditional_scholarship_statistics: {
    table: s.conditionalScholarshipStatistics,
    provenance: true,
  },
  tuition_costs: { table: s.tuitionCosts, provenance: true },
  cost_of_attendance_components: { table: s.costOfAttendanceComponents, provenance: true },
  attrition_statistics: { table: s.attritionStatistics, provenance: true },
  transfer_statistics: { table: s.transferStatistics, provenance: true },
  faculty_statistics: { table: s.facultyStatistics, provenance: true },
  curricular_statistics: { table: s.curricularStatistics, provenance: true },
  employment_reports: {
    table: s.employmentReports,
    provenance: true,
    childTable: s.employmentOutcomes,
  },
  employment_outcomes: { table: s.employmentOutcomes, provenance: false },
  bar_passage_reports: {
    table: s.barPassageReports,
    provenance: true,
    childTable: s.barPassageOutcomes,
  },
  bar_passage_outcomes: { table: s.barPassageOutcomes, provenance: false },
  admissions_requirements: { table: s.admissionsRequirements, provenance: true },
  application_deadlines: { table: s.applicationDeadlines, provenance: true },
  essay_prompts: { table: s.essayPrompts, provenance: true },
  test_policies: { table: s.testPolicies, provenance: true },
  recommendation_requirements: { table: s.recommendationRequirements, provenance: true },
  programs: { table: s.programs, provenance: true },
  program_practice_area_links: { table: s.programPracticeAreaLinks, provenance: true },
};

export const CHILD_TABLES: Record<string, PgTable> = {
  employment_outcomes: s.employmentOutcomes,
  bar_passage_outcomes: s.barPassageOutcomes,
};
