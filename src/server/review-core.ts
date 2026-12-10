import { and, eq, getTableColumns } from "drizzle-orm";
import { adminAuditLog, candidateChanges, recordRevisions, verificationRecords } from "@/db/schema";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Database } from "@/lib/db/client";
import { dbErrorMessage } from "@/ingest/store";
import { CHILD_TABLES, ENTITY_TABLES } from "@/server/entity-registry";

/**
 * Who made a review decision. `userId` is an admin account (admin console) or null for a
 * delegated reviewer without an account (the review CLI); `label` is always recorded, so the
 * audit trail says who decided even when there is no account to reference.
 */
export type Reviewer = { userId: string | null; label: string };

export type ReviewResult =
  { ok: true } | { ok: false; error: string; code: "not_found" | "invalid" };

type ReviewTx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Candidate = typeof candidateChanges.$inferSelect;
type EntityReg = (typeof ENTITY_TABLES)[string];
type Columns = PgTable["_"]["columns"];

/** Insert a whole new record (and its child rows) from a `__record__` candidate. */
async function insertCandidateRecord(
  tx: ReviewTx,
  change: Candidate,
  reg: EntityReg,
  cols: Columns,
  now: Date,
): Promise<string> {
  const { id: _drop, ...key } = change.entityKey as Record<string, unknown>;
  const nv = { ...(change.newValue as Record<string, unknown>) };
  const children = nv._children as
    { table: string; foreignKey: string; rows: Record<string, unknown>[] } | undefined;
  delete nv._children;
  const row: Record<string, unknown> = { ...key, ...nv };
  // Tables that track sightings start their history when the record is published.
  if (cols.firstSeenAt && row.firstSeenAt == null) row.firstSeenAt = now;
  if (cols.lastSeenAt && row.lastSeenAt == null) row.lastSeenAt = now;
  if (reg.provenance)
    Object.assign(row, {
      snapshotId: change.snapshotId,
      verificationStatus: "verified",
      verifiedAt: now,
      confidence: change.confidence,
    });
  const [inserted] = (await tx
    .insert(reg.table)
    .values(row as never)
    .returning()) as Record<string, unknown>[];
  const entityId = String(inserted!.id);
  if (children && CHILD_TABLES[children.table]) {
    for (const c of children.rows) {
      await tx
        .insert(CHILD_TABLES[children.table]!)
        .values({ ...c, [children.foreignKey]: entityId } as never);
    }
  }
  return entityId;
}

/** Apply a single-field candidate to the existing record. */
async function updateCandidateField(
  tx: ReviewTx,
  change: Candidate,
  reg: EntityReg,
  cols: Columns,
  now: Date,
): Promise<string> {
  const entityId = String((change.entityKey as Record<string, unknown>).id);
  if (!cols[change.field]) throw new Error(`Unknown field ${change.field}`);
  const col = cols[change.field]!;
  // Candidate values are stored as JSON, so a timestamp arrives as an ISO string.
  const value =
    col.dataType === "date" && typeof change.newValue === "string"
      ? new Date(change.newValue)
      : change.newValue;
  const patch: Record<string, unknown> = { [change.field]: value };
  if (reg.provenance)
    Object.assign(patch, {
      snapshotId: change.snapshotId,
      verificationStatus: "verified",
      verifiedAt: now,
      updatedAt: now,
    });
  await tx
    .update(reg.table)
    .set(patch as never)
    .where(eq(cols.id!, entityId as never));
  return entityId;
}

/** Approve a pending candidate change: apply it to the canonical record with full history. */
export async function approveCandidate(
  db: Database,
  id: string,
  note: string,
  reviewer: Reviewer,
): Promise<ReviewResult> {
  const change = (
    await db.select().from(candidateChanges).where(eq(candidateChanges.id, id)).limit(1)
  )[0];
  if (change?.status !== "pending")
    return { ok: false, error: "That change is no longer pending.", code: "not_found" };
  const reg = ENTITY_TABLES[change.entityTable];
  if (!reg)
    return {
      ok: false,
      error: "This record type cannot be changed from the admin console.",
      code: "invalid",
    };
  const cols = getTableColumns(reg.table);
  const now = new Date();
  const actor = reviewer.userId ?? reviewer.label;
  try {
    await db.transaction(async (tx) => {
      let entityId: string;
      if (change.field === "__record__") {
        entityId = await insertCandidateRecord(tx, change, reg, cols, now);
      } else {
        entityId = await updateCandidateField(tx, change, reg, cols, now);
      }
      await tx.insert(recordRevisions).values({
        lawSchoolId: change.lawSchoolId,
        entityTable: change.entityTable,
        entityId,
        field: change.field,
        oldValue: change.oldValue,
        newValue: change.newValue,
        snapshotId: change.snapshotId,
        candidateChangeId: change.id,
        appliedBy: actor,
      });
      if (reg.provenance) {
        await tx.insert(verificationRecords).values({
          lawSchoolId: change.lawSchoolId,
          entityTable: change.entityTable,
          entityId,
          status: "verified",
          method: "admin_review",
          checks: change.validationErrors.map((e) => ({
            rule: e,
            passed: false,
            message: `Reviewed and approved by ${reviewer.label}`,
          })),
          verifiedBy: actor,
          snapshotId: change.snapshotId,
          notes: note || null,
        });
      }
      await tx
        .update(candidateChanges)
        .set({
          status: "approved",
          reviewedBy: reviewer.userId,
          reviewedAt: now,
          reviewNote: reviewNote(note, reviewer),
        })
        .where(eq(candidateChanges.id, id));
    });
  } catch (err) {
    return {
      ok: false,
      error: `Could not apply this change: ${dbErrorMessage(err)}. Reject it, or record a manual override with a corrected value.`,
      code: "invalid",
    };
  }
  await auditReview(db, reviewer, "approve_change", change.entityTable, id, {
    field: change.field,
    note,
  });
  return { ok: true };
}

/** Reject a pending candidate change; the published value is unchanged. A reason is required. */
export async function rejectCandidate(
  db: Database,
  id: string,
  note: string,
  reviewer: Reviewer,
): Promise<ReviewResult> {
  if (!note.trim()) return { ok: false, error: "Give a reason for rejecting.", code: "invalid" };
  const res = await db
    .update(candidateChanges)
    .set({
      status: "rejected",
      reviewedBy: reviewer.userId,
      reviewedAt: new Date(),
      reviewNote: reviewNote(note.trim().slice(0, 2000), reviewer),
    })
    .where(and(eq(candidateChanges.id, id), eq(candidateChanges.status, "pending")))
    .returning({ t: candidateChanges.entityTable });
  if (!res[0]) return { ok: false, error: "That change is no longer pending.", code: "not_found" };
  await auditReview(db, reviewer, "reject_change", res[0].t, id, { note });
  return { ok: true };
}

function reviewNote(note: string, reviewer: Reviewer): string | null {
  // Console reviews are attributed through reviewed_by; delegated reviews say who decided.
  if (reviewer.userId) return note || null;
  return `[${reviewer.label}] ${note}`.trim();
}

async function auditReview(
  db: Database,
  reviewer: Reviewer,
  action: string,
  entityTable: string | null,
  entityId: string | null,
  details: Record<string, unknown>,
) {
  await db.insert(adminAuditLog).values({
    adminId: reviewer.userId,
    action,
    entityTable,
    entityId,
    details: { ...details, reviewer: reviewer.label },
  });
}
