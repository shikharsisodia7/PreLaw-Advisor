import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUser } from "./auth";
import { verificationStatus } from "./enums";
import { candidateChanges, ingestionRuns } from "./provenance";
import { legalOpportunities } from "./opportunities";
import { lawSchools } from "./schools";

// ── Issue reports and advisor feedback ──────────────────────────────────────

export const ISSUE_CATEGORIES = [
  "incorrect_statistic",
  "outdated_deadline",
  "missing_specialization",
  "incorrect_program",
  "broken_source_link",
  "website_bug",
  "opportunity_closed",
  "opportunity_incorrect",
  "other",
] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const ISSUE_STATUSES = ["new", "under_review", "resolved", "duplicate", "rejected"] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

/** Where an item came from. Reports from the site form are anonymous by default. */
export const ISSUE_ORIGINS = ["site_form", "advisor_feedback", "transcript", "internal"] as const;
export type IssueOrigin = (typeof ISSUE_ORIGINS)[number];

/**
 * A problem someone noticed on the site, or a task taken from advisor feedback.
 *
 * A report never changes published data. A reviewer reads it, checks the official source and
 * either corrects the record through the review queue or manual overrides (both audited) or
 * closes the report with a reason.
 */
export const issueReports = pgTable(
  "issue_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Short human number shown in the admin queue ("#42"). */
    number: integer("number").generatedAlwaysAsIdentity().notNull(),
    origin: text("origin").$type<IssueOrigin>().notNull().default("site_form"),
    category: text("category").$type<IssueCategory>().notNull(),
    status: text("status").$type<IssueStatus>().notNull().default("new"),
    /** Same-site path the report was filed from, e.g. "/schools/santa-clara?tab=admissions". */
    pagePath: text("page_path"),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "set null" }),
    /** Set when the report is about an Experience Finder listing. */
    opportunityId: uuid("opportunity_id").references(() => legalOpportunities.id, {
      onDelete: "set null",
    }),
    /** The data section or field the report is about, e.g. "admissions.lsat50". */
    field: text("field"),
    title: text("title"),
    description: text("description").notNull(),
    /** Optional link the reporter offers as evidence. Never treated as authoritative. */
    sourceUrl: text("source_url"),
    /** Set only when a signed-in user files the report; never required. */
    reporterUserId: text("reporter_user_id").references(() => authUser.id, {
      onDelete: "set null",
    }),
    /** For advisor feedback: transcript file and timestamp, meeting date, etc. */
    externalRef: text("external_ref"),
    /** Feature area or page affected, for feedback tasks. */
    featureArea: text("feature_area"),
    priority: text("priority").$type<"low" | "normal" | "high">().notNull().default("normal"),
    duplicateOfId: uuid("duplicate_of_id"),
    linkedCandidateChangeId: uuid("linked_candidate_change_id").references(
      () => candidateChanges.id,
      { onDelete: "set null" },
    ),
    /** Free-text pointer to the record or source a reviewer checked (table:id, URL). */
    linkedRecord: text("linked_record"),
    resolutionNote: text("resolution_note"),
    resolvedBy: text("resolved_by").references(() => authUser.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("issue_reports_number_uq").on(t.number),
    index("issue_reports_status_idx").on(t.status, t.createdAt),
    index("issue_reports_school_idx").on(t.lawSchoolId),
    index("issue_reports_opportunity_idx").on(t.opportunityId),
    check(
      "issue_reports_category",
      sql`${t.category} in ('incorrect_statistic','outdated_deadline','missing_specialization','incorrect_program','broken_source_link','website_bug','opportunity_closed','opportunity_incorrect','other')`,
    ),
    check(
      "issue_reports_status",
      sql`${t.status} in ('new','under_review','resolved','duplicate','rejected')`,
    ),
    check(
      "issue_reports_origin",
      sql`${t.origin} in ('site_form','advisor_feedback','transcript','internal')`,
    ),
    check("issue_reports_priority", sql`${t.priority} in ('low','normal','high')`),
    check("issue_reports_description_len", sql`char_length(${t.description}) between 1 and 4000`),
  ],
);

// ── Admin-requested data jobs ───────────────────────────────────────────────

export const JOB_REQUEST_JOBS = [
  "aba509",
  "employment",
  "bar",
  "admissions",
  "programs",
  "area-links",
  "verify",
  "coverage",
] as const;
export type JobRequestJob = (typeof JOB_REQUEST_JOBS)[number];

/**
 * A data job an administrator asked for from the console. Web requests never run ingestion;
 * a trusted machine drains this queue with `npm run data:queue`.
 */
export const ingestionJobRequests = pgTable(
  "ingestion_job_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    job: text("job").$type<JobRequestJob>().notNull(),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "cascade" }),
    args: jsonb("args").$type<Record<string, string | boolean>>().notNull().default({}),
    status: text("status")
      .$type<"queued" | "running" | "succeeded" | "failed" | "cancelled">()
      .notNull()
      .default("queued"),
    reason: text("reason"),
    requestedBy: text("requested_by").references(() => authUser.id, { onDelete: "set null" }),
    runId: uuid("run_id").references(() => ingestionRuns.id, { onDelete: "set null" }),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("ingestion_job_requests_status_idx").on(t.status, t.createdAt),
    check(
      "ingestion_job_requests_status",
      sql`${t.status} in ('queued','running','succeeded','failed','cancelled')`,
    ),
    check(
      "ingestion_job_requests_job",
      sql`${t.job} in ('aba509','employment','bar','admissions','programs','area-links','verify','coverage')`,
    ),
  ],
);

// ── Source documents shared by advisors ─────────────────────────────────────

/**
 * A file imported from an explicitly configured intake folder (for example documents an advisor
 * shared). It is a lead for a reviewer, never a source of published facts by itself.
 */
export const intakeDocuments = pgTable(
  "intake_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fileName: text("file_name").notNull(),
    sha256: text("sha256").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    contentType: text("content_type"),
    /** Label of the configured folder it came from (never an absolute path on someone's disk). */
    intakeLabel: text("intake_label").notNull(),
    status: text("status")
      .$type<"unverified" | "in_review" | "used" | "not_used">()
      .notNull()
      .default("unverified"),
    note: text("note"),
    issueReportId: uuid("issue_report_id").references(() => issueReports.id, {
      onDelete: "set null",
    }),
    importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("intake_documents_sha_uq").on(t.sha256),
    check(
      "intake_documents_status",
      sql`${t.status} in ('unverified','in_review','used','not_used')`,
    ),
  ],
);

// ── Scholarships from their original providers ──────────────────────────────

/**
 * An outside scholarship listed only after a reviewer read the provider's own page. The
 * evidence sentence and retrieval time are kept; unverified listings are not shown.
 */
export const externalScholarships = pgTable(
  "external_scholarships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    provider: text("provider").notNull(),
    url: text("url").notNull(),
    amountText: text("amount_text"),
    eligibility: text("eligibility"),
    deadline: date("deadline", { mode: "string" }),
    deadlineText: text("deadline_text"),
    evidenceExcerpt: text("evidence_excerpt"),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    verificationStatus: verificationStatus("verification_status").notNull().default("unverified"),
    reviewedBy: text("reviewed_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("external_scholarships_status_idx").on(t.verificationStatus)],
);
