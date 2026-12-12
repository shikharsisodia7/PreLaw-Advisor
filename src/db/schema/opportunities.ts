import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUser } from "./auth";
import { verificationStatus } from "./enums";
import { practiceAreas } from "./taxonomy";

/*
 * Prelaw Experience Finder (drizzle/0015_opportunities.sql). Candidates are leads; only a
 * reviewer-verified, administrator-published `legal_opportunities` row is ever shown publicly.
 */

export const OPPORTUNITY_CATEGORIES = [
  "law_firm_internship",
  "undergraduate_legal_internship",
  "paralegal",
  "legal_assistant",
  "judicial_internship",
  "court_internship",
  "prosecutor_internship",
  "public_defender_internship",
  "government_internship",
  "congressional_internship",
  "legislative_internship",
  "legal_aid_volunteer",
  "human_rights",
  "civil_rights",
  "public_interest",
  "policy_research",
  "undergraduate_research",
  "law_school_summer_program",
  "attorney_shadowing",
  "mentorship",
  "mock_trial",
  "debate",
  "prelaw_society",
  "legal_technology",
  "compliance_internship",
  "regulatory_affairs",
  "summer_fellowship",
  "prelaw_pipeline",
  "court_volunteer",
  "other",
] as const;
export type OpportunityCategory = (typeof OPPORTUNITY_CATEGORIES)[number];

export const EMPLOYER_TYPES = [
  "law_firm",
  "court",
  "government",
  "prosecutor",
  "public_defender",
  "legislature",
  "nonprofit",
  "legal_aid",
  "university",
  "law_school",
  "corporation",
  "bar_association",
  "other",
] as const;
export type EmployerType = (typeof EMPLOYER_TYPES)[number];

export const SOURCE_TYPES = [
  "employer_page",
  "court",
  "government",
  "legislature",
  "university",
  "nonprofit",
  "bar_association",
  "aggregator",
  "other",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export type WorkMode = "in_person" | "remote" | "hybrid" | "unknown";
export type Compensation =
  "paid" | "unpaid" | "stipend" | "academic_credit" | "varies" | "not_published";
export type Commitment = "full_time" | "part_time" | "varies" | "unknown";
export type DeadlineKind = "fixed" | "rolling" | "not_published";
export type Availability = "accepting" | "upcoming" | "closed" | "unknown";
/** Whether the program runs again each cycle (drizzle/0033). */
export type Recurrence = "recurring" | "one_time" | "unknown";
export type PublicationStatus =
  "draft" | "in_review" | "published" | "unpublished" | "rejected" | "archived";
export type CandidateOrigin = "discovery" | "student_suggestion" | "admin_entry" | "reverification";
export type CandidateStatus =
  "new" | "in_review" | "needs_info" | "approved" | "rejected" | "duplicate";
export type FetchStatus = "ok" | "not_found" | "blocked_robots" | "blocked" | "error" | "skipped";
export type VerificationResult =
  "confirmed" | "changed" | "closed" | "not_found" | "fetch_failed" | "blocked";
export type ReviewAction =
  | "candidate_created"
  | "marked_duplicate"
  | "needs_info"
  | "rejected"
  | "approved"
  | "edited"
  | "verified"
  | "published"
  | "unpublished"
  | "reverified"
  | "marked_closed"
  | "reopened"
  | "archived"
  | "note"
  | "report_received"
  | "edit_proposed"
  | "edit_approved"
  | "edit_rejected"
  | "expired";
export type SavedOpportunityStatus =
  | "interested"
  | "applying"
  | "applied"
  | "interviewing"
  | "offer"
  | "accepted"
  | "not_selected"
  | "not_pursuing";
export type RevisionStatus = "pending" | "approved" | "rejected" | "superseded";
/** Results an automated fetch can record (never "closed": only a person closes a listing). */
export type AutoCheckResult = Exclude<VerificationResult, "closed">;

const arr = (name: string) =>
  text(name)
    .array()
    .notNull()
    .default(sql`'{}'::text[]`);
const ts = (name: string) => timestamp(name, { withTimezone: true });

export const opportunitySources = pgTable("opportunity_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  organization: text("organization").notNull(),
  name: text("name").notNull(),
  url: text("url").notNull().unique(),
  sourceType: text("source_type").$type<SourceType>().notNull(),
  /** 1 = the organization's own official page … 8 = labeled secondary source. */
  authorityLevel: smallint("authority_level").notNull(),
  automatedAccess: text("automated_access")
    .$type<"allowed" | "disallowed" | "unknown">()
    .notNull()
    .default("unknown"),
  termsNote: text("terms_note"),
  verificationFrequencyDays: integer("verification_frequency_days").notNull().default(30),
  lastCheckedAt: ts("last_checked_at"),
  lastSuccessAt: ts("last_success_at"),
  lastFailureAt: ts("last_failure_at"),
  lastFailureReason: text("last_failure_reason"),
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),
  active: boolean("active").notNull().default(true),
  notes: text("notes"),
  createdBy: text("created_by").references(() => authUser.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const legalOpportunities = pgTable(
  "legal_opportunities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    organization: text("organization").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    category: text("category").$type<OpportunityCategory>().notNull(),
    employerType: text("employer_type").$type<EmployerType>().notNull(),
    city: text("city"),
    state: text("state"),
    country: text("country").notNull().default("US"),
    workMode: text("work_mode").$type<WorkMode>().notNull().default("unknown"),
    compensation: text("compensation").$type<Compensation>().notNull().default("not_published"),
    compensationText: text("compensation_text"),
    /** Any of summer, fall, winter, spring. */
    terms: arr("terms"),
    commitment: text("commitment").$type<Commitment>().notNull().default("unknown"),
    eligibilityText: text("eligibility_text"),
    /** Any of first_year, sophomore, junior, senior, graduate, recent_graduate. */
    classYears: arr("class_years"),
    undergradEligible: text("undergrad_eligible")
      .$type<"yes" | "no" | "unclear">()
      .notNull()
      .default("unclear"),
    majorRequirements: text("major_requirements"),
    experienceRequirements: text("experience_requirements"),
    /** Date-only. Never round-trip through Date/UTC. */
    deadline: date("deadline"),
    deadlineKind: text("deadline_kind").$type<DeadlineKind>().notNull().default("not_published"),
    deadlineText: text("deadline_text"),
    /** The application cycle the deadline belongs to, as the page names it ("Summer 2027"). */
    cycle: text("cycle"),
    /** A recurring program is never "accepting" unless its current cycle was verified open. */
    recurrence: text("recurrence").$type<Recurrence>().notNull().default("unknown"),
    /** When the automated expiration job closed the listing (fixed deadline passed). */
    expiredAt: ts("expired_at"),
    applicationUrl: text("application_url"),
    sourceUrl: text("source_url").notNull(),
    sourceId: uuid("source_id").references(() => opportunitySources.id, { onDelete: "set null" }),
    sourceAuthority: smallint("source_authority").notNull(),
    evidenceExcerpt: text("evidence_excerpt"),
    retrievedAt: ts("retrieved_at").notNull(),
    lastVerifiedAt: ts("last_verified_at"),
    verifiedBy: text("verified_by").references(() => authUser.id, { onDelete: "set null" }),
    availability: text("availability").$type<Availability>().notNull().default("unknown"),
    verificationStatus: verificationStatus("verification_status")
      .notNull()
      .default("pending_review"),
    publicationStatus: text("publication_status")
      .$type<PublicationStatus>()
      .notNull()
      .default("draft"),
    publishedAt: ts("published_at"),
    publishedBy: text("published_by").references(() => authUser.id, { onDelete: "set null" }),
    dedupeKey: text("dedupe_key").notNull(),
    consecutiveCheckFailures: integer("consecutive_check_failures").notNull().default(0),
    nextCheckDue: date("next_check_due"),
    /** Latest automated fetch (drizzle/0026). Never a verification: see lastVerifiedAt. */
    lastAutoCheckAt: ts("last_auto_check_at"),
    lastAutoCheckResult: text("last_auto_check_result").$type<AutoCheckResult>(),
    createdBy: text("created_by").references(() => authUser.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("legal_opportunities_public_idx").on(t.publicationStatus, t.category, t.state),
    index("legal_opportunities_dedupe_idx").on(t.dedupeKey),
  ],
);

export const legalOpportunityPracticeAreas = pgTable(
  "legal_opportunity_practice_areas",
  {
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => legalOpportunities.id, { onDelete: "cascade" }),
    practiceAreaId: uuid("practice_area_id")
      .notNull()
      .references(() => practiceAreas.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.opportunityId, t.practiceAreaId] })],
);

export const opportunityCandidates = pgTable(
  "opportunity_candidates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    origin: text("origin").$type<CandidateOrigin>().notNull(),
    status: text("status").$type<CandidateStatus>().notNull().default("new"),
    sourceId: uuid("source_id").references(() => opportunitySources.id, { onDelete: "set null" }),
    organization: text("organization"),
    title: text("title"),
    url: text("url").notNull(),
    /** Unverified field values as discovered or suggested. Never shown publicly. */
    proposed: jsonb("proposed").$type<Record<string, unknown>>().notNull().default({}),
    dedupeKey: text("dedupe_key"),
    duplicateOfOpportunityId: uuid("duplicate_of_opportunity_id").references(
      () => legalOpportunities.id,
      { onDelete: "set null" },
    ),
    duplicateOfCandidateId: uuid("duplicate_of_candidate_id").references(
      (): AnyPgColumn => opportunityCandidates.id,
      { onDelete: "set null" },
    ),
    opportunityId: uuid("opportunity_id").references(() => legalOpportunities.id, {
      onDelete: "set null",
    }),
    fetchStatus: text("fetch_status").$type<FetchStatus>(),
    httpStatus: integer("http_status"),
    checkedAt: ts("checked_at"),
    evidenceExcerpt: text("evidence_excerpt"),
    submittedBy: text("submitted_by").references(() => authUser.id, { onDelete: "set null" }),
    reviewerId: text("reviewer_id").references(() => authUser.id, { onDelete: "set null" }),
    reviewerNote: text("reviewer_note"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("opportunity_candidates_status_idx").on(t.status, t.createdAt),
    index("opportunity_candidates_dedupe_idx").on(t.dedupeKey),
  ],
);

export const opportunityVerifications = pgTable(
  "opportunity_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => legalOpportunities.id, { onDelete: "cascade" }),
    checkedAt: ts("checked_at").notNull().defaultNow(),
    method: text("method").$type<"automated_fetch" | "manual">().notNull(),
    httpStatus: integer("http_status"),
    result: text("result").$type<VerificationResult>().notNull(),
    note: text("note"),
    actorId: text("actor_id").references(() => authUser.id, { onDelete: "set null" }),
  },
  (t) => [index("opportunity_verifications_idx").on(t.opportunityId, t.checkedAt)],
);

/** Append-only (a database trigger rejects UPDATE and DELETE). */
export const opportunityReviewActions = pgTable(
  "opportunity_review_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    opportunityId: uuid("opportunity_id").references(() => legalOpportunities.id, {
      onDelete: "set null",
    }),
    candidateId: uuid("candidate_id").references(() => opportunityCandidates.id, {
      onDelete: "set null",
    }),
    actorId: text("actor_id").references(() => authUser.id, { onDelete: "set null" }),
    action: text("action").$type<ReviewAction>().notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    note: text("note"),
    diff: jsonb("diff").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("opportunity_review_actions_opp_idx").on(t.opportunityId, t.createdAt),
    index("opportunity_review_actions_cand_idx").on(t.candidateId, t.createdAt),
  ],
);

/**
 * A reviewer's edit to a published listing, held until an administrator approves or rejects it
 * (drizzle/0026). The live listing is unchanged while a revision is pending.
 */
export const opportunityListingRevisions = pgTable(
  "opportunity_listing_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => legalOpportunities.id, { onDelete: "cascade" }),
    status: text("status").$type<RevisionStatus>().notNull().default("pending"),
    /** Full validated listing columns plus practiceAreaIds, as submitted. */
    proposed: jsonb("proposed").$type<Record<string, unknown>>().notNull(),
    /** { field: { from, to } } against the live listing at submission. */
    diff: jsonb("diff").$type<Record<string, { from: unknown; to: unknown }>>().notNull(),
    submittedBy: text("submitted_by").references(() => authUser.id, { onDelete: "set null" }),
    submittedAt: ts("submitted_at").notNull().defaultNow(),
    decidedBy: text("decided_by").references(() => authUser.id, { onDelete: "set null" }),
    decidedAt: ts("decided_at"),
    decisionNote: text("decision_note"),
  },
  (t) => [index("opportunity_listing_revisions_status_idx").on(t.status, t.submittedAt)],
);

export const savedOpportunities = pgTable(
  "saved_opportunities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => legalOpportunities.id, { onDelete: "cascade" }),
    status: text("status").$type<SavedOpportunityStatus>().notNull().default("interested"),
    notes: text("notes"),
    /** The student's own target date (date-only), e.g. when they plan to submit. */
    ownDeadline: date("own_deadline"),
    /** When the student says they applied (date-only). */
    appliedOn: date("applied_on"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("saved_opportunities_uq").on(t.userId, t.opportunityId)],
);
