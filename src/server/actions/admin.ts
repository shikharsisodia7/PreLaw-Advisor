"use server";

import { and, eq, getTableColumns, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAuditLog, manualOverrides, recordRevisions } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { assertAdmin } from "@/lib/session";
import { dbErrorMessage } from "@/ingest/store";
import { ENTITY_TABLES } from "@/server/entity-registry";
import { approveCandidate, rejectCandidate } from "@/server/review-core";
import { type ActionResult, fail, ok } from "./result";
import { refreshPublicData } from "@/lib/public-cache";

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
  const res = await approveCandidate(getDb(), id, note, {
    userId: admin.id,
    label: `admin ${admin.email}`,
  });
  if (!res.ok) return fail(res.error, res.code);
  revalidatePath("/admin");
  await refreshPublicData();
  return ok();
}

export async function rejectChange(id: string, note: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return fail("Administrator access required.", "unauthenticated");
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const res = await rejectCandidate(getDb(), id, note, {
    userId: admin.id,
    label: `admin ${admin.email}`,
  });
  if (!res.ok) return fail(res.error, res.code);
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

function overrideValue(
  valueType: z.output<typeof overrideSchema>["valueType"],
  value: string,
): string | number | boolean | null {
  if (valueType === "null") return null;
  if (valueType === "number") return Number(value);
  if (valueType === "boolean") return value === "true";
  return value;
}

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
  const value = overrideValue(d.valueType, d.value);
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
  await refreshPublicData();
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
  await refreshPublicData();
  return ok();
}
