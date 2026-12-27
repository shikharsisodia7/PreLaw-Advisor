"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAuditLog, libraryResources, savedResources } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { assertAdmin, getSessionUser } from "@/lib/session";
import { type ActionResult, fail, ok } from "./result";
import { refreshPublicData } from "@/lib/public-cache";

/*
 * Resource Library actions. Bookmarks are written only through withUserScope (RLS). Retiring is
 * an administrator action that keeps the row, its bookmarks and its check history, and writes
 * the admin audit log; there is no delete.
 */

const uuid = z.string().uuid();
const signedOut = () => fail("Sign in to continue.", "unauthenticated");

function dbFail(err: unknown): ActionResult<never> {
  const e = err as { message?: string; cause?: { message?: string } };
  console.error("resources action failed", e?.cause?.message ?? e?.message);
  return fail("Could not save. Please try again.", "server");
}

function revalidateLibrary() {
  revalidatePath("/resources");
  revalidatePath("/saved-resources");
}

export async function saveResource(resourceId: string): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  if (!uuid.safeParse(resourceId).success) return fail("Invalid request.", "invalid");
  const [row] = await getDb()
    .select({ id: libraryResources.id })
    .from(libraryResources)
    .where(and(eq(libraryResources.id, resourceId), eq(libraryResources.status, "active")))
    .limit(1);
  if (!row) return fail("That resource is not available.", "not_found");
  try {
    await withUserScope(user.id, (tx) =>
      tx.insert(savedResources).values({ userId: user.id, resourceId }).onConflictDoNothing(),
    );
  } catch (err) {
    return dbFail(err);
  }
  revalidateLibrary();
  return ok();
}

/** Remove a bookmark by the resource it points to. Only the owner's row can match (RLS). */
export async function unsaveResource(resourceId: string): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  if (!uuid.safeParse(resourceId).success) return fail("Invalid request.", "invalid");
  try {
    const rows = await withUserScope(user.id, (tx) =>
      tx
        .delete(savedResources)
        .where(eq(savedResources.resourceId, resourceId))
        .returning({ id: savedResources.id }),
    );
    if (!rows.length) return fail("That bookmark was not found.", "not_found");
  } catch (err) {
    return dbFail(err);
  }
  revalidateLibrary();
  return ok();
}

const noteSchema = z.object({
  id: uuid,
  note: z
    .string()
    .trim()
    .max(500, "Keep the note under 500 characters.")
    .transform((s) => s || null),
});

export async function updateSavedResourceNote(input: {
  id: string;
  note: string;
}): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  const p = noteSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Check the form.", "invalid");
  try {
    const rows = await withUserScope(user.id, (tx) =>
      tx
        .update(savedResources)
        .set({ note: p.data.note, updatedAt: new Date() })
        .where(eq(savedResources.id, p.data.id))
        .returning({ id: savedResources.id }),
    );
    if (!rows.length) return fail("That bookmark was not found.", "not_found");
  } catch (err) {
    return dbFail(err);
  }
  revalidatePath("/saved-resources");
  return ok();
}

async function requireAdmin() {
  try {
    return await assertAdmin();
  } catch {
    return null;
  }
}

const retireSchema = z.object({
  id: uuid,
  reason: z
    .string()
    .trim()
    .min(3, "Say why the resource is being retired.")
    .max(1000, "Keep the reason under 1,000 characters."),
});

export async function retireResource(input: { id: string; reason: string }): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return fail("Not authorized.", "unauthenticated");
  const p = retireSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Check the form.", "invalid");
  const now = new Date();
  const rows = await getDb()
    .update(libraryResources)
    .set({
      status: "retired",
      retiredAt: now,
      retiredBy: admin.id,
      retiredReason: p.data.reason,
      updatedAt: now,
    })
    .where(and(eq(libraryResources.id, p.data.id), eq(libraryResources.status, "active")))
    .returning({ id: libraryResources.id, slug: libraryResources.slug });
  if (!rows.length) return fail("That resource is not active.", "not_found");
  await getDb()
    .insert(adminAuditLog)
    .values({
      adminId: admin.id,
      action: "library_resource_retired",
      entityTable: "library_resources",
      entityId: p.data.id,
      details: { slug: rows[0]!.slug, reason: p.data.reason },
    });
  revalidateLibrary();
  revalidatePath("/admin/resources");
  await refreshPublicData();
  return ok();
}

export async function reinstateResource(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return fail("Not authorized.", "unauthenticated");
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const [prev] = await getDb()
    .select({ slug: libraryResources.slug, reason: libraryResources.retiredReason })
    .from(libraryResources)
    .where(and(eq(libraryResources.id, id), eq(libraryResources.status, "retired")))
    .limit(1);
  if (!prev) return fail("That resource is not retired.", "not_found");
  await getDb()
    .update(libraryResources)
    .set({
      status: "active",
      retiredAt: null,
      retiredBy: null,
      retiredReason: null,
      updatedAt: new Date(),
    })
    .where(eq(libraryResources.id, id));
  // The retirement reason is cleared on the row but kept in the audit log.
  await getDb()
    .insert(adminAuditLog)
    .values({
      adminId: admin.id,
      action: "library_resource_reinstated",
      entityTable: "library_resources",
      entityId: id,
      details: { slug: prev.slug, previousReason: prev.reason },
    });
  revalidateLibrary();
  revalidatePath("/admin/resources");
  await refreshPublicData();
  return ok();
}
