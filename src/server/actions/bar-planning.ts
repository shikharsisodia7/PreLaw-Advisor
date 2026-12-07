"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applicantProfiles, applicantTestScores } from "@/db/schema";
import { MAX_BAR_TARGETS, uniqueBarCodes } from "@/lib/bar/targets";
import { withUserScope } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import { type ActionResult, fail, ok } from "./result";

/*
 * MPRE score history. MPRE attempts live in applicant_test_scores with test = 'mpre' and are
 * always official attempts (drizzle/0013_lsat_center.sql). Scores are self-reported.
 */

const mpreSchema = z
  .object({
    status: z.enum(["completed", "scheduled"]).default("completed"),
    mpreScore: z
      .union([z.literal(""), z.null(), z.coerce.number()])
      .optional()
      .transform((v) => (v === "" || v === null || v === undefined ? null : v))
      .refine((v) => v === null || (Number.isInteger(v) && v >= 50 && v <= 150), {
        message: "MPRE scaled scores are whole numbers from 50 to 150",
      }),
    testDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the test date as YYYY-MM-DD"),
    notes: z
      .string()
      .max(1000)
      .optional()
      .nullable()
      .transform((s) => (s && s.trim() ? s.trim() : null)),
  })
  .refine((d) => d.status === "scheduled" || d.mpreScore !== null, {
    message: "Enter the scaled score for a completed MPRE",
    path: ["mpreScore"],
  })
  .refine((d) => d.status === "completed" || d.mpreScore === null, {
    message: "A scheduled MPRE has no score yet",
    path: ["mpreScore"],
  });

export type MpreInput = z.input<typeof mpreSchema>;

const signedOut = () => fail("Your session has ended. Sign in again.", "unauthenticated");

export async function addMpreAttempt(input: MpreInput): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = mpreSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Invalid MPRE attempt.", "invalid");
  await withUserScope(u.id, (tx) =>
    tx.insert(applicantTestScores).values({
      userId: u.id,
      test: "mpre",
      attemptKind: "official",
      mpreScore: p.data.mpreScore,
      testDate: p.data.testDate,
      isPlanned: p.data.status === "scheduled",
      attemptStatus: p.data.status,
      notes: p.data.notes,
    }),
  );
  revalidatePath("/bar-planning");
  return ok();
}

export async function deleteMpreAttempt(id: string): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!z.string().uuid().safeParse(id).success) return fail("Invalid request.", "invalid");
  const deleted = await withUserScope(u.id, (tx) =>
    tx
      .delete(applicantTestScores)
      .where(and(eq(applicantTestScores.id, id), eq(applicantTestScores.test, "mpre")))
      .returning({ id: applicantTestScores.id }),
  );
  if (!deleted.length) return fail("MPRE attempt not found.", "not_found");
  revalidatePath("/bar-planning");
  return ok();
}

/**
 * Save the jurisdictions shown on /bar-planning to the student's own profile row (RLS).
 * Unknown codes are dropped; an empty list clears the saved targets.
 */
export async function saveBarTargets(codes: string[]): Promise<ActionResult<{ codes: string[] }>> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  if (!Array.isArray(codes) || codes.length > 100) return fail("Invalid request.", "invalid");
  const clean = uniqueBarCodes(codes.map(String));
  if (clean.length > MAX_BAR_TARGETS)
    return fail(`Choose up to ${MAX_BAR_TARGETS} jurisdictions.`, "invalid");
  await withUserScope(u.id, (tx) =>
    tx
      .insert(applicantProfiles)
      .values({ userId: u.id, barTargetJurisdictions: clean })
      .onConflictDoUpdate({
        target: applicantProfiles.userId,
        set: { barTargetJurisdictions: clean, updatedAt: new Date() },
      }),
  );
  revalidatePath("/bar-planning");
  return ok({ codes: clean });
}
