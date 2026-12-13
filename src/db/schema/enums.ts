import { pgEnum } from "drizzle-orm/pg-core";

/**
 * Accreditation status as published by the ABA Council list (markers "+", "*", "**")
 * or, for non-ABA schools, by a state authority. Never inferred.
 */
export const accreditationStatus = pgEnum("accreditation_status", [
  "aba_approved",
  "aba_provisional",
  "aba_probation",
  "aba_teach_out",
  "state_accredited",
  "unaccredited",
  "closed",
]);

/** Whether a school is a live directory entry — independent of data verification. */
export const directoryStatus = pgEnum("directory_status", ["active", "inactive", "needs_review"]);

export const institutionType = pgEnum("institution_type", ["public", "private"]);

/**
 * Verification lifecycle for every sourced fact.
 * - verified: passed deterministic validation against an official source, or approved by an admin
 * - unverified: stored from an official source but not yet validated
 * - pending_review: candidate value awaiting admin review
 * - parse_failed: the source was retrieved but could not be parsed reliably
 * - rejected: reviewed and rejected
 * - superseded: replaced by a newer observation for the same effective year/cycle
 */
export const verificationStatus = pgEnum("verification_status", [
  "verified",
  "unverified",
  "pending_review",
  "parse_failed",
  "rejected",
  "superseded",
]);

export const cohort = pgEnum("cohort", ["all", "full_time", "part_time"]);

export const barReportKind = pgEnum("bar_report_kind", ["first_time", "ultimate"]);

export const ingestionJob = pgEnum("ingestion_job", [
  "schools",
  "aba509",
  "employment",
  "bar",
  "admissions",
  "verify",
  "coverage",
  "majors",
  "practice_areas",
  "programs",
  "world_schools",
  "state_bar_schools",
  "careers",
  "opportunities",
  "bar_jurisdictions",
  "interview_questions",
  "scholarships",
  "resources",
  "bar_requirements",
]);

export const runStatus = pgEnum("run_status", ["running", "succeeded", "partial", "failed"]);

export const changeStatus = pgEnum("change_status", [
  "auto_approved",
  "pending",
  "approved",
  "rejected",
  "superseded",
]);

export const deadlineKind = pgEnum("deadline_kind", [
  "application_open",
  "priority",
  "regular",
  "final",
  "early_decision",
  "early_decision_2",
  "rolling",
  "scholarship",
  "financial_aid",
  "seat_deposit",
  "second_deposit",
  "other",
]);

export const essayKind = pgEnum("essay_kind", [
  "personal_statement",
  "diversity",
  "why_school",
  "addendum",
  "optional",
  "supplemental",
  "character_fitness",
  "other",
]);

export const requirementLevel = pgEnum("requirement_level", [
  "required",
  "optional",
  "conditional",
]);

export const testKind = pgEnum("test_kind", ["lsat", "gre", "jd_next", "other"]);

export const costComponent = pgEnum("cost_component", [
  "tuition",
  "mandatory_fees",
  "books_supplies",
  "housing_food",
  "living_on_campus",
  "living_off_campus",
  "living_at_home",
  "transportation",
  "personal",
  "health_insurance",
  "loan_fees",
  "other",
  "total_coa",
]);

export const residency = pgEnum("residency", ["resident", "nonresident", "any"]);
export const tuitionBasis = pgEnum("tuition_basis", ["annual", "per_credit"]);
export const programTrack = pgEnum("program_track", ["full_time", "part_time", "other"]);

// ── Applicant workspace ─────────────────────────────────────────────────────

export const savedSchoolStatus = pgEnum("saved_school_status", [
  "researching",
  "considering",
  "applying",
  "submitted",
  "complete",
  "interview",
  "waitlisted",
  "admitted",
  "rejected",
  "withdrawn",
  "deposited",
  "attending",
]);

export const applicationStatus = pgEnum("application_status", [
  "planning",
  "in_progress",
  "ready_to_submit",
  "submitted",
  "complete",
  "under_review",
  "interview",
  "interview_completed",
  "waitlisted",
  "deferred",
  "admitted",
  "rejected",
  "withdrawn",
  "deposited",
  "attending",
]);

export const checklistStatus = pgEnum("checklist_status", [
  "not_started",
  "in_progress",
  "waiting",
  "ready",
  "submitted",
  "complete",
  "not_applicable",
]);

export const checklistSource = pgEnum("checklist_source", ["requirement", "custom"]);

export const essayStatus = pgEnum("essay_status", ["not_started", "drafting", "revising", "final"]);

export const recommendationStatus = pgEnum("recommendation_status", [
  "planned",
  "requested",
  "confirmed",
  "submitted",
  "complete",
]);

export const documentKind = pgEnum("document_kind", [
  "resume",
  "personal_statement",
  "supplemental_essay",
  "addendum",
  "transcript_unofficial",
  "scholarship_letter",
  "decision_letter",
  "other",
]);

export const decisionOutcome = pgEnum("decision_outcome", [
  "admitted",
  "rejected",
  "waitlisted",
  "deferred",
  "held",
  "withdrawn",
]);

export const scholarshipType = pgEnum("scholarship_type", [
  "merit",
  "need_based",
  "named",
  "conditional_merit",
  "other",
]);

export const userDeadlineSource = pgEnum("user_deadline_source", ["user", "official"]);

export const ftPtPreference = pgEnum("ft_pt_preference", ["full_time", "part_time", "either"]);

export const appRole = pgEnum("app_role", ["admin", "data_reviewer"]);
