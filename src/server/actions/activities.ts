"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applicantActivities } from "@/db/schema";
import { ACTIVITY_CATEGORIES } from "@/lib/activities/categories";
import { withUserScope } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import { type ActionResult, fail, ok } from "./result";

const optText = (max: number) =>
  z
    .string()
    .max(max, `Must be ${max} characters or fewer.`)
    .optional()
    .nullable()
    .transform((s) => (s && s.trim() ? s.trim() : null));
const optDate = z
  .string()
  .optional()
  .nullable()
  .transform((s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null));
const optNum = (min: number, max: number, int = false) =>
  z
    .union([z.literal(""), z.null(), z.coerce.number()])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? null : v))
    .refine(
      (v) =>
        v === null || (Number.isFinite(v) && v >= min && v <= max && (!int || Number.isInteger(v))),
      { message: `Must be between ${min} and ${max}.` },
    );

const activitySchema = z
  .object({
    id: z.string().uuid().optional(),
    category: z.enum(ACTIVITY_CATEGORIES),
    title: z.string().trim().min(1, "Enter a role or title.").max(200),
    organization: optText(200),
    location: optText(200),
    description: optText(2000),
    startDate: optDate,
    endDate: optDate,
    isCurrent: z.boolean(),
    hoursPerWeek: optNum(0, 168),
    weeksPerYear: optNum(0, 52, true),
    includeOnResume: z.boolean(),
  })
  .refine((a) => !a.startDate || !a.endDate || a.endDate >= a.startDate, {
    message: "The end date must be on or after the start date.",
  });

export type ActivityInput = z.input<typeof activitySchema>;

/** Create or update one of the signed-in student's activities (RLS limits it to their rows). */
export async function saveActivity(input: ActivityInput): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const parsed = activitySchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form.", "invalid");
  const { id, ...v } = parsed.data;
  const values = {
    ...v,
    endDate: v.isCurrent ? null : v.endDate,
    hoursPerWeek: v.hoursPerWeek === null ? null : String(v.hoursPerWeek),
  };
  const updated = await withUserScope(u.id, async (tx) => {
    if (id) {
      const rows = await tx
        .update(applicantActivities)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(applicantActivities.id, id))
        .returning({ id: applicantActivities.id });
      return rows.length > 0;
    }
    await tx.insert(applicantActivities).values({ userId: u.id, ...values });
    return true;
  });
  if (!updated) return fail("Activity not found.", "not_found");
  revalidatePath("/activities");
  return ok();
}

export async function deleteActivity(id: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  if (!z.string().uuid().safeParse(id).success) return fail("Invalid request.", "invalid");
  const rows = await withUserScope(u.id, (tx) =>
    tx
      .delete(applicantActivities)
      .where(eq(applicantActivities.id, id))
      .returning({ id: applicantActivities.id }),
  );
  if (!rows.length) return fail("Activity not found.", "not_found");
  revalidatePath("/activities");
  return ok();
}
