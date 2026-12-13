import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  customType,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUser } from "./auth";
import { changeStatus, ingestionJob, runStatus, verificationStatus } from "./enums";
import { lawSchools } from "./schools";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export type DataSourceType =
  | "law_school"
  | "lsac"
  | "aba"
  | "ncbe"
  | "government"
  | "state_bar"
  | "institution"
  | "secondary"
  | "other";
export type RetrievalMethod = "api" | "download" | "crawl" | "browser" | "manual";

/** A publisher/dataset we ingest from (e.g. the ABA Standard 509 compilation). */
export const dataSources = pgTable("data_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  organization: text("organization").notNull(),
  title: text("title").notNull(),
  homepageUrl: text("homepage_url").notNull(),
  description: text("description"),
  usageNotes: text("usage_notes"),
  sourceType: text("source_type").$type<DataSourceType>().notNull().default("other"),
  /** Evidence hierarchy, 1 (official law school page) … 8 (labeled secondary source). */
  authorityLevel: smallint("authority_level").notNull().default(8),
  dataCategories: text("data_categories")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  retrievalMethod: text("retrieval_method").$type<RetrievalMethod>().notNull().default("manual"),
  automatedAccess: text("automated_access")
    .$type<"allowed" | "disallowed" | "unknown">()
    .notNull()
    .default("unknown"),
  termsNote: text("terms_note"),
  verificationFrequencyDays: integer("verification_frequency_days"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One retrieval of one document. Every sourced fact points at the snapshot it came from,
 * which carries URL, title, retrieval time, effective year/cycle, parser version and a
 * content hash. Small raw documents are archived in `raw_content` for later re-parsing.
 */
export const sourceSnapshots = pgTable(
  "source_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dataSourceId: uuid("data_source_id")
      .notNull()
      .references(() => dataSources.id),
    lawSchoolId: uuid("law_school_id").references((): AnyPgColumn => lawSchools.id, {
      onDelete: "set null",
    }),
    url: text("url").notNull(),
    title: text("title").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    httpStatus: integer("http_status"),
    contentType: text("content_type"),
    contentHash: text("content_hash"),
    byteSize: integer("byte_size"),
    effectiveYear: integer("effective_year"),
    effectiveCycle: text("effective_cycle"),
    parserVersion: text("parser_version"),
    rawContent: bytea("raw_content"),
    rawReference: text("raw_reference"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("source_snapshots_source_idx").on(t.dataSourceId, t.retrievedAt),
    index("source_snapshots_school_idx").on(t.lawSchoolId),
    index("source_snapshots_hash_idx").on(t.contentHash),
  ],
);

export const ingestionRuns = pgTable(
  "ingestion_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    job: ingestionJob("job").notNull(),
    status: runStatus("status").notNull().default("running"),
    params: jsonb("params").$type<Record<string, unknown>>().notNull().default({}),
    dryRun: boolean("dry_run").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    recordsSeen: integer("records_seen").notNull().default(0),
    recordsInserted: integer("records_inserted").notNull().default(0),
    recordsUpdated: integer("records_updated").notNull().default(0),
    recordsUnchanged: integer("records_unchanged").notNull().default(0),
    candidatesCreated: integer("candidates_created").notNull().default(0),
    errorCount: integer("error_count").notNull().default(0),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
    triggeredBy: text("triggered_by").notNull().default("cli"),
  },
  (t) => [index("ingestion_runs_job_idx").on(t.job, t.startedAt)],
);

export const ingestionErrors = pgTable(
  "ingestion_errors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => ingestionRuns.id, { onDelete: "cascade" }),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "set null" }),
    sourceUrl: text("source_url"),
    stage: text("stage").notNull(), // fetch | parse | validate | write | match
    code: text("code").notNull(),
    message: text("message").notNull(),
    httpStatus: integer("http_status"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [
    index("ingestion_errors_run_idx").on(t.runId),
    index("ingestion_errors_school_idx").on(t.lawSchoolId),
    index("ingestion_errors_open_idx").on(t.resolvedAt),
  ],
);

/**
 * A crawler/importer never writes directly to canonical rows when a value changes.
 * It records a candidate change with old/new values, evidence and validation results.
 * Deterministically valid changes from structured official datasets are auto-approved;
 * everything else waits for admin review.
 */
export const candidateChanges = pgTable(
  "candidate_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id").references(() => ingestionRuns.id, { onDelete: "set null" }),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "cascade" }),
    entityTable: text("entity_table").notNull(),
    entityKey: jsonb("entity_key").$type<Record<string, string | number | null>>().notNull(),
    field: text("field").notNull(),
    oldValue: jsonb("old_value").$type<unknown>(),
    newValue: jsonb("new_value").$type<unknown>(),
    snapshotId: uuid("snapshot_id").references(() => sourceSnapshots.id, { onDelete: "set null" }),
    evidenceExcerpt: text("evidence_excerpt"),
    confidence: real("confidence"),
    validationPassed: boolean("validation_passed").notNull(),
    validationErrors: jsonb("validation_errors").$type<string[]>().notNull().default([]),
    status: changeStatus("status").notNull(),
    reviewedBy: text("reviewed_by").references(() => authUser.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("candidate_changes_status_idx").on(t.status, t.createdAt),
    index("candidate_changes_school_idx").on(t.lawSchoolId),
    index("candidate_changes_entity_idx").on(t.entityTable, t.field),
  ],
);

/** Append-only history of every value applied to a canonical record. */
export const recordRevisions = pgTable(
  "record_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "cascade" }),
    entityTable: text("entity_table").notNull(),
    entityId: text("entity_id").notNull(),
    field: text("field").notNull(),
    oldValue: jsonb("old_value").$type<unknown>(),
    newValue: jsonb("new_value").$type<unknown>(),
    snapshotId: uuid("snapshot_id").references(() => sourceSnapshots.id, { onDelete: "set null" }),
    candidateChangeId: uuid("candidate_change_id").references(() => candidateChanges.id, {
      onDelete: "set null",
    }),
    manualOverrideId: uuid("manual_override_id"),
    appliedBy: text("applied_by").notNull(), // "ingestion:<job>" or admin user id
    appliedAt: timestamp("applied_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("record_revisions_entity_idx").on(t.entityTable, t.entityId, t.appliedAt)],
);

export const verificationRecords = pgTable(
  "verification_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "cascade" }),
    entityTable: text("entity_table").notNull(),
    entityId: text("entity_id").notNull(),
    status: verificationStatus("status").notNull(),
    method: text("method").notNull(), // deterministic_validation | admin_review | manual_source_check
    checks: jsonb("checks")
      .$type<{ rule: string; passed: boolean; message?: string }[]>()
      .notNull()
      .default([]),
    verifiedBy: text("verified_by").notNull(),
    snapshotId: uuid("snapshot_id").references(() => sourceSnapshots.id, { onDelete: "set null" }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_records_entity_idx").on(t.entityTable, t.entityId)],
);

/**
 * Admin corrections. While active and `allowAutoReplace` is false, ingestion will record a
 * candidate change instead of overwriting the overridden field.
 */
export const manualOverrides = pgTable(
  "manual_overrides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id").references(() => lawSchools.id, { onDelete: "cascade" }),
    entityTable: text("entity_table").notNull(),
    entityId: text("entity_id").notNull(),
    field: text("field").notNull(),
    previousValue: jsonb("previous_value").$type<unknown>(),
    newValue: jsonb("new_value").$type<unknown>(),
    reason: text("reason").notNull(),
    sourceUrl: text("source_url").notNull(),
    allowAutoReplace: boolean("allow_auto_replace").notNull().default(false),
    adminId: text("admin_id")
      .notNull()
      .references(() => authUser.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: text("revoked_by").references(() => authUser.id),
  },
  (t) => [index("manual_overrides_entity_idx").on(t.entityTable, t.entityId, t.field)],
);

/** Pages the admissions crawler monitors, with parser-health bookkeeping. */
export const crawlTargets = pgTable(
  "crawl_targets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    kind: text("kind").notNull(), // admissions_home | apply | deadlines | tuition | financial_aid
    adapter: text("adapter").notNull().default("generic_admissions_v1"),
    enabled: boolean("enabled").notNull().default(true),
    discoveredVia: text("discovered_via"),
    robotsAllowed: boolean("robots_allowed"),
    lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
    lastHttpStatus: integer("last_http_status"),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastParseAt: timestamp("last_parse_at", { withTimezone: true }),
    lastCanonicalUpdateAt: timestamp("last_canonical_update_at", { withTimezone: true }),
    lastContentHash: text("last_content_hash"),
    lastError: text("last_error"),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("crawl_targets_school_url_uq").on(t.lawSchoolId, t.url)],
);

export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminId: text("admin_id").references(() => authUser.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityTable: text("entity_table"),
    entityId: text("entity_id"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_audit_log_created_idx").on(t.createdAt)],
);

/**
 * One row per AI advisor model call: model, outcome, tokens and the cost the AI Gateway
 * reported. No user id and no question or answer text.
 */
export const advisorUsage = pgTable(
  "advisor_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    model: text("model").notNull(),
    outcome: text("outcome").$type<"answered" | "withheld" | "failed">().notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    costUsd: numeric("cost_usd", { precision: 12, scale: 8 }),
    generationId: text("generation_id"),
  },
  (t) => [index("advisor_usage_created_idx").on(t.createdAt)],
);

/**
 * Rate-limit counters shared by Better Auth (custom storage) and PreLaw Advisor's own
 * route limiter. Stored in Postgres so limits hold across serverless instances.
 */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
