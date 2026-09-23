"use server";

import { and, eq, getTableColumns, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  adminAuditLog,
  candidateChanges,
  manualOverrides,
  recordRevisions,
  verificationRecords,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { assertAdmin } from "@/lib/session";
import { dbErrorMessage } from "@/ingest/store";
import { CHILD_TABLES, ENTITY_TABLES } from "@/server/entity-registry";
import { type ActionResult, fail, ok } from "./result";

const uuid = z.string().uuid();

async function audit(
  adminId: string,
  action: string,
  entityTable: string | null,
  entityId: string | null,
  details: Record<string, unknown>,
) {
  await getDb().insert(adminAuditLog).values({ adminId, action, entityTable, entityId, details });
}

async function requireAdmin() {
  try {
    return await assertAdmin();
  } catch {
    return null;
  }
}

/** Approve a pending candidate change: apply it to the canonical record with full history. */
export async function approveChange(id: string, note: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return fail("Administrator access required.", "unauthenticated");
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const db = getDb();
  const change = (
    await db.select().from(candidateChanges).where(eq(candidateChanges.id, id)).limit(1)
  )[0];
  if (!change || change.status !== "pending")
    return fail("That change is no longer pending.", "not_found");
  const reg = ENTITY_TABLES[change.entityTable];
  if (!reg) return fail("This record type cannot be changed from the admin console.", "invalid");
  const cols = getTableColumns(reg.table);
  const now = new Date();
  try {
    await db.transaction(async (tx) => {
      let entityId: string;
      if (change.field === "__record__") {
        const { id: _drop, ...key } = change.entityKey as Record<string, unknown>;
        const nv = { ...(change.newValue as Record<string, unknown>) };
        const children = nv._children as
          { table: string; foreignKey: string; rows: Record<string, unknown>[] } | undefined;
        delete nv._children;
        const row: Record<string, unknown> = { ...key, ...nv };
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
        entityId = String(inserted!.id);
        if (children && CHILD_TABLES[children.table]) {
          for (const c of children.rows) {
            await tx
              .insert(CHILD_TABLES[children.table]!)
              .values({ ...c, [children.foreignKey]: entityId } as never);
          }
        }
      } else {
        entityId = String((change.entityKey as Record<string, unknown>).id);
        if (!cols[change.field]) throw new Error(`Unknown field ${change.field}`);
        const patch: Record<string, unknown> = { [change.field]: change.newValue };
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
        appliedBy: admin.id,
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
            message: "Reviewed and approved by administrator",
          })),
          verifiedBy: admin.id,
          snapshotId: change.snapshotId,
          notes: note || null,
        });
      }
      await tx
        .update(candidateChanges)
        .set({
          status: "approved",
          reviewedBy: admin.id,
          reviewedAt: now,
          reviewNote: note || null,
        })
        .where(eq(candidateChanges.id, id));
    });
  } catch (err) {
    return fail(
      `Could not apply this change: ${dbErrorMessage(err)}. Reject it, or record a manual override with a corrected value.`,
      "invalid",
    );
  }
  await audit(admin.id, "approve_change", change.entityTable, id, { field: change.field, note });
  revalidatePath("/admin");
  return ok();
}

export async function rejectChange(id: string, note: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return fail("Administrator access required.", "unauthenticated");
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  if (!note.trim()) return fail("Give a reason for rejecting.", "invalid");
  const res = await getDb()
    .update(candidateChanges)
    .set({
      status: "rejected",
      reviewedBy: admin.id,
      reviewedAt: new Date(),
      reviewNote: note.trim().slice(0, 2000),
    })
    .where(and(eq(candidateChanges.id, id), eq(candidateChanges.status, "pending")))
    .returning({ t: candidateChanges.entityTable });
  if (!res[0]) return fail("That change is no longer pending.", "not_found");
  await audit(admin.id, "reject_change", res[0].t, id, { note });
  revalidatePath("/admin");
  return ok();
}

const overrideSchema = z.object({
  entityTable: z.string().refine((t) => t in ENTITY_TABLES, "Unknown record type"),
  entityId: z.string().min(1).max(64),
  field: z.string().min(1).max(64),
  value: z.string().max(5000),
  valueType: z.enum(["text", "number", "boolean", "null"]),
  reason: z.string().trim().min(5, "Explain why (at least 5 characters)").max(2000),
  sourceUrl: z
    .string()
    .url("Give the official source URL")
    .refine((u) => /^https?:\/\//.test(u), "Must be an http(s) URL"),
  allowAutoReplace: z.boolean(),
});

export async function createOverride(input: z.input<typeof overrideSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return fail("Administrator access required.", "unauthenticated");
  const p = overrideSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid override.", "invalid");
  const d = p.data;
  const reg = ENTITY_TABLES[d.entityTable]!;
  const cols = getTableColumns(reg.table);
  const protectedFields = new Set([
    "id",
    "lawSchoolId",
    "snapshotId",
    "createdAt",
    "updatedAt",
    "verificationStatus",
    "verifiedAt",
    "reportId",
  ]);
  if (!cols[d.field] || protectedFields.has(d.field))
    return fail("That field cannot be overridden.", "invalid");
  const value =
    d.valueType === "null"
      ? null
      : d.valueType === "number"
        ? Number(d.value)
        : d.valueType === "boolean"
          ? d.value === "true"
          : d.value;
  if (typeof value === "number" && !Number.isFinite(value))
    return fail("Enter a valid number.", "invalid");
  const db = getDb();
  const current = (
    (await db
      .select()
      .from(reg.table)
      .where(eq(cols.id!, d.entityId as never))
      .limit(1)) as Record<string, unknown>[]
  )[0];
  if (!current) return fail("Record not found.", "not_found");
  const lawSchoolId =
    (current.lawSchoolId as string | undefined) ??
    (d.entityTable === "law_schools" ? d.entityId : null);
  try {
    await db.transaction(async (tx) => {
      const [o] = await tx
        .insert(manualOverrides)
        .values({
          lawSchoolId,
          entityTable: d.entityTable,
          entityId: d.entityId,
          field: d.field,
          previousValue: current[d.field] ?? null,
          newValue: value,
          reason: d.reason,
          sourceUrl: d.sourceUrl,
          allowAutoReplace: d.allowAutoReplace,
          adminId: admin.id,
        })
        .returning({ id: manualOverrides.id });
      const patch: Record<string, unknown> = { [d.field]: value };
      if (reg.provenance)
        Object.assign(patch, {
          verificationStatus: "verified",
          verifiedAt: new Date(),
          updatedAt: new Date(),
        });
      await tx
        .update(reg.table)
        .set(patch as never)
        .where(eq(cols.id!, d.entityId as never));
      await tx.insert(recordRevisions).values({
        lawSchoolId,
        entityTable: d.entityTable,
        entityId: d.entityId,
        field: d.field,
        oldValue: current[d.field] ?? null,
        newValue: value,
        manualOverrideId: o!.id,
        appliedBy: admin.id,
      });
    });
  } catch (err) {
    return fail(`Override rejected by database validation: ${dbErrorMessage(err)}`, "invalid");
  }
  await audit(admin.id, "create_override", d.entityTable, d.entityId, {
    field: d.field,
    value,
    reason: d.reason,
    sourceUrl: d.sourceUrl,
    allowAutoReplace: d.allowAutoReplace,
  });
  revalidatePath("/admin/overrides");
  return ok();
}

export async function revokeOverride(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return fail("Administrator access required.", "unauthenticated");
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const r = await getDb()
    .update(manualOverrides)
    .set({ revokedAt: new Date(), revokedBy: admin.id })
    .where(and(eq(manualOverrides.id, id), isNull(manualOverrides.revokedAt)))
    .returning({ t: manualOverrides.entityTable, e: manualOverrides.entityId });
  if (!r[0]) return fail("Override not found or already revoked.", "not_found");
  await audit(admin.id, "revoke_override", r[0].t, r[0].e, { overrideId: id });
  revalidatePath("/admin/overrides");
  return ok();
}
