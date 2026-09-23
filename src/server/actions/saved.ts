"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { lawSchools, savedSchools, savedSchoolStatusHistory } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import { SAVED_STATUSES } from "@/lib/status";
import { type ActionResult, fail, ok } from "./result";

const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9-]+$/);

async function schoolIdForSlug(slug: string): Promise<string | null> {
  const rows = await getDb()
    .select({ id: lawSchools.id })
    .from(lawSchools)
    .where(eq(lawSchools.slug, slug))
    .limit(1);
  return rows[0]?.id ?? null;
}

export async function toggleSavedSchool(slug: string): Promise<ActionResult<{ saved: boolean }>> {
  const user = await getSessionUser();
  if (!user) return fail("Sign in to save schools.", "unauthenticated");
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) return fail("Unknown school.");
  const schoolId = await schoolIdForSlug(parsed.data);
  if (!schoolId) return fail("Unknown school.");
  const saved = await withUserScope(user.id, async (tx) => {
    const existing = await tx
      .select({ id: savedSchools.id })
      .from(savedSchools)
      .where(and(eq(savedSchools.userId, user.id), eq(savedSchools.lawSchoolId, schoolId)))
      .limit(1);
    if (existing[0]) {
      await tx.delete(savedSchools).where(eq(savedSchools.id, existing[0].id));
      return false;
    }
    const [row] = await tx
      .insert(savedSchools)
      .values({ userId: user.id, lawSchoolId: schoolId })
      .returning({ id: savedSchools.id });
    await tx.insert(savedSchoolStatusHistory).values({
      userId: user.id,
      savedSchoolId: row!.id,
      fromStatus: null,
      toStatus: "researching",
    });
    return true;
  });
  revalidatePath("/saved");
  revalidatePath("/dashboard");
  return ok({ saved });
}

const updateSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(SAVED_STATUSES),
  notes: z.string().max(5000).optional(),
});

export async function updateSavedSchool(
  input: z.input<typeof updateSchema>,
): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.");
  const { id, status, notes } = parsed.data;
  const found = await withUserScope(user.id, async (tx) => {
    const cur = (await tx.select().from(savedSchools).where(eq(savedSchools.id, id)).limit(1))[0];
    if (!cur) return false; // RLS hides other users' rows: indistinguishable from "not found"
    await tx
      .update(savedSchools)
      .set({ status, notes: notes ?? cur.notes, updatedAt: new Date() })
      .where(eq(savedSchools.id, id));
    if (cur.status !== status) {
      await tx
        .insert(savedSchoolStatusHistory)
        .values({ userId: user.id, savedSchoolId: id, fromStatus: cur.status, toStatus: status });
    }
    return true;
  });
  if (!found) return fail("That saved school was not found.", "not_found");
  revalidatePath("/saved");
  revalidatePath("/dashboard");
  return ok();
}

export async function removeSavedSchool(id: string): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return fail("Your session has ended. Sign in again.", "unauthenticated");
  if (!z.string().uuid().safeParse(id).success) return fail("Invalid request.");
  await withUserScope(user.id, (tx) => tx.delete(savedSchools).where(eq(savedSchools.id, id)));
  revalidatePath("/saved");
  return ok();
}
