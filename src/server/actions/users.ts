"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminAuditLog, authUser, userRoles } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { assertAdmin } from "@/lib/session";
import { type ActionResult, fail, ok } from "./result";

/** Roles an administrator may grant or revoke from the console. */
const roleInput = z.object({
  userId: z.string().min(1).max(200),
  role: z.enum(["admin", "data_reviewer"]),
});

async function requireAdmin() {
  try {
    return await assertAdmin();
  } catch {
    return null;
  }
}

async function targetEmail(userId: string): Promise<string | null> {
  const [u] = await getDb()
    .select({ email: authUser.email })
    .from(authUser)
    .where(eq(authUser.id, userId))
    .limit(1);
  return u?.email ?? null;
}

/**
 * Grants the admin or data-reviewer role. Writing the role and its audit entry happen in one
 * transaction; granting a role the user already has changes nothing and logs nothing.
 */
export async function grantUserRole(input: z.input<typeof roleInput>): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return fail("Only administrators can change roles.", "unauthenticated");
  const parsed = roleInput.safeParse(input);
  if (!parsed.success) return fail("Choose a user and a role.", "invalid");
  const { userId, role } = parsed.data;
  const email = await targetEmail(userId);
  if (!email) return fail("That user does not exist.", "not_found");
  await getDb().transaction(async (tx) => {
    const added = await tx
      .insert(userRoles)
      .values({ userId, role, grantedBy: admin.id })
      .onConflictDoNothing()
      .returning({ userId: userRoles.userId });
    if (added.length === 0) return;
    await tx.insert(adminAuditLog).values({
      adminId: admin.id,
      action: "role_granted",
      entityTable: "user_roles",
      entityId: userId,
      details: { role, email },
    });
  });
  revalidatePath("/admin/users");
  return ok();
}

/**
 * Revokes the admin or data-reviewer role. An administrator cannot revoke their own admin role,
 * so the console always keeps at least the person making the change as an administrator.
 */
export async function revokeUserRole(input: z.input<typeof roleInput>): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return fail("Only administrators can change roles.", "unauthenticated");
  const parsed = roleInput.safeParse(input);
  if (!parsed.success) return fail("Choose a user and a role.", "invalid");
  const { userId, role } = parsed.data;
  if (role === "admin" && userId === admin.id)
    return fail("You cannot revoke your own admin role.", "invalid");
  const email = await targetEmail(userId);
  if (!email) return fail("That user does not exist.", "not_found");
  await getDb().transaction(async (tx) => {
    const removed = await tx
      .delete(userRoles)
      .where(and(eq(userRoles.userId, userId), eq(userRoles.role, role)))
      .returning({ userId: userRoles.userId });
    if (removed.length === 0) return;
    await tx.insert(adminAuditLog).values({
      adminId: admin.id,
      action: "role_revoked",
      entityTable: "user_roles",
      entityId: userId,
      details: { role, email },
    });
  });
  revalidatePath("/admin/users");
  return ok();
}
