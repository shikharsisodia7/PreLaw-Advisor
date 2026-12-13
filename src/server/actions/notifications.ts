"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { notificationPreferences } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { CATEGORY_KEYS, normalizeMuted } from "@/lib/notifications";
import { getSessionUser } from "@/lib/session";
import { type ActionResult, fail, ok } from "./result";

const schema = z.object({
  muted: z
    .array(z.string().refine((k) => CATEGORY_KEYS.has(k), "Unknown notification category"))
    .max(20),
});

/** Turn notification categories off (or back on). Stored per student under RLS. */
export async function saveNotificationPreferences(
  input: z.input<typeof schema>,
): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = schema.safeParse(input);
  if (!p.success) return fail("Unknown notification category.", "invalid");
  const muted = normalizeMuted(p.data.muted);
  await withUserScope(u.id, (tx) =>
    tx
      .insert(notificationPreferences)
      .values({ userId: u.id, mutedCategories: muted })
      .onConflictDoUpdate({
        target: notificationPreferences.userId,
        set: { mutedCategories: muted, updatedAt: new Date() },
      }),
  );
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  return ok();
}
