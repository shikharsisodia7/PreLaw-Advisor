"use server";

import { and, eq, inArray, or, sql } from "drizzle-orm";
import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import type * as schema from "@/db/schema";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  adminAuditLog,
  legalOpportunities,
  legalOpportunityPracticeAreas,
  opportunityCandidates,
  opportunityListingRevisions,
  opportunityReviewActions,
  opportunitySources,
  opportunityVerifications,
  practiceAreas,
  savedOpportunities,
  type ReviewAction,
} from "@/db/schema";
import { getDb, type Database } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { DEFAULT_TIME_ZONE, daysUntil, todayIn } from "@/lib/deadlines";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/session";
import { assertPublisher, assertReviewer } from "@/lib/opportunities/auth";
import {
  DEFAULT_VERIFICATION_WINDOW_DAYS,
  addDays,
  deadlinePassed,
} from "@/lib/opportunities/availability";
import { fieldDiff } from "@/lib/opportunities/diff";
import { editDecision, revisionConflicts, revisionPatch } from "@/lib/opportunities/edit-policy";
import { dedupeKey, findDuplicates, slugify, urlKey } from "@/lib/opportunities/normalize";
import {
  candidateDecisionSchema,
  listingInputSchema,
  manualCheckSchema,
  optText,
  savedUpdateSchema,
  sourceInputSchema,
  suggestionSchema,
  verificationConfirmSchema,
  type ListingInput,
} from "@/lib/opportunities/schemas";
import { type ActionResult, fail, ok } from "./result";

/*
 * Experience Finder actions. Every action resolves the session itself and validates input.
 * Reviewers (data_reviewer or admin) review and verify; only admins publish or unpublish,
 * approve or reject a reviewer's edit to a published listing, and edit the source registry.
 * Every review step writes an append-only opportunity_review_actions row and an
 * admin_audit_log row. Nothing here publishes a listing except publishListing, and nothing
 * changes a published listing's content on a reviewer's word alone.
 */

type Db = Database;
/** The database or a transaction on it: both share PgDatabase's query API. */
type Tx = PgDatabase<NodePgQueryResultHKT, typeof schema>;

const uuid = z.string().uuid();
const today = () => todayIn(DEFAULT_TIME_ZONE);
const signedOut = () => fail("Sign in to continue.", "unauthenticated");
const notReviewer = () => fail("Only Experience Finder reviewers can do this.", "unauthenticated");
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Check the form.";

const CONSTRAINT_MESSAGES: [RegExp, string][] = [
  [/legal_opportunities_published_verified/, "Only verified listings can be published."],
  [
    /legal_opportunities_accepting_verified/,
    "“Accepting applications” needs a verification: confirm you read the official page.",
  ],
  [/legal_opportunities_deadline_fixed/, "A fixed deadline needs its date."],
  [
    /legal_opportunities_urls|opportunity_candidates_url|opportunity_sources_url/,
    "URLs must start with http:// or https://.",
  ],
  [
    /opportunity_sources_url_unique|opportunity_sources_url_key/,
    "That URL is already in the registry.",
  ],
  [/saved_opportunities/, "That listing is no longer published."],
  [
    /opportunity_listing_revisions_one_pending/,
    "Another edit to this listing was proposed at the same time. Reload the page and try again.",
  ],
];

function dbFail(err: unknown): ActionResult<never> {
  const e = err as { message?: string; cause?: { message?: string; constraint?: string } };
  const text = `${e?.cause?.constraint ?? ""} ${e?.cause?.message ?? ""} ${e?.message ?? ""}`;
  for (const [re, msg] of CONSTRAINT_MESSAGES) if (re.test(text)) return fail(msg, "invalid");
  console.error("opportunities action failed", e?.cause?.message ?? e?.message);
  return fail("Could not save. Please try again.", "server");
}

async function writeReview(
  tx: Tx,
  row: {
    actorId: string | null;
    action: ReviewAction;
    opportunityId?: string | null;
    candidateId?: string | null;
    fromStatus?: string | null;
    toStatus?: string | null;
    note?: string | null;
    diff?: Record<string, unknown>;
  },
) {
  await tx.insert(opportunityReviewActions).values({
    actorId: row.actorId,
    action: row.action,
    opportunityId: row.opportunityId ?? null,
    candidateId: row.candidateId ?? null,
    fromStatus: row.fromStatus ?? null,
    toStatus: row.toStatus ?? null,
    note: row.note ?? null,
    diff: row.diff ?? {},
  });
}

async function audit(
  tx: Tx,
  actorId: string,
  action: string,
  entityTable: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await tx
    .insert(adminAuditLog)
    .values({ adminId: actorId, action, entityTable, entityId, details });
}

function revalidateAll(slug?: string) {
  revalidatePath("/experience");
  if (slug) revalidatePath(`/experience/${slug}`);
  revalidatePath("/admin/opportunities");
}

/** Read-on date: today or up to 30 days ago (never in the future). */
function verifiedTimestamp(readOn: string): Date | string {
  const d = daysUntil(readOn, today());
  if (d > 0) return "The date you read the page cannot be in the future.";
  if (d < -30) return "Re-read the page: the confirmation must be within the last 30 days.";
  return d === 0 ? new Date() : new Date(`${readOn}T12:00:00Z`);
}

async function windowFor(tx: Tx, sourceId: string | null): Promise<number> {
  if (!sourceId) return DEFAULT_VERIFICATION_WINDOW_DAYS;
  const [s] = await tx
    .select({ d: opportunitySources.verificationFrequencyDays })
    .from(opportunitySources)
    .where(eq(opportunitySources.id, sourceId))
    .limit(1);
  return s?.d ?? DEFAULT_VERIFICATION_WINDOW_DAYS;
}

async function uniqueSlug(tx: Tx, base: string): Promise<string> {
  const slugPattern = `${base}-%`;
  const taken = await tx
    .select({ slug: legalOpportunities.slug })
    .from(legalOpportunities)
    .where(
      or(eq(legalOpportunities.slug, base), sql`${legalOpportunities.slug} like ${slugPattern}`),
    );
  const set = new Set(taken.map((t) => t.slug));
  if (!set.has(base)) return base;
  for (let i = 2; i < 1000; i++) if (!set.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

async function validAreaIds(tx: Tx, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await tx
    .select({ id: practiceAreas.id })
    .from(practiceAreas)
    .where(and(inArray(practiceAreas.id, ids), eq(practiceAreas.status, "active")));
  return rows.map((r) => r.id);
}

/** Exact duplicates (same dedupe key or same URL) among listings and open candidates. */
async function exactDuplicate(
  db: Db,
  proposal: { organization: string | null; title: string | null; url: string },
  excludeCandidateId?: string,
) {
  const key = dedupeKey(proposal);
  const [listings, candidates] = await Promise.all([
    db
      .select({
        id: legalOpportunities.id,
        organization: legalOpportunities.organization,
        title: legalOpportunities.title,
        dedupeKey: legalOpportunities.dedupeKey,
        applicationUrl: legalOpportunities.applicationUrl,
        sourceUrl: legalOpportunities.sourceUrl,
      })
      .from(legalOpportunities)
      .limit(5000),
    db
      .select({
        id: opportunityCandidates.id,
        organization: opportunityCandidates.organization,
        title: opportunityCandidates.title,
        dedupeKey: opportunityCandidates.dedupeKey,
        url: opportunityCandidates.url,
      })
      .from(opportunityCandidates)
      .where(inArray(opportunityCandidates.status, ["new", "in_review", "needs_info", "approved"]))
      .limit(5000),
  ]);
  const strong = <T>(m: { item: T; reason: string }[]) =>
    m.find((x) => x.reason !== "similar_title")?.item ?? null;
  return {
    key,
    listing: strong(
      findDuplicates(
        proposal,
        listings.map((l) => ({ ...l, urls: [l.applicationUrl, l.sourceUrl] })),
      ),
    ),
    candidate: strong(
      findDuplicates(
        proposal,
        candidates.filter((c) => c.id !== excludeCandidateId).map((c) => ({ ...c, urls: [c.url] })),
      ),
    ),
  };
}

// ── Students ────────────────────────────────────────────────────────────────

const SUGGEST_PER_HOUR = { window: 60 * 60, max: 5 };
const SUGGEST_PER_DAY = { window: 24 * 60 * 60, max: 15 };

/** A student suggests an official page. It becomes a candidate for review, never a listing. */
export async function suggestOpportunity(input: {
  url: string;
  organization?: string;
  title?: string;
  notes?: string;
}): Promise<ActionResult<{ id: string }>> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  const p = suggestionSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const [hour, day] = await Promise.all([
    consumeRateLimit(`opp-suggest:h:${user.id}`, SUGGEST_PER_HOUR),
    consumeRateLimit(`opp-suggest:d:${user.id}`, SUGGEST_PER_DAY),
  ]);
  if (!hour.allowed || !day.allowed)
    return fail(
      "You have sent several suggestions recently. Please try again later.",
      "rate_limited",
    );
  const d = p.data;
  const db = getDb();
  try {
    const dup = await exactDuplicate(db, {
      organization: d.organization,
      title: d.title,
      url: d.url,
    });
    const id = await db.transaction(async (tx) => {
      const [c] = await tx
        .insert(opportunityCandidates)
        .values({
          origin: "student_suggestion",
          status: "new",
          organization: d.organization,
          title: d.title,
          url: d.url,
          proposed: { notes: d.notes, organization: d.organization, title: d.title },
          dedupeKey: dup.key,
          duplicateOfOpportunityId: dup.listing?.id ?? null,
          duplicateOfCandidateId: dup.candidate?.id ?? null,
          submittedBy: user.id,
        })
        .returning({ id: opportunityCandidates.id });
      await writeReview(tx, {
        actorId: user.id,
        action: "candidate_created",
        candidateId: c!.id,
        toStatus: "new",
        note: "Suggested by a student",
      });
      return c!.id;
    });
    revalidatePath("/admin/opportunities");
    return ok({ id });
  } catch (err) {
    return dbFail(err);
  }
}

export async function saveOpportunity(opportunityId: string): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  if (!uuid.safeParse(opportunityId).success) return fail("Invalid request.", "invalid");
  const [pub] = await getDb()
    .select({ id: legalOpportunities.id, slug: legalOpportunities.slug })
    .from(legalOpportunities)
    .where(
      and(
        eq(legalOpportunities.id, opportunityId),
        eq(legalOpportunities.publicationStatus, "published"),
      ),
    )
    .limit(1);
  if (!pub) return fail("That listing is not available.", "not_found");
  try {
    await withUserScope(user.id, (tx) =>
      tx
        .insert(savedOpportunities)
        .values({ userId: user.id, opportunityId })
        .onConflictDoNothing(),
    );
  } catch (err) {
    return dbFail(err);
  }
  revalidatePath("/saved-opportunities");
  revalidatePath(`/experience/${pub.slug}`);
  return ok();
}

export async function updateSavedOpportunity(input: {
  id: string;
  status: string;
  notes?: string;
  ownDeadline?: string;
  appliedOn?: string;
}): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  const p = savedUpdateSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  if (p.data.appliedOn && daysUntil(p.data.appliedOn, today()) > 0)
    return fail("The date you applied cannot be in the future.", "invalid");
  try {
    const rows = await withUserScope(user.id, (tx) =>
      tx
        .update(savedOpportunities)
        .set({
          status: p.data.status,
          notes: p.data.notes,
          ownDeadline: p.data.ownDeadline,
          appliedOn: p.data.appliedOn,
          updatedAt: new Date(),
        })
        .where(eq(savedOpportunities.id, p.data.id))
        .returning({ id: savedOpportunities.id }),
    );
    if (!rows.length) return fail("Saved item not found.", "not_found");
  } catch (err) {
    // RLS WITH CHECK requires the listing to still be published.
    if (
      /row-level security|saved_opportunities/i.test(
        String((err as Error)?.message ?? "") +
          String((err as { cause?: Error })?.cause?.message ?? ""),
      )
    )
      return fail(
        "That listing is no longer published. You can remove it from your list.",
        "invalid",
      );
    return dbFail(err);
  }
  revalidatePath("/saved-opportunities");
  return ok();
}

export async function removeSavedOpportunity(id: string): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return signedOut();
  if (!uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const rows = await withUserScope(user.id, (tx) =>
    tx
      .delete(savedOpportunities)
      .where(eq(savedOpportunities.id, id))
      .returning({ id: savedOpportunities.id }),
  );
  if (!rows.length) return fail("Saved item not found.", "not_found");
  revalidatePath("/saved-opportunities");
  return ok();
}

// ── Reviewers: candidates ───────────────────────────────────────────────────

/** A reviewer adds a lead by hand. It enters the same candidate queue. */
export async function addLead(input: {
  url: string;
  organization?: string;
  title?: string;
  notes?: string;
  sourceId?: string;
}): Promise<ActionResult<{ id: string }>> {
  const r = await assertReviewer();
  if (!r) return notReviewer();
  const p = suggestionSchema
    .extend({
      sourceId: z
        .string()
        .optional()
        .transform((s) => s || null)
        .refine((s) => s === null || uuid.safeParse(s).success, "Unknown source."),
    })
    .safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const d = p.data;
  const db = getDb();
  try {
    const dup = await exactDuplicate(db, {
      organization: d.organization,
      title: d.title,
      url: d.url,
    });
    const id = await db.transaction(async (tx) => {
      const [c] = await tx
        .insert(opportunityCandidates)
        .values({
          origin: "admin_entry",
          organization: d.organization,
          title: d.title,
          url: d.url,
          sourceId: d.sourceId,
          proposed: { notes: d.notes },
          dedupeKey: dup.key,
          duplicateOfOpportunityId: dup.listing?.id ?? null,
          duplicateOfCandidateId: dup.candidate?.id ?? null,
          submittedBy: r.user.id,
        })
        .returning({ id: opportunityCandidates.id });
      await writeReview(tx, {
        actorId: r.user.id,
        action: "candidate_created",
        candidateId: c!.id,
        toStatus: "new",
        note: d.notes,
      });
      await audit(tx, r.user.id, "opportunity_candidate.create", "opportunity_candidates", c!.id, {
        url: d.url,
      });
      return c!.id;
    });
    revalidatePath("/admin/opportunities");
    return ok({ id });
  } catch (err) {
    return dbFail(err);
  }
}

const DECISION_ACTION: Record<string, ReviewAction> = {
  in_review: "note",
  needs_info: "needs_info",
  rejected: "rejected",
  duplicate: "marked_duplicate",
};

/** Start review, ask for information, reject, or mark/merge as a duplicate. */
export async function decideCandidate(input: {
  candidateId: string;
  decision: string;
  note?: string;
  duplicateOfOpportunityId?: string;
  duplicateOfCandidateId?: string;
}): Promise<ActionResult> {
  const r = await assertReviewer();
  if (!r) return notReviewer();
  const p = candidateDecisionSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const d = p.data;
  const db = getDb();
  const [c] = await db
    .select()
    .from(opportunityCandidates)
    .where(eq(opportunityCandidates.id, d.candidateId))
    .limit(1);
  if (!c) return fail("Candidate not found.", "not_found");
  if (c.status === "approved" || c.status === "duplicate" || c.status === "rejected")
    if (d.decision !== "in_review")
      return fail("This candidate is already resolved. Reopen it first.", "invalid");
  if (d.duplicateOfCandidateId === c.id)
    return fail("A candidate cannot duplicate itself.", "invalid");
  if (d.duplicateOfOpportunityId) {
    const [o] = await db
      .select({ id: legalOpportunities.id })
      .from(legalOpportunities)
      .where(eq(legalOpportunities.id, d.duplicateOfOpportunityId))
      .limit(1);
    if (!o) return fail("That listing does not exist.", "invalid");
  }
  try {
    await db.transaction(async (tx) => {
      const patch: Partial<typeof opportunityCandidates.$inferInsert> = {
        status: d.decision,
        reviewerId: r.user.id,
        reviewerNote: d.note ?? c.reviewerNote,
        updatedAt: new Date(),
      };
      if (d.decision === "duplicate") {
        patch.duplicateOfOpportunityId = d.duplicateOfOpportunityId;
        patch.duplicateOfCandidateId = d.duplicateOfCandidateId;
        // Merging into a listing links the candidate to it, so its history shows the lead.
        if (d.duplicateOfOpportunityId) patch.opportunityId = d.duplicateOfOpportunityId;
      }
      await tx.update(opportunityCandidates).set(patch).where(eq(opportunityCandidates.id, c.id));
      await writeReview(tx, {
        actorId: r.user.id,
        action: DECISION_ACTION[d.decision]!,
        candidateId: c.id,
        opportunityId: d.decision === "duplicate" ? d.duplicateOfOpportunityId : null,
        fromStatus: c.status,
        toStatus: d.decision,
        note: d.note,
        diff:
          d.decision === "duplicate"
            ? {
                duplicateOfOpportunityId: d.duplicateOfOpportunityId,
                duplicateOfCandidateId: d.duplicateOfCandidateId,
              }
            : {},
      });
      await audit(
        tx,
        r.user.id,
        `opportunity_candidate.${d.decision}`,
        "opportunity_candidates",
        c.id,
        {
          from: c.status,
          to: d.decision,
          note: d.note,
        },
      );
    });
  } catch (err) {
    return dbFail(err);
  }
  revalidatePath("/admin/opportunities");
  return ok();
}

function listingColumns(d: ListingInput) {
  return {
    organization: d.organization,
    title: d.title,
    description: d.description,
    category: d.category,
    employerType: d.employerType,
    city: d.city,
    state: d.state,
    country: d.country,
    workMode: d.workMode,
    compensation: d.compensation,
    compensationText: d.compensationText,
    terms: d.terms,
    commitment: d.commitment,
    eligibilityText: d.eligibilityText,
    classYears: d.classYears,
    undergradEligible: d.undergradEligible,
    majorRequirements: d.majorRequirements,
    experienceRequirements: d.experienceRequirements,
    deadline: d.deadlineKind === "fixed" ? d.deadline : null,
    deadlineKind: d.deadlineKind,
    deadlineText: d.deadlineText,
    cycle: d.cycle,
    recurrence: d.recurrence,
    applicationUrl: d.applicationUrl,
    sourceUrl: d.sourceUrl,
    sourceId: d.sourceId,
    sourceAuthority: d.sourceAuthority,
    evidenceExcerpt: d.evidenceExcerpt,
    availability: d.availability,
    dedupeKey: dedupeKey({
      organization: d.organization,
      title: d.title,
      url: d.applicationUrl ?? d.sourceUrl,
      cycle: d.cycle,
    }),
  };
}

/**
 * Create a listing from a candidate. With the "I read the official application page on <date>"
 * confirmation the listing is verified; without it the listing stays pending review. Either way
 * it is a draft: only an administrator publishes.
 */
export async function createListingFromCandidate(
  candidateId: string,
  input: unknown,
  confirm: { confirmRead: boolean; readOn: string } | null,
): Promise<ActionResult<{ id: string }>> {
  const r = await assertReviewer();
  if (!r) return notReviewer();
  if (!uuid.safeParse(candidateId).success) return fail("Invalid request.", "invalid");
  const p = listingInputSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  let verifiedAt: Date | null = null;
  if (confirm?.confirmRead) {
    const cp = verificationConfirmSchema.safeParse(confirm);
    if (!cp.success) return fail(firstIssue(cp.error), "invalid");
    const ts = verifiedTimestamp(cp.data.readOn);
    if (typeof ts === "string") return fail(ts, "invalid");
    verifiedAt = ts;
  }
  const d = p.data;
  if (d.availability === "accepting" && !verifiedAt)
    return fail(
      "“Accepting applications” needs your confirmation that you read the official page.",
      "invalid",
    );
  const db = getDb();
  const [c] = await db
    .select()
    .from(opportunityCandidates)
    .where(eq(opportunityCandidates.id, candidateId))
    .limit(1);
  if (!c) return fail("Candidate not found.", "not_found");
  if (c.status === "approved" || c.status === "duplicate" || c.status === "rejected")
    return fail("This candidate is already resolved.", "invalid");
  const cols = listingColumns(d);
  const dup = await db
    .select({ id: legalOpportunities.id })
    .from(legalOpportunities)
    .where(eq(legalOpportunities.dedupeKey, cols.dedupeKey))
    .limit(1);
  if (dup[0])
    return fail(
      "A listing with the same organization, title and application page already exists. Merge into it instead.",
      "invalid",
    );
  try {
    const id = await db.transaction(async (tx) => {
      const slug = await uniqueSlug(tx, slugify(d.organization, d.title));
      const [o] = await tx
        .insert(legalOpportunities)
        .values({
          ...cols,
          slug,
          retrievedAt: verifiedAt ?? c.checkedAt ?? new Date(),
          lastVerifiedAt: verifiedAt,
          verifiedBy: verifiedAt ? r.user.id : null,
          verificationStatus: verifiedAt ? "verified" : "pending_review",
          publicationStatus: verifiedAt ? "in_review" : "draft",
          createdBy: r.user.id,
        })
        .returning({ id: legalOpportunities.id });
      const areaIds = await validAreaIds(tx, d.practiceAreaIds);
      if (areaIds.length)
        await tx
          .insert(legalOpportunityPracticeAreas)
          .values(areaIds.map((a) => ({ opportunityId: o!.id, practiceAreaId: a })));
      await tx
        .update(opportunityCandidates)
        .set({
          status: "approved",
          opportunityId: o!.id,
          reviewerId: r.user.id,
          updatedAt: new Date(),
        })
        .where(eq(opportunityCandidates.id, c.id));
      await writeReview(tx, {
        actorId: r.user.id,
        action: "approved",
        candidateId: c.id,
        opportunityId: o!.id,
        fromStatus: c.status,
        toStatus: "approved",
        diff: fieldDiff(null, { ...cols, practiceAreaIds: areaIds }),
      });
      if (verifiedAt) {
        await tx.insert(opportunityVerifications).values({
          opportunityId: o!.id,
          checkedAt: verifiedAt,
          method: "manual",
          result: "confirmed",
          note: `Reviewer read the official application page on ${confirm!.readOn}.`,
          actorId: r.user.id,
        });
        await writeReview(tx, {
          actorId: r.user.id,
          action: "verified",
          opportunityId: o!.id,
          fromStatus: "pending_review",
          toStatus: "verified",
          note: `Read the official application page on ${confirm!.readOn}.`,
        });
      }
      await audit(tx, r.user.id, "opportunity.create", "legal_opportunities", o!.id, {
        candidateId: c.id,
        verified: !!verifiedAt,
      });
      return o!.id;
    });
    revalidateAll();
    return ok({ id });
  } catch (err) {
    return dbFail(err);
  }
}

// ── Reviewers: listings ─────────────────────────────────────────────────────

async function loadListing(db: Db, id: string) {
  if (!uuid.safeParse(id).success) return null;
  const [o] = await db
    .select()
    .from(legalOpportunities)
    .where(eq(legalOpportunities.id, id))
    .limit(1);
  return o ?? null;
}

/**
 * Edit a listing. Administrators' edits, and reviewers' edits to listings that are not public,
 * are applied at once. A reviewer's edit to a PUBLISHED listing is stored as a pending revision
 * (`opportunity_listing_revisions`) and the live listing stays as it was until an administrator
 * approves it (`approveListingRevision`). A newer reviewer edit supersedes an older pending one.
 */
export async function updateListing(
  id: string,
  input: unknown,
): Promise<ActionResult<{ pending: boolean }>> {
  const r = await assertReviewer();
  if (!r) return notReviewer();
  const p = listingInputSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const db = getDb();
  const o = await loadListing(db, id);
  if (!o) return fail("Listing not found.", "not_found");
  const d = p.data;
  if (d.availability === "accepting" && !o.lastVerifiedAt)
    return fail("Verify the listing before marking it accepting applications.", "invalid");
  const cols = listingColumns(d);
  const decision = editDecision({ isAdmin: r.isAdmin, publicationStatus: o.publicationStatus });
  try {
    const pending = await db.transaction(async (tx) => {
      const before = await tx
        .select({ id: legalOpportunityPracticeAreas.practiceAreaId })
        .from(legalOpportunityPracticeAreas)
        .where(eq(legalOpportunityPracticeAreas.opportunityId, o.id));
      const areaIds = await validAreaIds(tx, d.practiceAreaIds);
      const diff = fieldDiff(
        { ...o, practiceAreaIds: before.map((b) => b.id) },
        { ...cols, practiceAreaIds: areaIds },
      );
      if (decision === "propose") {
        // dedupeKey is derived from organization, title and URL; it is recomputed on approval.
        const { dedupeKey: _derived, ...revDiff } = diff;
        if (!Object.keys(revDiff).length) return false;
        const now = new Date();
        const superseded = await tx
          .update(opportunityListingRevisions)
          .set({
            status: "superseded",
            decidedAt: now,
            decidedBy: r.user.id,
            decisionNote: "Replaced by a newer proposed edit.",
          })
          .where(
            and(
              eq(opportunityListingRevisions.opportunityId, o.id),
              eq(opportunityListingRevisions.status, "pending"),
            ),
          )
          .returning({ id: opportunityListingRevisions.id });
        const [rev] = await tx
          .insert(opportunityListingRevisions)
          .values({
            opportunityId: o.id,
            proposed: { ...cols, practiceAreaIds: areaIds },
            diff: revDiff,
            submittedBy: r.user.id,
          })
          .returning({ id: opportunityListingRevisions.id });
        await writeReview(tx, {
          actorId: r.user.id,
          action: "edit_proposed",
          opportunityId: o.id,
          fromStatus: o.publicationStatus,
          toStatus: o.publicationStatus,
          note: "Proposed edit to a published listing. It goes live only if an administrator approves it.",
          diff: revDiff,
        });
        await audit(tx, r.user.id, "opportunity.edit_propose", "legal_opportunities", o.id, {
          revisionId: rev!.id,
          fields: Object.keys(revDiff),
          superseded: superseded.map((x) => x.id),
        });
        return true;
      }
      if (!Object.keys(diff).length) return false;
      await tx
        .update(legalOpportunities)
        .set({ ...cols, updatedAt: new Date() })
        .where(eq(legalOpportunities.id, o.id));
      await tx
        .delete(legalOpportunityPracticeAreas)
        .where(eq(legalOpportunityPracticeAreas.opportunityId, o.id));
      if (areaIds.length)
        await tx
          .insert(legalOpportunityPracticeAreas)
          .values(areaIds.map((a) => ({ opportunityId: o.id, practiceAreaId: a })));
      await writeReview(tx, {
        actorId: r.user.id,
        action: "edited",
        opportunityId: o.id,
        fromStatus: o.publicationStatus,
        toStatus: o.publicationStatus,
        diff,
      });
      await audit(tx, r.user.id, "opportunity.edit", "legal_opportunities", o.id, {
        fields: Object.keys(diff),
      });
      return false;
    });
    revalidateAll(o.slug);
    return ok({ pending });
  } catch (err) {
    return dbFail(err);
  }
}

async function loadPendingRevision(db: Db, revisionId: string) {
  if (!uuid.safeParse(revisionId).success) return null;
  const [rev] = await db
    .select()
    .from(opportunityListingRevisions)
    .where(eq(opportunityListingRevisions.id, revisionId))
    .limit(1);
  return rev ?? null;
}

class RevisionGone extends Error {}

/**
 * Apply a reviewer's pending edit to the live listing (administrators only). Only the fields
 * the reviewer changed are applied. If any of those fields changed on the live listing since
 * the edit was proposed, approval is refused so nobody's change is silently overwritten.
 */
export async function approveListingRevision(
  revisionId: string,
  note?: string,
): Promise<ActionResult> {
  const admin = await assertPublisher();
  if (!admin) return fail("Only administrators can approve edits.", "unauthenticated");
  const n = optText(2000).safeParse(note ?? "");
  if (!n.success) return fail(firstIssue(n.error), "invalid");
  const db = getDb();
  const rev = await loadPendingRevision(db, revisionId);
  if (!rev) return fail("Proposed edit not found.", "not_found");
  if (rev.status !== "pending") return fail("This proposed edit was already decided.", "invalid");
  const o = await loadListing(db, rev.opportunityId);
  if (!o) return fail("Listing not found.", "not_found");
  const areas = await db
    .select({ id: legalOpportunityPracticeAreas.practiceAreaId })
    .from(legalOpportunityPracticeAreas)
    .where(eq(legalOpportunityPracticeAreas.opportunityId, o.id));
  const conflicts = revisionConflicts(rev.diff, {
    ...o,
    practiceAreaIds: areas.map((a) => a.id),
  });
  if (conflicts.length)
    return fail(
      `The listing changed after this edit was proposed (${conflicts.join(", ")}). Reject it and ask for a new edit.`,
      "invalid",
    );
  const { practiceAreaIds, ...colPatch } = revisionPatch(rev.diff, rev.proposed) as Record<
    string,
    unknown
  > & { practiceAreaIds?: string[] };
  const merged = { ...o, ...colPatch } as typeof o;
  if (merged.availability === "accepting" && !o.lastVerifiedAt)
    return fail("Verify the listing before marking it accepting applications.", "invalid");
  try {
    await db.transaction(async (tx) => {
      const decided = await tx
        .update(opportunityListingRevisions)
        .set({
          status: "approved",
          decidedAt: new Date(),
          decidedBy: admin.id,
          decisionNote: n.data ?? null,
        })
        .where(
          and(
            eq(opportunityListingRevisions.id, rev.id),
            eq(opportunityListingRevisions.status, "pending"),
          ),
        )
        .returning({ id: opportunityListingRevisions.id });
      if (!decided.length) throw new RevisionGone();
      await tx
        .update(legalOpportunities)
        .set({
          ...(colPatch as Partial<typeof legalOpportunities.$inferInsert>),
          dedupeKey: dedupeKey({
            organization: merged.organization,
            title: merged.title,
            url: merged.applicationUrl ?? merged.sourceUrl,
          }),
          updatedAt: new Date(),
        })
        .where(eq(legalOpportunities.id, o.id));
      if (practiceAreaIds) {
        const areaIds = await validAreaIds(tx, practiceAreaIds);
        await tx
          .delete(legalOpportunityPracticeAreas)
          .where(eq(legalOpportunityPracticeAreas.opportunityId, o.id));
        if (areaIds.length)
          await tx
            .insert(legalOpportunityPracticeAreas)
            .values(areaIds.map((a) => ({ opportunityId: o.id, practiceAreaId: a })));
      }
      await writeReview(tx, {
        actorId: admin.id,
        action: "edit_approved",
        opportunityId: o.id,
        fromStatus: o.publicationStatus,
        toStatus: o.publicationStatus,
        note: n.data ?? "Approved a reviewer's proposed edit.",
        diff: rev.diff,
      });
      await audit(tx, admin.id, "opportunity.edit_approve", "legal_opportunities", o.id, {
        revisionId: rev.id,
        proposedBy: rev.submittedBy,
        fields: Object.keys(rev.diff),
      });
    });
  } catch (err) {
    if (err instanceof RevisionGone)
      return fail("This proposed edit was already decided.", "invalid");
    return dbFail(err);
  }
  revalidateAll(o.slug);
  return ok();
}

/** Decline a reviewer's pending edit (administrators only; a reason is required). */
export async function rejectListingRevision(
  revisionId: string,
  note: string,
): Promise<ActionResult> {
  const admin = await assertPublisher();
  if (!admin) return fail("Only administrators can reject edits.", "unauthenticated");
  const n = optText(2000).safeParse(note);
  if (!n.success || !n.data) return fail("Add a note saying why the edit is rejected.", "invalid");
  const db = getDb();
  const rev = await loadPendingRevision(db, revisionId);
  if (!rev) return fail("Proposed edit not found.", "not_found");
  if (rev.status !== "pending") return fail("This proposed edit was already decided.", "invalid");
  const o = await loadListing(db, rev.opportunityId);
  if (!o) return fail("Listing not found.", "not_found");
  try {
    await db.transaction(async (tx) => {
      const decided = await tx
        .update(opportunityListingRevisions)
        .set({
          status: "rejected",
          decidedAt: new Date(),
          decidedBy: admin.id,
          decisionNote: n.data,
        })
        .where(
          and(
            eq(opportunityListingRevisions.id, rev.id),
            eq(opportunityListingRevisions.status, "pending"),
          ),
        )
        .returning({ id: opportunityListingRevisions.id });
      if (!decided.length) throw new RevisionGone();
      await writeReview(tx, {
        actorId: admin.id,
        action: "edit_rejected",
        opportunityId: o.id,
        fromStatus: o.publicationStatus,
        toStatus: o.publicationStatus,
        note: n.data,
        diff: rev.diff,
      });
      await audit(tx, admin.id, "opportunity.edit_reject", "legal_opportunities", o.id, {
        revisionId: rev.id,
        proposedBy: rev.submittedBy,
        note: n.data,
      });
    });
  } catch (err) {
    if (err instanceof RevisionGone)
      return fail("This proposed edit was already decided.", "invalid");
    return dbFail(err);
  }
  revalidatePath(`/admin/opportunities/${o.id}`);
  revalidatePath("/admin/opportunities");
  return ok();
}

/** Mark a listing verified after reading its official application page. */
export async function verifyListing(
  id: string,
  confirm: { confirmRead: boolean; readOn: string },
  extra: { availability?: string; evidenceExcerpt?: string; note?: string } = {},
): Promise<ActionResult> {
  const r = await assertReviewer();
  if (!r) return notReviewer();
  const cp = verificationConfirmSchema.safeParse(confirm);
  if (!cp.success) return fail(firstIssue(cp.error), "invalid");
  const xp = z
    .object({
      availability: z.enum(["accepting", "upcoming", "closed", "unknown"]).optional(),
      evidenceExcerpt: optText(2000),
      note: optText(2000),
    })
    .safeParse({ ...extra, availability: extra.availability || undefined });
  if (!xp.success) return fail(firstIssue(xp.error), "invalid");
  const ts = verifiedTimestamp(cp.data.readOn);
  if (typeof ts === "string") return fail(ts, "invalid");
  const db = getDb();
  const o = await loadListing(db, id);
  if (!o) return fail("Listing not found.", "not_found");
  const availability = xp.data.availability ?? o.availability;
  if (availability === "accepting" && deadlinePassed(o, today()))
    return fail(
      "The published deadline has passed, so it cannot be accepting applications.",
      "invalid",
    );
  try {
    await db.transaction(async (tx) => {
      const win = await windowFor(tx, o.sourceId);
      const patch = {
        verificationStatus: "verified" as const,
        lastVerifiedAt: ts,
        verifiedBy: r.user.id,
        retrievedAt: ts,
        availability,
        evidenceExcerpt: xp.data.evidenceExcerpt ?? o.evidenceExcerpt,
        consecutiveCheckFailures: 0,
        nextCheckDue: addDays(today(), win),
        publicationStatus:
          o.publicationStatus === "draft" ? ("in_review" as const) : o.publicationStatus,
        updatedAt: new Date(),
      };
      await tx.update(legalOpportunities).set(patch).where(eq(legalOpportunities.id, o.id));
      await tx.insert(opportunityVerifications).values({
        opportunityId: o.id,
        checkedAt: ts,
        method: "manual",
        result: "confirmed",
        note: xp.data.note ?? `Reviewer read the official application page on ${cp.data.readOn}.`,
        actorId: r.user.id,
      });
      const reviewerNote = xp.data.note ? ` ${xp.data.note}` : "";
      await writeReview(tx, {
        actorId: r.user.id,
        action: "verified",
        opportunityId: o.id,
        fromStatus: o.verificationStatus,
        toStatus: "verified",
        note: `Read the official application page on ${cp.data.readOn}.${reviewerNote}`,
        diff: fieldDiff(o, {
          availability: patch.availability,
          evidenceExcerpt: patch.evidenceExcerpt,
        }),
      });
      await audit(tx, r.user.id, "opportunity.verify", "legal_opportunities", o.id, {
        readOn: cp.data.readOn,
      });
    });
  } catch (err) {
    return dbFail(err);
  }
  revalidateAll(o.slug);
  return ok();
}

/**
 * Record the result of a manual re-check. "confirmed" refreshes the verification date;
 * "closed" marks the listing closed; "not_found" and "changed" only flag it for follow-up.
 */
export async function recordManualCheck(input: {
  opportunityId: string;
  result: string;
  note?: string;
}): Promise<ActionResult> {
  const r = await assertReviewer();
  if (!r) return notReviewer();
  const p = manualCheckSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const d = p.data;
  if ((d.result === "changed" || d.result === "not_found") && !d.note)
    return fail("Say what changed or what you found.", "invalid");
  const db = getDb();
  const o = await loadListing(db, d.opportunityId);
  if (!o) return fail("Listing not found.", "not_found");
  try {
    await db.transaction(async (tx) => {
      const now = new Date();
      const win = await windowFor(tx, o.sourceId);
      await tx.insert(opportunityVerifications).values({
        opportunityId: o.id,
        method: "manual",
        result: d.result,
        note: d.note,
        actorId: r.user.id,
      });
      const patch: Partial<typeof legalOpportunities.$inferInsert> = { updatedAt: now };
      if (d.result === "confirmed") {
        Object.assign(patch, {
          verificationStatus: "verified",
          lastVerifiedAt: now,
          verifiedBy: r.user.id,
          consecutiveCheckFailures: 0,
          nextCheckDue: addDays(today(), win),
        });
      } else if (d.result === "closed") {
        Object.assign(patch, {
          availability: "closed",
          lastVerifiedAt: now,
          verifiedBy: r.user.id,
          consecutiveCheckFailures: 0,
          nextCheckDue: addDays(today(), win),
        });
      } else if (d.result === "not_found") {
        patch.consecutiveCheckFailures = o.consecutiveCheckFailures + 1;
      }
      await tx.update(legalOpportunities).set(patch).where(eq(legalOpportunities.id, o.id));
      const checkNote = d.note ? ` ${d.note}` : "";
      await writeReview(tx, {
        actorId: r.user.id,
        action: d.result === "closed" ? "marked_closed" : "reverified",
        opportunityId: o.id,
        fromStatus: o.availability,
        toStatus: d.result === "closed" ? "closed" : o.availability,
        note: `Manual check: ${d.result}.${checkNote}`,
      });
      await audit(tx, r.user.id, "opportunity.manual_check", "legal_opportunities", o.id, {
        result: d.result,
      });
    });
  } catch (err) {
    return dbFail(err);
  }
  revalidateAll(o.slug);
  return ok();
}

/** Mark closed or reopen (reopening resets availability to "not verified"). */
export async function setListingClosed(
  id: string,
  closed: boolean,
  note: string,
): Promise<ActionResult> {
  const r = await assertReviewer();
  if (!r) return notReviewer();
  const n = optText(2000).safeParse(note);
  if (!n.success || !n.data) return fail("Add a note saying what you checked.", "invalid");
  const db = getDb();
  const o = await loadListing(db, id);
  if (!o) return fail("Listing not found.", "not_found");
  const to = closed ? "closed" : "unknown";
  if (o.availability === to) return ok();
  try {
    await db.transaction(async (tx) => {
      await tx
        .update(legalOpportunities)
        .set({ availability: to, updatedAt: new Date() })
        .where(eq(legalOpportunities.id, o.id));
      await writeReview(tx, {
        actorId: r.user.id,
        action: closed ? "marked_closed" : "reopened",
        opportunityId: o.id,
        fromStatus: o.availability,
        toStatus: to,
        note: n.data,
      });
      await audit(
        tx,
        r.user.id,
        closed ? "opportunity.close" : "opportunity.reopen",
        "legal_opportunities",
        o.id,
        {
          note: n.data,
        },
      );
    });
  } catch (err) {
    return dbFail(err);
  }
  revalidateAll(o.slug);
  return ok();
}

// ── Administrators: publication ─────────────────────────────────────────────

export async function publishListing(id: string, note?: string): Promise<ActionResult> {
  const admin = await assertPublisher();
  if (!admin) return fail("Only administrators can publish listings.", "unauthenticated");
  const db = getDb();
  const o = await loadListing(db, id);
  if (!o) return fail("Listing not found.", "not_found");
  if (o.publicationStatus === "published") return ok();
  if (o.verificationStatus !== "verified" || !o.lastVerifiedAt)
    return fail("Only verified listings can be published. Verify it first.", "invalid");
  if (deadlinePassed(o, today()))
    return fail(
      "The published deadline has passed. Update the listing before publishing.",
      "invalid",
    );
  try {
    await db.transaction(async (tx) => {
      const win = await windowFor(tx, o.sourceId);
      await tx
        .update(legalOpportunities)
        .set({
          publicationStatus: "published",
          publishedAt: new Date(),
          publishedBy: admin.id,
          nextCheckDue: o.nextCheckDue ?? addDays(today(), win),
          updatedAt: new Date(),
        })
        .where(eq(legalOpportunities.id, o.id));
      await writeReview(tx, {
        actorId: admin.id,
        action: "published",
        opportunityId: o.id,
        fromStatus: o.publicationStatus,
        toStatus: "published",
        note: note?.slice(0, 2000) || null,
      });
      await audit(tx, admin.id, "opportunity.publish", "legal_opportunities", o.id, {
        from: o.publicationStatus,
      });
    });
  } catch (err) {
    return dbFail(err);
  }
  revalidateAll(o.slug);
  return ok();
}

export async function unpublishListing(id: string, note: string): Promise<ActionResult> {
  const admin = await assertPublisher();
  if (!admin) return fail("Only administrators can unpublish listings.", "unauthenticated");
  const n = optText(2000).safeParse(note);
  if (!n.success || !n.data)
    return fail("Add a note saying why it is being unpublished.", "invalid");
  const db = getDb();
  const o = await loadListing(db, id);
  if (!o) return fail("Listing not found.", "not_found");
  if (o.publicationStatus !== "published") return fail("This listing is not published.", "invalid");
  try {
    await db.transaction(async (tx) => {
      await tx
        .update(legalOpportunities)
        .set({ publicationStatus: "unpublished", updatedAt: new Date() })
        .where(eq(legalOpportunities.id, o.id));
      await writeReview(tx, {
        actorId: admin.id,
        action: "unpublished",
        opportunityId: o.id,
        fromStatus: "published",
        toStatus: "unpublished",
        note: n.data,
      });
      await audit(tx, admin.id, "opportunity.unpublish", "legal_opportunities", o.id, {
        note: n.data,
      });
    });
  } catch (err) {
    return dbFail(err);
  }
  revalidateAll(o.slug);
  return ok();
}

// ── Administrators: source registry ─────────────────────────────────────────

/**
 * Create or update a registry source. Administrators only: a source marked "allowed" is fetched
 * automatically, so adding or changing one is an administrator's decision. Reviewers can read
 * the registry and link leads to existing sources.
 */
export async function saveSource(
  id: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const r = await assertReviewer();
  if (!r) return notReviewer();
  if (!r.isAdmin) return fail("Only administrators can add or edit registry sources.");
  if (id !== null && !uuid.safeParse(id).success) return fail("Invalid request.", "invalid");
  const p = sourceInputSchema.safeParse(input);
  if (!p.success) return fail(firstIssue(p.error), "invalid");
  const d = p.data;
  const db = getDb();
  const clash = await db
    .select({ id: opportunitySources.id, url: opportunitySources.url })
    .from(opportunitySources);
  const k = urlKey(d.url);
  if (clash.some((c) => c.id !== id && (c.url === d.url || urlKey(c.url) === k)))
    return fail("That URL is already in the registry.", "invalid");
  try {
    const savedId = await db.transaction(async (tx) => {
      if (id) {
        const [before] = await tx
          .select()
          .from(opportunitySources)
          .where(eq(opportunitySources.id, id))
          .limit(1);
        if (!before) throw new NotFound();
        await tx
          .update(opportunitySources)
          .set({ ...d, updatedAt: new Date() })
          .where(eq(opportunitySources.id, id));
        await audit(tx, r.user.id, "opportunity_source.update", "opportunity_sources", id, {
          diff: fieldDiff(before, d),
        });
        return id;
      }
      const [s] = await tx
        .insert(opportunitySources)
        .values({ ...d, createdBy: r.user.id })
        .returning({ id: opportunitySources.id });
      await audit(tx, r.user.id, "opportunity_source.create", "opportunity_sources", s!.id, {
        url: d.url,
        automatedAccess: d.automatedAccess,
      });
      return s!.id;
    });
    revalidatePath("/admin/opportunity-sources");
    return ok({ id: savedId });
  } catch (err) {
    if (err instanceof NotFound) return fail("Source not found.", "not_found");
    return dbFail(err);
  }
}

class NotFound extends Error {}
