import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { authUser } from "./auth";
import {
  applicationStatus,
  checklistSource,
  checklistStatus,
  deadlineKind,
  decisionOutcome,
  documentKind,
  essayKind,
  essayStatus,
  ftPtPreference,
  programTrack,
  recommendationStatus,
  savedSchoolStatus,
  scholarshipType,
  userDeadlineSource,
} from "./enums";
import { admissionsCycles, applicationDeadlines, essayPrompts } from "./admissions";
import { lawSchools } from "./schools";

/*
 * Every table in this file is private applicant data. Each carries `user_id` directly (even
 * child tables) so Postgres row-level security can enforce ownership with a single equality
 * check, independent of application code. See drizzle/0001_rls.sql.
 */

export type LetterSchoolStatus = "to_assign" | "assigned_in_lsac" | "received";

export type AttemptKind = "official" | "practice" | "diagnostic" | "simulated";
export type TestFormat = "current" | "pre_2024_with_ar" | "unknown";
export type AttemptStatus = "completed" | "incomplete" | "cancelled" | "absent" | "scheduled";

const owner = () =>
  text("user_id")
    .notNull()
    .references(() => authUser.id, { onDelete: "cascade" });

const timestamps = () => ({
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const applicantProfiles = pgTable(
  "applicant_profiles",
  {
    userId: owner().primaryKey(),
    fullName: text("full_name"),
    graduationYear: integer("graduation_year"),
    undergraduateInstitution: text("undergraduate_institution"),
    undergraduateMajor: text("undergraduate_major"),
    casGpa: numeric("cas_gpa", { precision: 4, scale: 2, mode: "number" }),
    selfReportedGpa: numeric("self_reported_gpa", { precision: 4, scale: 2, mode: "number" }),
    cycleId: uuid("cycle_id").references(() => admissionsCycles.id),
    preferredRegions: text("preferred_regions")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    preferredStates: text("preferred_states")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    careerInterests: text("career_interests")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /**
     * Where the applicant hopes to work (large firm, government, in-house …). Kept apart from
     * areas of law, which live in `applicant_practice_interests`. `careerInterests` above is
     * the pre-taxonomy field and is retained unmodified.
     */
    careerSettings: text("career_settings")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Any of full_time, part_time, distance. */
    formatPreferences: text("format_preferences")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** NCBE jurisdiction codes chosen on /bar-planning (at most 12, drizzle/0022_bar_targets.sql). */
    barTargetJurisdictions: text("bar_target_jurisdictions")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    ftPtPreference: ftPtPreference("ft_pt_preference"),
    desiredStartYear: integer("desired_start_year"),
    annualBudget: numeric("annual_budget", { precision: 10, scale: 0, mode: "number" }),
    /** The student's own goals (drizzle/0030). Private; not an advisor sharing category. */
    goals: text("goals"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [
    check("profile_gpa_range", sql`(${t.casGpa} is null or ${t.casGpa} between 0 and 4.33)`),
    check("profile_goals_len", sql`(${t.goals} is null or char_length(${t.goals}) <= 2000)`),
    check(
      "profile_sr_gpa_range",
      sql`(${t.selfReportedGpa} is null or ${t.selfReportedGpa} between 0 and 4.33)`,
    ),
  ],
);

export const applicantTestScores = pgTable(
  "applicant_test_scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    test: text("test").notNull(), // lsat | gre | mpre | jd_next
    lsatScore: integer("lsat_score"),
    greVerbal: integer("gre_verbal"),
    greQuant: integer("gre_quant"),
    greWriting: numeric("gre_writing", { precision: 2, scale: 1, mode: "number" }),
    testDate: date("test_date"),
    isPlanned: boolean("is_planned").notNull().default(false),
    /** official | practice | diagnostic | simulated. Only the LSAT has non-official kinds. */
    attemptKind: text("attempt_kind").$type<AttemptKind>().notNull().default("official"),
    /** current | pre_2024_with_ar (had Analytical Reasoning) | unknown. */
    testFormat: text("test_format").$type<TestFormat>().notNull().default("unknown"),
    provider: text("provider"),
    testName: text("test_name"),
    timed: boolean("timed"),
    attemptStatus: text("attempt_status").$type<AttemptStatus>().notNull().default("completed"),
    writingCompleted: boolean("writing_completed"),
    notes: text("notes"),
    /** Student-entered: what they checked the score against (e.g. their LSAC score report). */
    verificationSource: text("verification_source"),
    verifiedOn: date("verified_on"),
    mpreScore: integer("mpre_score"),
    /** JD-Next scaled score, 400-1,000 in 10-point increments (official attempts only). */
    jdNextScore: integer("jd_next_score"),
    ...timestamps(),
  },
  (t) => [
    index("applicant_test_scores_user_idx").on(t.userId),
    index("applicant_test_scores_kind_idx").on(t.userId, t.test, t.attemptKind, t.testDate),
    check("test_kind", sql`${t.test} in ('lsat','gre','mpre','jd_next')`),
    check(
      "jd_next_range",
      sql`(${t.jdNextScore} is null or (${t.jdNextScore} between 400 and 1000 and ${t.jdNextScore} % 10 = 0))`,
    ),
    check("jd_next_score_test", sql`(${t.jdNextScore} is null or ${t.test} = 'jd_next')`),
    check(
      "test_attempt_kind",
      sql`${t.attemptKind} in ('official','practice','diagnostic','simulated')`,
    ),
    check("test_format_kind", sql`${t.testFormat} in ('current','pre_2024_with_ar','unknown')`),
    check(
      "test_attempt_status",
      sql`${t.attemptStatus} in ('completed','incomplete','cancelled','absent','scheduled')`,
    ),
    check("mpre_range", sql`(${t.mpreScore} is null or ${t.mpreScore} between 50 and 150)`),
    check("test_notes_len", sql`(${t.notes} is null or char_length(${t.notes}) <= 4000)`),
    check("test_non_lsat_official", sql`(${t.test} = 'lsat' or ${t.attemptKind} = 'official')`),
    check("lsat_range", sql`(${t.lsatScore} is null or ${t.lsatScore} between 120 and 180)`),
    check("gre_verbal_range", sql`(${t.greVerbal} is null or ${t.greVerbal} between 130 and 170)`),
    check("gre_quant_range", sql`(${t.greQuant} is null or ${t.greQuant} between 130 and 170)`),
    check("gre_writing_range", sql`(${t.greWriting} is null or ${t.greWriting} between 0 and 6)`),
  ],
);

export const savedSchools = pgTable(
  "saved_schools",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    status: savedSchoolStatus("status").notNull().default("researching"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [uniqueIndex("saved_schools_uq").on(t.userId, t.lawSchoolId)],
);

export const savedSchoolStatusHistory = pgTable(
  "saved_school_status_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    savedSchoolId: uuid("saved_school_id")
      .notNull()
      .references(() => savedSchools.id, { onDelete: "cascade" }),
    fromStatus: savedSchoolStatus("from_status"),
    toStatus: savedSchoolStatus("to_status").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("saved_school_status_history_idx").on(t.savedSchoolId, t.changedAt)],
);

export const applications = pgTable(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    cycleId: uuid("cycle_id")
      .notNull()
      .references(() => admissionsCycles.id),
    track: programTrack("track").notNull().default("full_time"),
    status: applicationStatus("status").notNull().default("planning"),
    earlyDecision: boolean("early_decision").notNull().default(false),
    submittedOn: date("submitted_on"),
    completedOn: date("completed_on"),
    applicationFee: numeric("application_fee", { precision: 8, scale: 2, mode: "number" }),
    feeWaived: boolean("fee_waived").notNull().default(false),
    feePaid: boolean("fee_paid").notNull().default(false),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("applications_uq").on(t.userId, t.lawSchoolId, t.cycleId, t.track),
    index("applications_user_idx").on(t.userId, t.status),
  ],
);

export const applicationStatusHistory = pgTable(
  "application_status_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    fromStatus: applicationStatus("from_status"),
    toStatus: applicationStatus("to_status").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("application_status_history_idx").on(t.applicationId, t.changedAt)],
);

export const applicationChecklistItems = pgTable(
  "application_checklist_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    source: checklistSource("source").notNull(),
    /** Stable key for generated items (e.g. "essay:<promptId>") so regeneration is idempotent. */
    requirementKey: text("requirement_key"),
    title: text("title").notNull(),
    description: text("description"),
    status: checklistStatus("status").notNull().default("not_started"),
    dueDate: date("due_date"),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index("checklist_items_app_idx").on(t.applicationId, t.sortOrder),
    uniqueIndex("checklist_items_req_uq").on(t.applicationId, t.requirementKey),
  ],
);

export const userEssays = pgTable(
  "user_essays",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    title: text("title").notNull(),
    kind: essayKind("kind").notNull(),
    customKind: text("custom_kind"),
    isMaster: boolean("is_master").notNull().default(false),
    promptText: text("prompt_text"),
    sourceUrl: text("source_url"),
    wordLimit: integer("word_limit"),
    characterLimit: integer("character_limit"),
    pageLimit: numeric("page_limit", { precision: 4, scale: 1, mode: "number" }),
    status: essayStatus("status").notNull().default("not_started"),
    ...timestamps(),
  },
  (t) => [index("user_essays_user_idx").on(t.userId, t.updatedAt)],
);

export const essayVersions = pgTable(
  "essay_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    essayId: uuid("essay_id")
      .notNull()
      .references(() => userEssays.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    content: text("content").notNull(),
    wordCount: integer("word_count").notNull(),
    characterCount: integer("character_count").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("essay_versions_uq").on(t.essayId, t.versionNumber),
    uniqueIndex("essay_versions_identity_uq").on(t.id, t.essayId, t.userId),
  ],
);

/**
 * An advisor's comment on one saved essay version (drizzle/0037). The row belongs to the student
 * (`userId`); `authorId` is the advisor, and `authorName` their display name when they wrote it
 * (set by a trigger). Advisors insert and read their own comments only while the essay is shared
 * with them; the student reads every comment and resolves or reopens it. Nobody deletes one.
 */
export const essayVersionComments = pgTable(
  "essay_version_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    essayId: uuid("essay_id")
      .notNull()
      .references(() => userEssays.id, { onDelete: "cascade" }),
    essayVersionId: uuid("essay_version_id").notNull(),
    authorId: text("author_id").references(() => authUser.id, { onDelete: "set null" }),
    authorName: text("author_name").notNull().default(""),
    body: text("body").notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: text("resolved_by").references(() => authUser.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("essay_version_comments_essay_idx").on(t.userId, t.essayId, t.createdAt),
    index("essay_version_comments_author_idx").on(t.authorId, t.userId),
    check("essay_version_comments_body_len", sql`char_length(btrim(${t.body})) between 1 and 5000`),
    check(
      "essay_version_comments_not_self",
      sql`${t.authorId} is null or ${t.authorId} <> ${t.userId}`,
    ),
    check(
      "essay_version_comments_resolved_pair",
      sql`(${t.resolvedAt} is null) = (${t.resolvedBy} is null)`,
    ),
  ],
);

/** Reuse one essay across applications without duplicating its text. */
export const essaySchoolLinks = pgTable(
  "essay_school_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    essayId: uuid("essay_id")
      .notNull()
      .references(() => userEssays.id, { onDelete: "cascade" }),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    essayPromptId: uuid("essay_prompt_id").references(() => essayPrompts.id, {
      onDelete: "set null",
    }),
    complete: boolean("complete").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("essay_school_links_uq").on(t.essayId, t.applicationId)],
);

export const recommenders = pgTable(
  "recommenders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    name: text("name").notNull(),
    relationship: text("relationship"),
    organization: text("organization"),
    email: text("email"),
    status: recommendationStatus("status").notNull().default("planned"),
    requestedOn: date("requested_on"),
    targetDate: date("target_date"),
    completedOn: date("completed_on"),
    /** When the student plans to check in with this recommender (drizzle/0030). */
    followUpOn: date("follow_up_on"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [index("recommenders_user_idx").on(t.userId)],
);

/** Which applications a recommender's letter is assigned to. */
export const recommendationTracking = pgTable(
  "recommendation_tracking",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    recommenderId: uuid("recommender_id")
      .notNull()
      .references(() => recommenders.id, { onDelete: "cascade" }),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    assigned: boolean("assigned").notNull().default(false),
    /**
     * Where this letter stands for this school, as the student records it (drizzle/0035):
     * to_assign | assigned_in_lsac | received. PreLaw Advisor cannot see LSAC.
     */
    schoolStatus: text("school_status").$type<LetterSchoolStatus>().notNull().default("to_assign"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("recommendation_tracking_uq").on(t.recommenderId, t.applicationId)],
);

export const userDocuments = pgTable(
  "user_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    kind: documentKind("kind").notNull(),
    title: text("title").notNull(),
    originalFileName: text("original_file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    sha256: text("sha256").notNull(),
    /** Opaque, unguessable object key; never exposed as a public URL. */
    storageKey: text("storage_key").notNull().unique(),
    applicationId: uuid("application_id").references(() => applications.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("user_documents_user_idx").on(t.userId, t.createdAt),
    check("document_size_limit", sql`${t.byteSize} > 0 and ${t.byteSize} <= 10485760`),
  ],
);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** File bytes for the "database" storage driver (private; RLS-protected like every user table). */
export const userDocumentBlobs = pgTable("user_document_blobs", {
  documentId: uuid("document_id")
    .primaryKey()
    .references(() => userDocuments.id, { onDelete: "cascade" }),
  userId: owner(),
  content: bytea("content").notNull(),
});

export const userDeadlines = pgTable(
  "user_deadlines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    applicationId: uuid("application_id").references(() => applications.id, {
      onDelete: "cascade",
    }),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "cascade" }),
    officialDeadlineId: uuid("official_deadline_id").references(() => applicationDeadlines.id, {
      onDelete: "set null",
    }),
    source: userDeadlineSource("source").notNull().default("user"),
    kind: deadlineKind("kind").notNull(),
    title: text("title").notNull(),
    dueDate: date("due_date").notNull(),
    dueTime: time("due_time"),
    timeZone: text("time_zone"),
    notes: text("notes"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    index("user_deadlines_user_idx").on(t.userId, t.dueDate),
    uniqueIndex("user_deadlines_official_uq").on(t.userId, t.officialDeadlineId),
  ],
);

export const admissionsDecisions = pgTable(
  "admissions_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    applicationId: uuid("application_id")
      .notNull()
      .unique()
      .references(() => applications.id, { onDelete: "cascade" }),
    outcome: decisionOutcome("outcome").notNull(),
    decisionDate: date("decision_date"),
    depositDeadline: date("deposit_deadline"),
    depositAmount: numeric("deposit_amount", { precision: 10, scale: 2, mode: "number" }),
    depositPaid: boolean("deposit_paid").notNull().default(false),
    depositPaidOn: date("deposit_paid_on"),
    secondDepositDeadline: date("second_deposit_deadline"),
    secondDepositAmount: numeric("second_deposit_amount", {
      precision: 10,
      scale: 2,
      mode: "number",
    }),
    /** drizzle/0041_portal_gaps.sql: the second deposit's paid flag, like the first. */
    secondDepositPaid: boolean("second_deposit_paid").notNull().default(false),
    secondDepositPaidOn: date("second_deposit_paid_on"),
    withdrawalDate: date("withdrawal_date"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [
    check("deposit_nonnegative", sql`(${t.depositAmount} is null or ${t.depositAmount} >= 0)`),
  ],
);

export const userScholarshipOffers = pgTable(
  "user_scholarship_offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    name: text("name"),
    type: scholarshipType("type").notNull(),
    annualAmount: numeric("annual_amount", { precision: 10, scale: 0, mode: "number" }).notNull(),
    years: integer("years").notNull().default(3),
    isConditional: boolean("is_conditional").notNull().default(false),
    conditionDetails: text("condition_details"),
    renewalConditions: text("renewal_conditions"),
    offeredOn: date("offered_on"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [
    index("user_scholarship_offers_app_idx").on(t.applicationId),
    check("scholarship_nonnegative", sql`${t.annualAmount} >= 0`),
    check("scholarship_years", sql`${t.years} between 1 and 6`),
  ],
);

export const userNotes = pgTable(
  "user_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "cascade" }),
    applicationId: uuid("application_id").references(() => applications.id, {
      onDelete: "cascade",
    }),
    body: text("body").notNull(),
    ...timestamps(),
  },
  (t) => [index("user_notes_user_idx").on(t.userId, t.updatedAt)],
);

/**
 * Notification categories the student turned off (drizzle/0035). Owner-only under RLS. No row
 * means every category is on. Notifications themselves are never stored.
 */
export const notificationPreferences = pgTable("notification_preferences", {
  userId: owner().primaryKey(),
  mutedCategories: text("muted_categories")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TranscriptStatus = "not_requested" | "requested" | "received_by_lsac" | "not_needed";

/**
 * Every college or university the student attended (drizzle/0035). LSAC CAS needs a transcript
 * from each; `transcriptStatus` is what the student records. Owner-only under RLS.
 */
export const applicantInstitutions = pgTable(
  "applicant_institutions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    name: text("name").notNull(),
    location: text("location"),
    degree: text("degree"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    transcriptStatus: text("transcript_status")
      .$type<TranscriptStatus>()
      .notNull()
      .default("not_requested"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [index("applicant_institutions_user_idx").on(t.userId, t.startDate)],
);
