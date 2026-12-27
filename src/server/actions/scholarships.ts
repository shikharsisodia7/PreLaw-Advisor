"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  adminAuditLog,
  externalScholarshipChecks,
  externalScholarshipRevisions,
  externalScholarships,
  savedScholarships,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { getSessionUser } from "@/lib/session";
import { assertReviewer } from "@/lib/opportunities/auth";
import { adminCheckSchema, savedScholarshipUpdateSchema } from "@/lib/scholarships/schemas";
import { type ActionResult, fail, ok } from "./result";
import { refreshPublicData } from "@/lib/public-cache";

/*
 * Scholarship Finder actions. Every action resolves the session itself and validates input.
 * Saved scholarships are private and written only through `withUserScope` (RLS). Reviewer
 * actions (data_reviewer or admin) record what a person read on the provider's page; they never
 * invent a value. Each one writes a check row, a revision when a field changes, and an
 * admin_audit_log row.
 */

const uuid = z.string().uuid();
const signedOut = () => fail("Sign in to continue.", "unauthenticated");
const notReviewer = () => fail("Only data reviewers can do this.", "unauthenticated");
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Check the form.";

function isRlsRefusal(err: unknown): boolean {
  const e = err as { message?: string; cause?: { message?: string } };
  return /row-level security|saved_scholarships/i.test(
    `${e?.message ?? ""} ${e?.cause?.message ?? ""}`,
  );
}

/** Save a verified scholarship to the signed-in student's list. */
export async function saveScholarship(scholarshipId: string): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  if (!uuid.safeParse(scholarshipId).success) return fail("Invalid request.", "invalid");
  const [pub] = await getDb()
    .select({ id: externalScholarships.id, slug: externalScholarships.slug })
    .from(externalScholarships)
    .where(
      and(
        eq(externalScholarships.id, scholarshipId),
        eq(externalScholarships.verificationStatus, "verified"),
      ),
    )
    .limit(1);
  if (!pub) return fail("That scholarship is not available.", "not_found");
  try {
    await withUserScope(user.id, (tx) =>
      tx.insert(savedScholarships).values({ userId: user.id, scholarshipId }).onConflictDoNothing(),
    );
  } catch (err) {
    console.error("saveScholarship failed", (err as Error)?.message);
    return fail("Could not save. Please try again.", "server");
  }
  revalidatePath("/saved-scholarships");
  revalidatePath(`/scholarships/${pub.slug}`);
  return ok();
}

export async function updateSavedScholarship(input: {
  id: string;
  status: string;
  notes?: string;
  myDeadline?: string;
  awardAmountUsd?: string;
  awardNote?: string;
}): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  const p = savedScholarshipUpdateSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const { id, ...values } = p.data;
  try {
    const rows = await withUserScope(user.id, (tx) =>
      tx
        .update(savedScholarships)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(savedScholarships.id, id))
        .returning({ id: savedScholarships.id }),
    );
    if (!rows.length) return fail("Saved scholarship not found.", "not_found");
  } catch (err) {
    // RLS WITH CHECK requires the scholarship to still be public.
    if (isRlsRefusal(err))
      return fail(
        "That scholarship is no longer listed. You can remove it from your list.",
        "invalid",
      );
    console.error("updateSavedScholarship failed", (err as Error)?.message);
    return fail("Could not save. Please try again.", "server");
  }
  revalidatePath("/saved-scholarships");
  return ok();
}

export async function removeSavedScholarship(id: string): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const rows = await withUserScope(user.id, (tx) =>
    tx
      .delete(savedScholarships)
      .where(eq(savedScholarships.id, id))
      .returning({ id: savedScholarships.id }),
  );
  if (!rows.length) return fail("Saved scholarship not found.", "not_found");
  revalidatePath("/saved-scholarships");
  return ok();
}

// ── Reviewers ───────────────────────────────────────────────────────────────

type ReviewerAction = "confirm" | "withdraw" | "restore";

const RESULT: Record<ReviewerAction, "confirmed" | "withdrawn" | "restored"> = {
  confirm: "confirmed",
  withdraw: "withdrawn",
  restore: "restored",
};

/**
 * confirm: the reviewer read the provider's page today and the record still matches it. Clears
 *   the review flag and failure counter and refreshes "last verified".
 * withdraw: take the scholarship off the public list (verification → pending_review), e.g. a
 *   broken link or a page that no longer supports the record. Nothing is deleted; saved items
 *   say it is no longer listed.
 * restore: list a withdrawn scholarship, or one the seed held for review, after reading the
 *   provider's page today.
 */
async function reviewerAction(
  action: ReviewerAction,
  input: { id: string; note: string },
): Promise<ActionResult> {
  const r = await assertReviewer();
  if (!r) return notReviewer();
  const p = adminCheckSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const db = getDb();
  const [row] = await db
    .select()
    .from(externalScholarships)
    .where(eq(externalScholarships.id, p.data.id))
    .limit(1);
  if (!row) return fail("Scholarship not found.", "not_found");
  if (action === "restore" && row.verificationStatus === "verified")
    return fail("That scholarship is already listed.", "invalid");
  if (action === "confirm" && row.verificationStatus !== "verified")
    return fail("Restore the scholarship before confirming it.", "invalid");
  const actor = `${r.user.name || r.user.email} (${r.isAdmin ? "admin" : "data reviewer"})`;
  const now = new Date();
  const set =
    action === "withdraw"
      ? // reviewedBy names the person, so a later seed run does not list it again.
        { verificationStatus: "pending_review" as const, reviewedBy: actor }
      : {
          verificationStatus: "verified" as const,
          lastVerifiedAt: now,
          reviewedBy: actor,
          needsReview: false,
          needsReviewReason: null,
          consecutiveCheckFailures: 0,
        };
  await db.transaction(async (tx) => {
    const diff: Record<string, { from: unknown; to: unknown }> = {};
    if (set.verificationStatus !== row.verificationStatus)
      diff.verificationStatus = { from: row.verificationStatus, to: set.verificationStatus };
    if ("lastVerifiedAt" in set)
      diff.lastVerifiedAt = { from: row.lastVerifiedAt, to: set.lastVerifiedAt };
    await tx
      .update(externalScholarships)
      .set({ ...set, updatedAt: now })
      .where(eq(externalScholarships.id, row.id));
    await tx.insert(externalScholarshipRevisions).values({
      scholarshipId: row.id,
      origin: "admin",
      previous: Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v.from])),
      diff,
      actor,
      note: p.data.note,
    });
    await tx.insert(externalScholarshipChecks).values({
      scholarshipId: row.id,
      method: "manual",
      result: RESULT[action],
      note: p.data.note,
      actor,
    });
    await tx.insert(adminAuditLog).values({
      adminId: r.user.id,
      action: `scholarship.${action}`,
      entityTable: "external_scholarships",
      entityId: row.id,
      details: { slug: row.slug, note: p.data.note },
    });
  });
  revalidatePath("/admin/scholarships");
  revalidatePath(`/admin/scholarships/${row.id}`);
  revalidatePath("/scholarships");
  revalidatePath(`/scholarships/${row.slug}`);
  await refreshPublicData();
  return ok();
}

export async function confirmScholarship(input: { id: string; note: string }) {
  return reviewerAction("confirm", input);
}
export async function withdrawScholarship(input: { id: string; note: string }) {
  return reviewerAction("withdraw", input);
}
export async function restoreScholarship(input: { id: string; note: string }) {
  return reviewerAction("restore", input);
}
