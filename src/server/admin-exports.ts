import "server-only";
import { aliasedTable, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import {
  adminAuditLog,
  authUser,
  candidateChanges,
  issueReports,
  lawSchools,
  sourceSnapshots,
} from "@/db/schema";
import { ISSUE_STATUSES } from "@/db/schema/pilot";
import type { getDb } from "@/lib/db/client";

type Db = ReturnType<typeof getDb>;

/** One export: its column names and the rows, in the same order, for the given filters. */
export type ExportTable = { headers: string[]; rows: unknown[][] };

export const EXPORT_DATASETS = ["issues", "audit", "changes"] as const;
export type ExportDataset = (typeof EXPORT_DATASETS)[number];

const CHANGE_STATUSES = ["pending", "approved", "rejected", "auto_approved"] as const;

/** The largest export we build in one request. The file says when it was cut short. */
export const EXPORT_ROW_LIMIT = 100_000;

export function isExportDataset(v: string): v is ExportDataset {
  return (EXPORT_DATASETS as readonly string[]).includes(v);
}

function issueStatusFilter(raw: string | null): SQL | undefined {
  if (raw === "open") return sql`${issueReports.status} in ('new','under_review')`;
  if (raw && (ISSUE_STATUSES as readonly string[]).includes(raw))
    return eq(issueReports.status, raw as "new");
  return undefined;
}

async function exportIssues(db: Db, params: URLSearchParams): Promise<ExportTable> {
  const resolver = aliasedTable(authUser, "resolver");
  const rows = await db
    .select({ r: issueReports, school: lawSchools.name, slug: lawSchools.slug, by: resolver.email })
    .from(issueReports)
    .leftJoin(lawSchools, eq(lawSchools.id, issueReports.lawSchoolId))
    .leftJoin(resolver, eq(resolver.id, issueReports.resolvedBy))
    .where(issueStatusFilter(params.get("status")))
    .orderBy(asc(issueReports.number))
    .limit(EXPORT_ROW_LIMIT);
  return {
    headers: [
      "number",
      "status",
      "category",
      "origin",
      "priority",
      "school",
      "school_slug",
      "field",
      "page_path",
      "title",
      "description",
      "source_url",
      "linked_record",
      "linked_candidate_change_id",
      "resolution_note",
      "resolved_by",
      "resolved_at",
      "created_at",
    ],
    rows: rows.map(({ r, school, slug, by }) => [
      r.number,
      r.status,
      r.category,
      r.origin,
      r.priority,
      school,
      slug,
      r.field,
      r.pagePath,
      r.title,
      r.description,
      r.sourceUrl,
      r.linkedRecord,
      r.linkedCandidateChangeId,
      r.resolutionNote,
      by,
      r.resolvedAt,
      r.createdAt,
    ]),
  };
}

async function exportAudit(db: Db): Promise<ExportTable> {
  const rows = await db
    .select({ a: adminAuditLog, email: authUser.email })
    .from(adminAuditLog)
    .leftJoin(authUser, eq(authUser.id, adminAuditLog.adminId))
    .orderBy(desc(adminAuditLog.createdAt))
    .limit(EXPORT_ROW_LIMIT);
  return {
    headers: ["created_at", "admin_email", "action", "entity_table", "entity_id", "details"],
    rows: rows.map(({ a, email }) => [
      a.createdAt,
      email ?? "command line",
      a.action,
      a.entityTable,
      a.entityId,
      a.details,
    ]),
  };
}

async function exportChanges(db: Db, params: URLSearchParams): Promise<ExportTable> {
  const raw = params.get("status") ?? "";
  const status = (CHANGE_STATUSES as readonly string[]).includes(raw) ? raw : null;
  const reviewer = aliasedTable(authUser, "reviewer");
  const rows = await db
    .select({
      c: candidateChanges,
      school: lawSchools.name,
      slug: lawSchools.slug,
      snapshotUrl: sourceSnapshots.url,
      reviewer: reviewer.email,
    })
    .from(candidateChanges)
    .leftJoin(lawSchools, eq(lawSchools.id, candidateChanges.lawSchoolId))
    .leftJoin(sourceSnapshots, eq(sourceSnapshots.id, candidateChanges.snapshotId))
    .leftJoin(reviewer, eq(reviewer.id, candidateChanges.reviewedBy))
    .where(status ? eq(candidateChanges.status, status as "pending") : undefined)
    .orderBy(desc(candidateChanges.createdAt))
    .limit(EXPORT_ROW_LIMIT);
  return {
    headers: [
      "id",
      "status",
      "school",
      "school_slug",
      "entity_table",
      "entity_key",
      "field",
      "old_value",
      "new_value",
      "confidence",
      "validation_passed",
      "validation_errors",
      "evidence_excerpt",
      "source_url",
      "snapshot_id",
      "run_id",
      "reviewed_by",
      "reviewed_at",
      "review_note",
      "created_at",
    ],
    rows: rows.map(({ c, school, slug, snapshotUrl, reviewer: by }) => [
      c.id,
      c.status,
      school,
      slug,
      c.entityTable,
      c.entityKey,
      c.field,
      c.oldValue,
      c.newValue,
      c.confidence,
      c.validationPassed,
      c.validationErrors,
      c.evidenceExcerpt,
      snapshotUrl,
      c.snapshotId,
      c.runId,
      by,
      c.reviewedAt,
      c.reviewNote,
      c.createdAt,
    ]),
  };
}

/** Builds one admin export. Callers must have checked the admin role. */
export async function buildExport(
  db: Db,
  dataset: ExportDataset,
  params: URLSearchParams,
): Promise<ExportTable> {
  if (dataset === "issues") return exportIssues(db, params);
  if (dataset === "audit") return exportAudit(db);
  return exportChanges(db, params);
}

/** Rows as objects keyed by column name, for the JSON download. */
export function exportRecords(t: ExportTable): Record<string, unknown>[] {
  return t.rows.map((row) => Object.fromEntries(t.headers.map((h, i) => [h, row[i] ?? null])));
}
