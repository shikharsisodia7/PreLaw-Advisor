"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applicantInstitutions } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import { TRANSCRIPT_STATUSES } from "@/lib/status";
import { type ActionResult, fail, ok } from "./result";

const optText = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((s) => (s?.trim() ? s.trim() : null));
const optDate = z
  .string()
  .optional()
  .nullable()
  .transform((s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null));

const fields = {
  name: z.string().trim().min(1, "Enter the institution's name").max(200),
  location: optText(200),
  degree: optText(200),
  startDate: optDate,
  endDate: optDate,
  notes: optText(2000),
};
// Dates are YYYY-MM-DD strings, so text comparison is calendar order.
const datesInOrder = (d: { startDate: string | null; endDate: string | null }) =>
  !d.startDate || !d.endDate || d.endDate >= d.startDate;
const DATES_MESSAGE = { message: "The end date must be on or after the start date" };

const schema = z
  .object({
    ...fields,
    transcriptStatus: z.enum(TRANSCRIPT_STATUSES).default("not_requested"),
  })
  .refine(datesInOrder, DATES_MESSAGE);

/** Editing keeps the transcript status, which has its own control. */
const updateSchema = z
  .object({ id: z.string().uuid(), ...fields })
  .refine(datesInOrder, DATES_MESSAGE);

/** Add a college or university the student attended. */
export async function addInstitution(input: z.input<typeof schema>): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = schema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid institution.", "invalid");
  const count = await withUserScope(u.id, async (tx) => {
    const rows = await tx.select({ id: applicantInstitutions.id }).from(applicantInstitutions);
    if (rows.length >= 20) return rows.length;
    await tx.insert(applicantInstitutions).values({ ...p.data, userId: u.id });
    return rows.length;
  });
  if (count >= 20) return fail("You can list up to 20 institutions.", "invalid");
  revalidatePath("/profile");
  return ok();
}

/** Change the details of an institution the student already listed. */
export async function updateInstitution(
  input: z.input<typeof updateSchema>,
): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = updateSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid institution.", "invalid");
  const { id, ...values } = p.data;
  const r = await withUserScope(u.id, (tx) =>
    tx
      .update(applicantInstitutions)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(applicantInstitutions.id, id))
      .returning({ id: applicantInstitutions.id }),
  );
  if (!r.length) return fail("Institution not found.", "not_found");
  revalidatePath("/profile");
  return ok();
}

const statusSchema = z.object({ id: z.string().uuid(), status: z.enum(TRANSCRIPT_STATUSES) });

export async function setTranscriptStatus(
  input: z.input<typeof statusSchema>,
): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  const p = statusSchema.safeParse(input);
  if (!p.success) return fail("Invalid request.", "invalid");
  const r = await withUserScope(u.id, (tx) =>
    tx
      .update(applicantInstitutions)
      .set({ transcriptStatus: p.data.status, updatedAt: new Date() })
      .where(eq(applicantInstitutions.id, p.data.id))
      .returning({ id: applicantInstitutions.id }),
  );
  if (!r.length) return fail("Institution not found.", "not_found");
  revalidatePath("/profile");
  return ok();
}

export async function deleteInstitution(id: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return fail("Your session has ended. Sign in again.", "unauthenticated");
  if (!z.string().uuid().safeParse(id).success) return fail("Invalid request.", "invalid");
  await withUserScope(u.id, (tx) =>
    tx.delete(applicantInstitutions).where(eq(applicantInstitutions.id, id)),
  );
  revalidatePath("/profile");
  return ok();
}
