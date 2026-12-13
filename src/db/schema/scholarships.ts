import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUser } from "./auth";
import { verificationStatus } from "./enums";
import { practiceAreas } from "./taxonomy";

/*
 * Scholarship Finder (drizzle/0012 created `external_scholarships`; drizzle/0031 extends it).
 * A scholarship is public only when verified: a person read the provider's own page and the
 * evidence excerpts are stored. Availability is derived from the dates at read time
 * (src/lib/scholarships/status.ts), never trusted from a stored flag alone.
 */

export const SPONSOR_TYPES = [
  "national_bar",
  "state_bar",
  "local_bar",
  "bar_foundation",
  "affinity_bar",
  "professional_org",
  "public_interest",
  "government",
  "foundation",
  "other",
] as const;
export type SponsorType = (typeof SPONSOR_TYPES)[number];

export const AUDIENCE_STAGES = [
  "prelaw",
  "incoming_1l",
  "1l",
  "2l",
  "3l",
  "bar_applicant",
] as const;
export type AudienceStage = (typeof AUDIENCE_STAGES)[number];

export const GEOGRAPHY_SCOPES = ["national", "state", "regional", "local"] as const;
export type GeographyScope = (typeof GEOGRAPHY_SCOPES)[number];

export const SCHOLARSHIP_DEADLINE_KINDS = [
  "fixed",
  "rolling",
  "text_only",
  "not_published",
] as const;
export type ScholarshipDeadlineKind = (typeof SCHOLARSHIP_DEADLINE_KINDS)[number];

export const RECURRENCES = ["annual", "one_time", "irregular"] as const;
export type ScholarshipRecurrence = (typeof RECURRENCES)[number];

/** What a reviewer read on the provider's page. The public status is derived from dates too. */
export const RECORDED_AVAILABILITY = [
  "accepting",
  "upcoming",
  "closed",
  "discontinued",
  "unknown",
] as const;
export type RecordedAvailability = (typeof RECORDED_AVAILABILITY)[number];

export const SAVED_SCHOLARSHIP_STATUSES = [
  "interested",
  "preparing",
  "submitted",
  "awarded",
  "not_awarded",
] as const;
export type SavedScholarshipStatus = (typeof SAVED_SCHOLARSHIP_STATUSES)[number];

export type ScholarshipEvidence = Partial<
  Record<"amount" | "eligibility" | "deadline" | "opening" | "other", string>
>;
export type ScholarshipAutoCheckResult =
  "confirmed" | "changed" | "not_found" | "blocked" | "fetch_failed";
export type ScholarshipCheckResult =
  ScholarshipAutoCheckResult | "expired" | "withdrawn" | "discontinued" | "restored";

const ts = (name: string) => timestamp(name, { withTimezone: true });
const arr = (name: string) =>
  text(name)
    .array()
    .notNull()
    .default(sql`'{}'::text[]`);

export const externalScholarships = pgTable(
  "external_scholarships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    /** The sponsoring organization. */
    provider: text("provider").notNull(),
    sponsorType: text("sponsor_type").$type<SponsorType>().notNull().default("other"),
    /**
     * The provider's page a reviewer read. Stored in the original `url` column, which the
     * previous release still reads, so 0031 can be applied before this release is deployed.
     */
    sourceUrl: text("url").notNull(),
    /** Where to apply, when the provider names a different page. */
    applicationUrl: text("application_url"),
    amountText: text("amount_text"),
    /** Only when the provider states dollar figures. */
    amountMinUsd: integer("amount_min_usd"),
    amountMaxUsd: integer("amount_max_usd"),
    eligibility: text("eligibility"),
    academicRequirements: text("academic_requirements"),
    geographyScope: text("geography_scope").$type<GeographyScope>().notNull().default("national"),
    /** USPS codes when the provider limits the scholarship to places. */
    geographyStates: arr("geography_states"),
    geographyNote: text("geography_note"),
    audienceStages: arr("audience_stages").$type<AudienceStage[]>(),
    renewable: boolean("renewable"),
    /** Date-only. Never round-trip through Date/UTC. */
    opensOn: date("opens_on", { mode: "string" }),
    opensText: text("opens_text"),
    /** Date-only. Never round-trip through Date/UTC. */
    deadline: date("deadline", { mode: "string" }),
    deadlineKind: text("deadline_kind")
      .$type<ScholarshipDeadlineKind>()
      .notNull()
      .default("not_published"),
    /** The deadline as the provider printed it. */
    deadlineText: text("deadline_text"),
    /** The cycle or award year the deadline belongs to, as printed (e.g. "2027", "2026-2027"). */
    deadlineCycle: text("deadline_cycle"),
    recurrence: text("recurrence").$type<ScholarshipRecurrence>(),
    availability: text("availability").$type<RecordedAvailability>().notNull().default("unknown"),
    /** Joined evidence (kept from 0012) and the excerpts by field. */
    evidenceExcerpt: text("evidence_excerpt"),
    evidence: jsonb("evidence").$type<ScholarshipEvidence>().notNull().default({}),
    fetchMethod: text("fetch_method").$type<"crawler" | "webfetch" | "manual">(),
    retrievedAt: ts("retrieved_at").notNull(),
    lastVerifiedAt: ts("last_verified_at"),
    verificationStatus: verificationStatus("verification_status").notNull().default("unverified"),
    reviewedBy: text("reviewed_by"),
    reviewNote: text("review_note"),
    /** The day the expiry job saw the deadline pass (operational; status comes from the date). */
    expiredOn: date("expired_on", { mode: "string" }),
    pageTextHash: text("page_text_hash"),
    lastAutoCheckAt: ts("last_auto_check_at"),
    lastAutoCheckResult: text("last_auto_check_result").$type<ScholarshipAutoCheckResult>(),
    consecutiveCheckFailures: integer("consecutive_check_failures").notNull().default(0),
    needsReview: boolean("needs_review").notNull().default(false),
    needsReviewReason: text("needs_review_reason"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("external_scholarships_status_idx").on(t.verificationStatus),
    index("external_scholarships_deadline_idx").on(t.verificationStatus, t.deadline),
  ],
);

export const externalScholarshipPracticeAreas = pgTable(
  "external_scholarship_practice_areas",
  {
    scholarshipId: uuid("scholarship_id")
      .notNull()
      .references(() => externalScholarships.id, { onDelete: "cascade" }),
    practiceAreaId: uuid("practice_area_id")
      .notNull()
      .references(() => practiceAreas.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.scholarshipId, t.practiceAreaId] })],
);

/** Previous values of every change (reviewer-only). */
export const externalScholarshipRevisions = pgTable(
  "external_scholarship_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scholarshipId: uuid("scholarship_id")
      .notNull()
      .references(() => externalScholarships.id, { onDelete: "cascade" }),
    origin: text("origin").$type<"seed" | "admin" | "expiry">().notNull(),
    previous: jsonb("previous").$type<Record<string, unknown>>().notNull(),
    diff: jsonb("diff").$type<Record<string, { from: unknown; to: unknown }>>().notNull(),
    actor: text("actor"),
    note: text("note"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("external_scholarship_revisions_idx").on(t.scholarshipId, t.createdAt)],
);

/** Automated re-checks, expiry events and manual checks (reviewer-only). */
export const externalScholarshipChecks = pgTable(
  "external_scholarship_checks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scholarshipId: uuid("scholarship_id")
      .notNull()
      .references(() => externalScholarships.id, { onDelete: "cascade" }),
    checkedAt: ts("checked_at").notNull().defaultNow(),
    method: text("method").$type<"automated_fetch" | "expiry_job" | "manual">().notNull(),
    result: text("result").$type<ScholarshipCheckResult>().notNull(),
    httpStatus: integer("http_status"),
    finalUrl: text("final_url"),
    missingEvidence: arr("missing_evidence"),
    note: text("note"),
    actor: text("actor"),
  },
  (t) => [index("external_scholarship_checks_idx").on(t.scholarshipId, t.checkedAt)],
);

/** Private (RLS): a student's saved scholarships and where each application stands. */
export const savedScholarships = pgTable(
  "saved_scholarships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    scholarshipId: uuid("scholarship_id")
      .notNull()
      .references(() => externalScholarships.id, { onDelete: "cascade" }),
    status: text("status").$type<SavedScholarshipStatus>().notNull().default("interested"),
    notes: text("notes"),
    /** The student's own target date. Date-only. */
    myDeadline: date("my_deadline", { mode: "string" }),
    /** What the student recorded winning (status "awarded" only). */
    awardAmountUsd: integer("award_amount_usd"),
    awardNote: text("award_note"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("saved_scholarships_uq").on(t.userId, t.scholarshipId)],
);
