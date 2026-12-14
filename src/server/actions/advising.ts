"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  ADVISOR_ROLES,
  WHOLE_SCOPES,
  adminAuditLog,
  advisingAppointments,
  advisingEventRegistrations,
  advisingEvents,
  advisingNotes,
  advisingRelationships,
  advisingResources,
  advisorProfiles,
  advisorSharingGrants,
  authUser,
  essayVersionComments,
  essayVersions,
  userDocuments,
  userEssays,
  type ShareScope,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { type UserTx, withUserScope } from "@/lib/db/user-scope";
import { assertAdmin, getSessionUser, type SessionUser } from "@/lib/session";
import { generateInviteCode, normalizeInviteCode } from "@/lib/advising/invite";
import {
  CREATE_FAILURE_MESSAGES,
  INVALID_LINK_MESSAGE,
  invitationInputSchema,
  isCreateOutcome,
} from "@/lib/advising/invitations";
import { generateInvitationToken, isInvitationToken } from "@/lib/advising/invitation-token";
import {
  APPOINTMENT_MODE_KEYS,
  AUDIENCE_KEYS,
  EVENT_KIND_KEYS,
  RESOURCE_KIND_KEYS,
} from "@/lib/advising/labels";
import {
  type Party,
  type RelationshipAction,
  appointmentTransition,
  attendanceCheck,
  canDeleteEvent,
  canEditEvent,
  eventTransition,
  relationshipTransition,
  registrationCheck,
} from "@/lib/advising/rules";
import { type GrantKey, diffGrants } from "@/lib/advising/scopes";
import { TIME_ZONE_IDS, zonedLocalToUtc } from "@/lib/advising/time";
import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import { isIsoDate } from "@/lib/lsat/dates";
import { type ActionResult, fail, ok } from "./result";

/*
 * Server actions for the human Advisor Center. Each one resolves the session itself, validates
 * input with Zod, applies the transition rules in src/lib/advising/rules.ts, and writes through
 * withUserScope so the RLS policies in drizzle/0016_advising.sql are a second check. Advisor
 * actions never take an advisor id from input: the advisor is always the signed-in user.
 * Advisor-role management is admin-only and audited.
 */

const uuid = z.string().uuid();
const optText = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((s) => (s?.trim() ? s.trim() : null));
const reqText = (min: number, max: number) => z.string().trim().min(min).max(max);
const signedOut = () => fail("Your session has ended. Sign in again.", "unauthenticated");
function partyOf(rel: { studentId: string; advisorId: string }, userId: string): Party | null {
  if (rel.studentId === userId) return "student";
  if (rel.advisorId === userId) return "advisor";
  return null;
}
const invalid = (e: z.ZodError) =>
  fail(
    e.issues[0]?.message
      ? `${e.issues[0].path.join(".") || "Input"}: ${e.issues[0].message}`
      : "Invalid input.",
    "invalid",
  );
const notAdvisor = () => fail("This action is for active advisors only.", "unauthenticated");

function revalidateAdvising() {
  revalidatePath("/advising", "layout");
  revalidatePath("/advisor-portal", "layout");
}

/** The signed-in user if they hold an ACTIVE advisor profile (read under their own scope). */
async function requireAdvisor(): Promise<SessionUser | null> {
  const u = await getSessionUser();
  if (!u) return null;
  const p = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .select({ status: advisorProfiles.status })
          .from(advisorProfiles)
          .where(eq(advisorProfiles.userId, u.id))
          .limit(1)
      )[0],
  );
  return p?.status === "active" ? u : null;
}

function pgCode(err: unknown): string | undefined {
  let e: unknown = err;
  for (let i = 0; i < 4 && e && typeof e === "object"; i++) {
    const c = (e as { code?: unknown }).code;
    if (typeof c === "string" && /^[0-9A-Z]{5}$/.test(c)) return c;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}
function pgMessage(err: unknown): string {
  let e: unknown = err;
  for (let i = 0; i < 4 && e && typeof e === "object"; i++) {
    const m = (e as { message?: unknown }).message;
    if (typeof m === "string" && (e as { code?: unknown }).code) return m;
    e = (e as { cause?: unknown }).cause;
  }
  return "";
}

// ── Relationships ───────────────────────────────────────────────────────────

const connectSchema = z.object({
  code: z.string().max(40),
  message: optText(1000),
});

/** Student: connect to an advisor by the invite code the advisor shared. */
export async function connectByInviteCode(
  input: z.input<typeof connectSchema>,
): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = connectSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const code = normalizeInviteCode(p.data.code);
  if (!code)
    return fail("Enter the 8 to 16 letter and number code your advisor gave you.", "invalid");
  const advisor = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .select({ userId: advisorProfiles.userId })
          .from(advisorProfiles)
          .where(and(eq(advisorProfiles.inviteCode, code), eq(advisorProfiles.status, "active")))
          .limit(1)
      )[0],
  );
  if (!advisor)
    return fail("No active advisor uses that code. Check it with your advisor.", "not_found");
  return createStudentRequest(u, advisor.userId, p.data.message);
}

const requestSchema = z.object({ advisorId: z.string().min(1).max(200), message: optText(1000) });

/** Student: request an advisor listed in the directory. */
export async function requestAdvisor(input: z.input<typeof requestSchema>): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = requestSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const listed = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .select({ userId: advisorProfiles.userId })
          .from(advisorProfiles)
          .where(
            and(
              eq(advisorProfiles.userId, p.data.advisorId),
              eq(advisorProfiles.status, "active"),
              eq(advisorProfiles.listedInDirectory, true),
            ),
          )
          .limit(1)
      )[0],
  );
  if (!listed) return fail("That advisor is not in the directory.", "not_found");
  return createStudentRequest(u, listed.userId, p.data.message);
}

async function createStudentRequest(
  u: SessionUser,
  advisorId: string,
  message: string | null,
): Promise<ActionResult> {
  if (advisorId === u.id) return fail("You cannot connect with yourself.", "invalid");
  try {
    const res = await withUserScope(u.id, async (tx) => {
      const adv = (
        await tx
          .select({ accepting: advisorProfiles.acceptingStudents })
          .from(advisorProfiles)
          .where(and(eq(advisorProfiles.userId, advisorId), eq(advisorProfiles.status, "active")))
          .limit(1)
      )[0];
      if (!adv) return fail("That advisor is not available.", "not_found");
      if (!adv.accepting)
        return fail("This advisor is not accepting new students right now.", "invalid");
      const open = await tx
        .select({ id: advisingRelationships.id })
        .from(advisingRelationships)
        .where(
          and(
            eq(advisingRelationships.studentId, u.id),
            eq(advisingRelationships.advisorId, advisorId),
            inArray(advisingRelationships.status, ["pending", "active"]),
          ),
        )
        .limit(1);
      if (open.length)
        return fail(
          "You already have a pending or active connection with this advisor.",
          "invalid",
        );
      await tx.insert(advisingRelationships).values({
        studentId: u.id,
        advisorId,
        status: "pending",
        requestedBy: "student",
        message,
      });
      return ok();
    });
    if (res.ok) revalidateAdvising();
    return res;
  } catch (err) {
    if (pgCode(err) === "23505")
      return fail("You already have a pending or active connection with this advisor.", "invalid");
    throw err;
  }
}

const respondSchema = z.object({
  relationshipId: uuid,
  action: z.enum(["accept", "decline", "withdraw", "end"]),
});

/**
 * Either party: accept / decline (only the party who did not send the request), withdraw (the
 * sender, while pending) or end (either, while active). Ending or declining revokes every grant
 * through the database trigger.
 */
export async function respondToRelationship(
  input: z.input<typeof respondSchema>,
): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = respondSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const res = await withUserScope(u.id, async (tx): Promise<ActionResult> => {
    const rel = (
      await tx
        .select()
        .from(advisingRelationships)
        .where(eq(advisingRelationships.id, p.data.relationshipId))
        .limit(1)
    )[0];
    if (!rel) return fail("Connection not found.", "not_found");
    const actor = partyOf(rel, u.id);
    if (!actor) return fail("Connection not found.", "not_found");
    if (actor === "advisor" && p.data.action === "accept") {
      const me = await tx
        .select({ status: advisorProfiles.status })
        .from(advisorProfiles)
        .where(eq(advisorProfiles.userId, u.id))
        .limit(1);
      if (me[0]?.status !== "active") return notAdvisor();
    }
    const v = relationshipTransition(rel, actor, p.data.action as RelationshipAction);
    if (!v.ok || !v.next) return fail(v.ok ? "Not allowed." : v.reason, "invalid");
    const now = new Date();
    await tx
      .update(advisingRelationships)
      .set({
        status: v.next,
        updatedAt: now,
        ...(p.data.action === "accept" || p.data.action === "decline" ? { respondedAt: now } : {}),
        ...(v.next === "ended" || v.next === "declined" ? { endedAt: now, endedBy: u.id } : {}),
      })
      .where(
        and(eq(advisingRelationships.id, rel.id), eq(advisingRelationships.status, rel.status)),
      );
    return ok();
  }).catch((err: unknown): ActionResult => {
    // The transition trigger in 0018 is the backstop for a concurrent change.
    if (pgCode(err) === "23514")
      return fail("This connection has changed. Reload and try again.", "invalid");
    throw err;
  });
  if (res.ok) revalidateAdvising();
  return res;
}

// ── Advisor-initiated invitations (drizzle/0024, 0027) ───────────────────────
//
// Nothing returned to the advisor may depend on whether an account uses the address, and a
// student acts on an invitation only with the one-time link token. These actions never read
// auth_user for an invitation and never log the email or the token.

/**
 * Advisor: invite a student by email. On success returns the one-time link token, which is
 * shown once and never stored (only its SHA-256 is). The result is identical whether or not an
 * account uses the address; it differs only for the advisor's own state (an open invitation
 * already exists for that address, the 50-invitation limit, or their own email).
 */
export async function createInvitation(
  input: z.input<typeof invitationInputSchema>,
): Promise<ActionResult<{ token: string }>> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = invitationInputSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { token, hash } = generateInvitationToken();
  const outcome = await withUserScope(u.id, async (tx) => {
    const r = await tx.execute(
      sql`select app_create_advising_invitation(${p.data.email}, ${p.data.message}, ${hash}) as outcome`,
    );
    return (r.rows[0] as { outcome?: unknown } | undefined)?.outcome;
  }).catch((err: unknown) => {
    // A query error carries its parameters (the email); log neither.
    throw sanitizedInvitationError("create", err);
  });
  if (!isCreateOutcome(outcome)) return fail("The invitation could not be saved.", "server");
  if (outcome !== "created") return fail(CREATE_FAILURE_MESSAGES[outcome], "invalid");
  revalidateAdvising();
  return ok({ token });
}

/** Advisor: withdraw one of their own open invitations (answered or not, the result is the same). */
export async function withdrawInvitation(input: { invitationId: string }): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = z.object({ invitationId: uuid }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const done = await withUserScope(u.id, async (tx) => {
    const r = await tx.execute(
      sql`select app_withdraw_advising_invitation(${p.data.invitationId}::uuid) as done`,
    );
    return (r.rows[0] as { done?: unknown } | undefined)?.done === true;
  });
  if (!done) return fail("That invitation is no longer open.", "not_found");
  revalidateAdvising();
  return ok();
}

/** An error safe to log: the database code only, never the query parameters (email, token). */
function sanitizedInvitationError(op: string, err: unknown): Error {
  return new Error(`Invitation ${op} failed (${pgCode(err) ?? "unknown error"})`);
}

const tokenSchema = z.object({ token: z.string().max(100) });
const invalidLink = () => fail(INVALID_LINK_MESSAGE, "not_found");

async function answerInvitation(
  input: { token: string },
  fn: "accept" | "decline",
): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = tokenSchema.safeParse(input);
  if (!p.success || !isInvitationToken(p.data.token)) return invalidLink();
  const token = p.data.token;
  try {
    await withUserScope(u.id, (tx) =>
      tx.execute(
        fn === "accept"
          ? sql`select app_accept_advising_invitation(${token}::text)`
          : sql`select app_decline_advising_invitation(${token}::text)`,
      ),
    );
  } catch (err) {
    // Every refusal (unknown, used, withdrawn, expired, another account's) gets one message.
    const code = pgCode(err);
    if (code === "P0002" || code === "23514" || code === "23505") return invalidLink();
    throw sanitizedInvitationError(fn, err);
  }
  revalidateAdvising();
  return ok();
}

/**
 * Student: accept with the one-time link. The database checks the token's hash, that the
 * invitation is pending and unexpired, and that it is addressed to this account's email, then
 * creates an active relationship (requested_by = 'advisor'). Nothing is shared.
 */
export async function acceptInvitation(input: { token: string }): Promise<ActionResult> {
  return answerInvitation(input, "accept");
}

/** Student: decline with the one-time link. The advisor keeps seeing it as Waiting. */
export async function declineInvitation(input: { token: string }): Promise<ActionResult> {
  return answerInvitation(input, "decline");
}

// ── Sharing (student only) ──────────────────────────────────────────────────

const sharingSchema = z.object({
  advisorId: z.string().min(1).max(200),
  scopes: z.array(z.enum(WHOLE_SCOPES)).max(WHOLE_SCOPES.length).default([]),
  essays: z.array(uuid).max(200).default([]),
  documents: z.array(uuid).max(200).default([]),
});

/**
 * Student: set exactly what one advisor may see. Anything not listed is revoked; anything
 * newly listed is granted. Every change is logged by the database trigger.
 */
export async function updateSharing(input: z.input<typeof sharingSchema>): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = sharingSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { advisorId, scopes, essays, documents } = p.data;
  const res = await withUserScope(u.id, async (tx) => {
    if (!(await isActiveWith(tx, u.id, advisorId)))
      return fail("You can share only with an advisor you are connected with.", "invalid");
    // Item grants must name the student's own essays and documents (RLS checks this too).
    const ownEssays = essays.length
      ? new Set(
          (
            await tx
              .select({ id: userEssays.id })
              .from(userEssays)
              .where(and(eq(userEssays.userId, u.id), inArray(userEssays.id, essays)))
          ).map((r) => r.id),
        )
      : new Set<string>();
    const ownDocs = documents.length
      ? new Set(
          (
            await tx
              .select({ id: userDocuments.id })
              .from(userDocuments)
              .where(and(eq(userDocuments.userId, u.id), inArray(userDocuments.id, documents)))
          ).map((r) => r.id),
        )
      : new Set<string>();
    if (ownEssays.size !== new Set(essays).size || ownDocs.size !== new Set(documents).size)
      return fail("You can share only your own essays and documents.", "invalid");
    const current = await tx
      .select({
        id: advisorSharingGrants.id,
        scope: advisorSharingGrants.scope,
        itemId: advisorSharingGrants.itemId,
      })
      .from(advisorSharingGrants)
      .where(
        and(
          eq(advisorSharingGrants.studentId, u.id),
          eq(advisorSharingGrants.advisorId, advisorId),
          isNull(advisorSharingGrants.revokedAt),
        ),
      );
    const desired: GrantKey[] = [
      ...scopes.map((s) => ({ scope: s as ShareScope, itemId: null })),
      ...[...ownEssays].map((id) => ({ scope: "essay" as const, itemId: id })),
      ...[...ownDocs].map((id) => ({ scope: "document" as const, itemId: id })),
    ];
    const { grant, revoke } = diffGrants(current, desired);
    const now = new Date();
    if (revoke.length)
      await tx
        .update(advisorSharingGrants)
        .set({ revokedAt: now, revokedBy: u.id })
        .where(
          and(
            eq(advisorSharingGrants.studentId, u.id),
            inArray(advisorSharingGrants.id, revoke),
            isNull(advisorSharingGrants.revokedAt),
          ),
        );
    if (grant.length)
      await tx
        .insert(advisorSharingGrants)
        .values(
          grant.map((g) => ({ studentId: u.id, advisorId, scope: g.scope, itemId: g.itemId })),
        );
    return ok({ granted: grant.length, revoked: revoke.length });
  });
  if (res.ok) revalidateAdvising();
  return res.ok ? ok() : res;
}

async function isActiveWith(tx: UserTx, studentId: string, advisorId: string) {
  const r = await tx
    .select({ id: advisingRelationships.id })
    .from(advisingRelationships)
    .where(
      and(
        eq(advisingRelationships.studentId, studentId),
        eq(advisingRelationships.advisorId, advisorId),
        eq(advisingRelationships.status, "active"),
      ),
    )
    .limit(1);
  return r.length > 0;
}

/** Student: revoke one grant. */
export async function revokeGrant(input: { grantId: string }): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z.object({ grantId: uuid }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .update(advisorSharingGrants)
          .set({ revokedAt: new Date(), revokedBy: u.id })
          .where(
            and(
              eq(advisorSharingGrants.id, p.data.grantId),
              eq(advisorSharingGrants.studentId, u.id),
              isNull(advisorSharingGrants.revokedAt),
            ),
          )
          .returning({ id: advisorSharingGrants.id })
      ).length,
  );
  if (!n) return fail("That grant is not active.", "not_found");
  revalidateAdvising();
  return ok();
}

/** Student: stop sharing everything with one advisor (the connection stays). */
export async function revokeAllForAdvisor(input: { advisorId: string }): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z.object({ advisorId: z.string().min(1).max(200) }).safeParse(input);
  if (!p.success) return invalid(p.error);
  await withUserScope(u.id, (tx) =>
    tx
      .update(advisorSharingGrants)
      .set({ revokedAt: new Date(), revokedBy: u.id })
      .where(
        and(
          eq(advisorSharingGrants.studentId, u.id),
          eq(advisorSharingGrants.advisorId, p.data.advisorId),
          isNull(advisorSharingGrants.revokedAt),
        ),
      ),
  );
  revalidateAdvising();
  return ok();
}

// ── Appointments ────────────────────────────────────────────────────────────

const apptRequestSchema = z.object({
  advisorId: z.string().min(1).max(200),
  topic: reqText(1, 200),
  mode: z.enum(APPOINTMENT_MODE_KEYS),
  preferredTimes: optText(500),
  /**
   * The day the student asks for (drizzle/0041), date-only. Shown on their calendar as an
   * unconfirmed appointment until the advisor confirms a time.
   */
  preferredDate: z
    .string()
    .optional()
    .nullable()
    .transform((s) => s?.trim() || null)
    .refine((s) => s === null || isIsoDate(s), "Choose a valid date"),
  /** The zone the student's preferred times are in (drizzle/0025). */
  timeZone: z.enum(TIME_ZONE_IDS).optional().nullable(),
  note: optText(2000),
});

/** Student: request an appointment with an advisor they are actively connected with. */
export async function requestAppointment(
  input: z.input<typeof apptRequestSchema>,
): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = apptRequestSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  // Date-only comparison in the student's zone; never through UTC.
  if (p.data.preferredDate && p.data.preferredDate < todayIn(p.data.timeZone ?? DEFAULT_TIME_ZONE))
    return fail("Choose today or a later day.", "invalid");
  const res = await withUserScope(u.id, async (tx) => {
    if (!(await isActiveWith(tx, u.id, p.data.advisorId)))
      return fail(
        "You can request appointments only with an advisor you are connected with.",
        "invalid",
      );
    await tx.insert(advisingAppointments).values({
      studentId: u.id,
      advisorId: p.data.advisorId,
      topic: p.data.topic,
      mode: p.data.mode,
      preferredTimes: p.data.preferredTimes,
      preferredDate: p.data.preferredDate,
      timeZone: p.data.timeZone ?? null,
      studentNote: p.data.note,
      status: "requested",
    });
    return ok();
  });
  if (res.ok) revalidateAdvising();
  return res;
}

/** Either party cancels an open appointment. */
export async function cancelAppointment(input: { appointmentId: string }): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z.object({ appointmentId: uuid }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const res = await withUserScope(u.id, async (tx) => {
    const a = await loadAppointment(tx, p.data.appointmentId);
    if (!a) return fail("Appointment not found.", "not_found");
    const actor: Party = a.studentId === u.id ? "student" : "advisor";
    const v = appointmentTransition(a, actor, "cancel");
    if (!v.ok) return fail(v.reason, "invalid");
    await tx
      .update(advisingAppointments)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(and(eq(advisingAppointments.id, a.id), eq(advisingAppointments.status, a.status)));
    return ok();
  });
  if (res.ok) revalidateAdvising();
  return res;
}

async function loadAppointment(tx: UserTx, id: string) {
  return (
    (
      await tx.select().from(advisingAppointments).where(eq(advisingAppointments.id, id)).limit(1)
    )[0] ?? null
  );
}

const confirmSchema = z
  .object({
    appointmentId: uuid,
    start: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a start date and time"),
    end: z
      .string()
      .optional()
      .nullable()
      .transform((s) => (s?.trim() ? s.trim() : null))
      .refine((s) => s === null || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s), "Invalid end time"),
    timeZone: z.enum(TIME_ZONE_IDS),
    mode: z.enum(APPOINTMENT_MODE_KEYS),
    location: optText(300),
    response: optText(2000),
  })
  .transform((d, ctx) => {
    const start = zonedLocalToUtc(d.start, d.timeZone);
    const end = d.end ? zonedLocalToUtc(d.end, d.timeZone) : null;
    if (!start) {
      ctx.addIssue({
        code: "custom",
        path: ["start"],
        message: "That start time does not exist in this time zone",
      });
      return z.NEVER;
    }
    if (d.end && (!end || end.getTime() <= start.getTime())) {
      ctx.addIssue({ code: "custom", path: ["end"], message: "The end must be after the start" });
      return z.NEVER;
    }
    return { ...d, startAt: start, endAt: end };
  });

/** Advisor: confirm (or reschedule) an appointment with a time and place. */
export async function confirmAppointment(
  input: z.input<typeof confirmSchema>,
): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = confirmSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const d = p.data;
  const res = await withUserScope(u.id, async (tx) => {
    const a = await loadAppointment(tx, d.appointmentId);
    if (a?.advisorId !== u.id) return fail("Appointment not found.", "not_found");
    const v = appointmentTransition(a, "advisor", "confirm");
    if (!v.ok) return fail(v.reason, "invalid");
    if (!(await isActiveWith(tx, a.studentId, u.id)))
      return fail("This student is no longer connected with you.", "invalid");
    await tx
      .update(advisingAppointments)
      .set({
        status: "confirmed",
        scheduledStart: d.startAt,
        scheduledEnd: d.endAt,
        // Both sides now see the appointment in the zone the advisor scheduled it in.
        timeZone: d.timeZone,
        mode: d.mode,
        location: d.location,
        advisorResponse: d.response,
        updatedAt: new Date(),
      })
      .where(eq(advisingAppointments.id, a.id));
    return ok();
  });
  if (res.ok) revalidateAdvising();
  return res;
}

/** Advisor: decline a requested appointment with a response for the student. */
export async function declineAppointment(input: {
  appointmentId: string;
  response?: string | null;
}): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = z.object({ appointmentId: uuid, response: optText(2000) }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const res = await withUserScope(u.id, async (tx) => {
    const a = await loadAppointment(tx, p.data.appointmentId);
    if (a?.advisorId !== u.id) return fail("Appointment not found.", "not_found");
    const v = appointmentTransition(a, "advisor", "decline");
    if (!v.ok) return fail(v.reason, "invalid");
    await tx
      .update(advisingAppointments)
      .set({ status: "declined", advisorResponse: p.data.response, updatedAt: new Date() })
      .where(and(eq(advisingAppointments.id, a.id), eq(advisingAppointments.status, "requested")));
    return ok();
  });
  if (res.ok) revalidateAdvising();
  return res;
}

/** Advisor: mark a confirmed appointment that has started as completed. */
export async function completeAppointment(input: { appointmentId: string }): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = z.object({ appointmentId: uuid }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const res = await withUserScope(u.id, async (tx) => {
    const a = await loadAppointment(tx, p.data.appointmentId);
    if (a?.advisorId !== u.id) return fail("Appointment not found.", "not_found");
    const v = appointmentTransition(a, "advisor", "complete");
    if (!v.ok) return fail(v.reason, "invalid");
    await tx
      .update(advisingAppointments)
      .set({ status: "completed", updatedAt: new Date() })
      .where(and(eq(advisingAppointments.id, a.id), eq(advisingAppointments.status, "confirmed")));
    return ok();
  });
  if (res.ok) revalidateAdvising();
  return res;
}

// ── Notes (advisor) ─────────────────────────────────────────────────────────

const noteSchema = z.object({
  studentId: z.string().min(1).max(200),
  body: reqText(1, 5000),
  visibility: z.enum(["advisor_only", "shared_with_student"]),
});

export async function addNote(input: z.input<typeof noteSchema>): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = noteSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const res = await withUserScope(u.id, async (tx) => {
    if (!(await isActiveWith(tx, p.data.studentId, u.id)))
      return fail("You can write notes only for students connected with you.", "invalid");
    await tx.insert(advisingNotes).values({ advisorId: u.id, ...p.data });
    return ok();
  });
  if (res.ok) revalidateAdvising();
  return res;
}

export async function setNoteVisibility(input: {
  id: string;
  visibility: "advisor_only" | "shared_with_student";
}): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = z
    .object({ id: uuid, visibility: z.enum(["advisor_only", "shared_with_student"]) })
    .safeParse(input);
  if (!p.success) return invalid(p.error);
  try {
    const n = await withUserScope(
      u.id,
      async (tx) =>
        (
          await tx
            .update(advisingNotes)
            .set({ visibility: p.data.visibility, updatedAt: new Date() })
            .where(and(eq(advisingNotes.id, p.data.id), eq(advisingNotes.advisorId, u.id)))
            .returning({ id: advisingNotes.id })
        ).length,
    );
    if (!n) return fail("Note not found.", "not_found");
  } catch (err) {
    // The policy refuses changes once the relationship has ended.
    if (pgCode(err) === "42501")
      return fail("This student is no longer connected with you.", "invalid");
    throw err;
  }
  revalidateAdvising();
  return ok();
}

export async function deleteNote(input: { id: string }): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = z.object({ id: uuid }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .delete(advisingNotes)
          .where(and(eq(advisingNotes.id, p.data.id), eq(advisingNotes.advisorId, u.id)))
          .returning({ id: advisingNotes.id })
      ).length,
  );
  if (!n) return fail("Note not found.", "not_found");
  revalidateAdvising();
  return ok();
}

// ── Essay comments (advisor) ────────────────────────────────────────────────

const essayCommentSchema = z.object({
  studentId: z.string().min(1).max(200),
  essayVersionId: uuid,
  body: reqText(1, 5000),
});

/**
 * Advisor: comment on one saved version of an essay the student shares with them. The version is
 * read under the advisor's own RLS scope, so an essay that is not shared (or a revoked one) is
 * simply not found; the insert policy checks the same grant again.
 */
export async function addEssayComment(
  input: z.input<typeof essayCommentSchema>,
): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = essayCommentSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const notShared = () => fail("This essay is not shared with you.", "not_found");
  try {
    const res = await withUserScope(u.id, async (tx) => {
      const [v] = await tx
        .select({ id: essayVersions.id, essayId: essayVersions.essayId })
        .from(essayVersions)
        .where(
          and(
            eq(essayVersions.id, p.data.essayVersionId),
            eq(essayVersions.userId, p.data.studentId),
          ),
        )
        .limit(1);
      if (!v) return notShared();
      await tx.insert(essayVersionComments).values({
        userId: p.data.studentId,
        essayId: v.essayId,
        essayVersionId: v.id,
        authorId: u.id,
        body: p.data.body,
      });
      return ok();
    });
    if (res.ok) {
      revalidateAdvising();
      revalidatePath("/essays", "layout");
    }
    return res;
  } catch (err) {
    if (pgCode(err) === "42501") return notShared();
    throw err;
  }
}

// ── Events (advisor) and registrations (student) ────────────────────────────

const localDt = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time");
const eventSchema = z
  .object({
    id: uuid.optional().nullable(),
    title: reqText(1, 200),
    description: optText(4000),
    kind: z.enum(EVENT_KIND_KEYS),
    startsAt: localDt,
    endsAt: z
      .string()
      .optional()
      .nullable()
      .transform((s) => (s?.trim() ? s.trim() : null)),
    timeZone: z.enum(TIME_ZONE_IDS),
    location: optText(300),
    virtualUrl: optText(500).refine((s) => s === null || /^https:\/\/[^\s]+$/i.test(s), {
      message: "Use a full https:// link",
    }),
    capacity: z
      .union([z.literal(""), z.null(), z.coerce.number().int().min(1).max(5000)])
      .optional()
      .transform((v) => (v === "" || v === null || v === undefined ? null : v)),
    audience: z.enum(AUDIENCE_KEYS),
  })
  .transform((d, ctx) => {
    const start = zonedLocalToUtc(d.startsAt, d.timeZone);
    if (!start) {
      ctx.addIssue({
        code: "custom",
        path: ["startsAt"],
        message: "That start time does not exist in this time zone",
      });
      return z.NEVER;
    }
    const end = d.endsAt ? zonedLocalToUtc(d.endsAt, d.timeZone) : null;
    if (d.endsAt && (!end || end.getTime() <= start.getTime())) {
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "The end must be after the start",
      });
      return z.NEVER;
    }
    return { ...d, start, end };
  });

/** Advisor: create a draft event, or edit one of their own events that is not cancelled. */
export async function saveEvent(
  input: z.input<typeof eventSchema>,
): Promise<ActionResult<{ id: string }>> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = eventSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const d = p.data;
  const values = {
    title: d.title,
    description: d.description,
    kind: d.kind,
    startsAt: d.start,
    endsAt: d.end,
    timeZone: d.timeZone,
    location: d.location,
    virtualUrl: d.virtualUrl,
    capacity: d.capacity,
    audience: d.audience,
  };
  const res = await withUserScope(u.id, async (tx): Promise<ActionResult<{ id: string }>> => {
    if (d.id) {
      const ev = (
        await tx
          .select({ status: advisingEvents.status })
          .from(advisingEvents)
          .where(and(eq(advisingEvents.id, d.id), eq(advisingEvents.createdBy, u.id)))
          .limit(1)
      )[0];
      if (!ev) return fail("Event not found.", "not_found");
      if (!canEditEvent(ev.status)) return fail("A cancelled event cannot be edited.", "invalid");
      await tx
        .update(advisingEvents)
        .set({ ...values, updatedAt: new Date() })
        .where(and(eq(advisingEvents.id, d.id), eq(advisingEvents.createdBy, u.id)));
      return ok({ id: d.id });
    }
    const [row] = await tx
      .insert(advisingEvents)
      .values({ ...values, createdBy: u.id, status: "draft" })
      .returning({ id: advisingEvents.id });
    return ok({ id: row!.id });
  });
  if (res.ok) revalidateAdvising();
  return res;
}

export async function setEventStatus(input: {
  id: string;
  status: "published" | "cancelled";
}): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = z.object({ id: uuid, status: z.enum(["published", "cancelled"]) }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const res = await withUserScope(u.id, async (tx) => {
    const ev = (
      await tx
        .select({ status: advisingEvents.status })
        .from(advisingEvents)
        .where(and(eq(advisingEvents.id, p.data.id), eq(advisingEvents.createdBy, u.id)))
        .limit(1)
    )[0];
    if (!ev) return fail("Event not found.", "not_found");
    const v = eventTransition(ev.status, p.data.status);
    if (!v.ok) return fail(v.reason, "invalid");
    await tx
      .update(advisingEvents)
      .set({ status: p.data.status, updatedAt: new Date() })
      .where(and(eq(advisingEvents.id, p.data.id), eq(advisingEvents.status, ev.status)));
    return ok();
  });
  if (res.ok) revalidateAdvising();
  return res;
}

export async function deleteEvent(input: { id: string }): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = z.object({ id: uuid }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const res = await withUserScope(u.id, async (tx) => {
    const ev = (
      await tx
        .select({ status: advisingEvents.status })
        .from(advisingEvents)
        .where(and(eq(advisingEvents.id, p.data.id), eq(advisingEvents.createdBy, u.id)))
        .limit(1)
    )[0];
    if (!ev) return fail("Event not found.", "not_found");
    if (!canDeleteEvent(ev.status))
      return fail("Only a draft can be deleted. Cancel a published event instead.", "invalid");
    await tx
      .delete(advisingEvents)
      .where(and(eq(advisingEvents.id, p.data.id), eq(advisingEvents.status, "draft")));
    return ok();
  });
  if (res.ok) revalidateAdvising();
  return res;
}

/**
 * Host: mark a connected student's registration as attended, or undo it. The database allows
 * only registered <-> attended, only after a published event has started, and only for
 * students with an active connection to the host (drizzle/0023_event_attendance.sql).
 */
export async function setAttendance(input: {
  registrationId: string;
  attended: boolean;
}): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = z.object({ registrationId: uuid, attended: z.boolean() }).safeParse(input);
  if (!p.success) return invalid(p.error);
  try {
    const res = await withUserScope(u.id, async (tx) => {
      const row = (
        await tx
          .select({
            status: advisingEventRegistrations.status,
            eventStatus: advisingEvents.status,
            startsAt: advisingEvents.startsAt,
          })
          .from(advisingEventRegistrations)
          .innerJoin(advisingEvents, eq(advisingEvents.id, advisingEventRegistrations.eventId))
          .where(
            and(
              eq(advisingEventRegistrations.id, p.data.registrationId),
              eq(advisingEvents.createdBy, u.id),
            ),
          )
          .limit(1)
      )[0];
      if (!row) return fail("Registration not found.", "not_found");
      const v = attendanceCheck({ status: row.eventStatus, startsAt: row.startsAt });
      if (!v.ok) return fail(v.reason, "invalid");
      const from = p.data.attended ? "registered" : "attended";
      const to = p.data.attended ? "attended" : "registered";
      if (row.status === to) return ok();
      if (row.status !== from)
        return fail("Only an active registration can be marked attended.", "invalid");
      const n = (
        await tx
          .update(advisingEventRegistrations)
          .set({ status: to, updatedAt: new Date() })
          .where(
            and(
              eq(advisingEventRegistrations.id, p.data.registrationId),
              eq(advisingEventRegistrations.status, from),
            ),
          )
          .returning({ id: advisingEventRegistrations.id })
      ).length;
      // No row updated means the connection-only policy hid it.
      if (!n)
        return fail("Attendance can be recorded only for students connected to you.", "invalid");
      return ok();
    });
    if (res.ok) revalidateAdvising();
    return res;
  } catch (err) {
    if (pgCode(err) === "23514")
      return fail("Attendance cannot be recorded for this event now.", "invalid");
    throw err;
  }
}

/** Student (any signed-in user): register for a published, upcoming event they can see. */
export async function registerForEvent(input: { eventId: string }): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z.object({ eventId: uuid }).safeParse(input);
  if (!p.success) return invalid(p.error);
  try {
    const res = await withUserScope(u.id, async (tx) => {
      const ev = (
        await tx.select().from(advisingEvents).where(eq(advisingEvents.id, p.data.eventId)).limit(1)
      )[0];
      if (!ev || ev.status === "draft") return fail("Event not found.", "not_found");
      if (ev.createdBy === u.id) return fail("You are hosting this event.", "invalid");
      const r = await tx.execute(
        sql`select app_event_registration_count(${p.data.eventId}::uuid) as n`,
      );
      const taken = Number((r.rows[0] as { n: number } | undefined)?.n ?? 0);
      const v = registrationCheck(ev, taken);
      if (!v.ok) return fail(v.reason, "invalid");
      const existing = (
        await tx
          .select()
          .from(advisingEventRegistrations)
          .where(
            and(
              eq(advisingEventRegistrations.eventId, ev.id),
              eq(advisingEventRegistrations.userId, u.id),
            ),
          )
          .limit(1)
      )[0];
      if (existing?.status === "registered") return fail("You are already registered.", "invalid");
      if (existing)
        await tx
          .update(advisingEventRegistrations)
          .set({ status: "registered", updatedAt: new Date() })
          .where(eq(advisingEventRegistrations.id, existing.id));
      else
        await tx
          .insert(advisingEventRegistrations)
          .values({ eventId: ev.id, userId: u.id, status: "registered" });
      return ok();
    });
    if (res.ok) revalidateAdvising();
    return res;
  } catch (err) {
    if (pgCode(err) === "23514" && /full/.test(pgMessage(err)))
      return fail("This event is full.", "invalid");
    if (pgCode(err) === "23514" || pgCode(err) === "42501")
      return fail("This event is not open for registration.", "invalid");
    throw err;
  }
}

export async function cancelRegistration(input: { eventId: string }): Promise<ActionResult> {
  const u = await getSessionUser();
  if (!u) return signedOut();
  const p = z.object({ eventId: uuid }).safeParse(input);
  if (!p.success) return invalid(p.error);
  try {
    const n = await withUserScope(
      u.id,
      async (tx) =>
        (
          await tx
            .update(advisingEventRegistrations)
            .set({ status: "cancelled", updatedAt: new Date() })
            .where(
              and(
                eq(advisingEventRegistrations.eventId, p.data.eventId),
                eq(advisingEventRegistrations.userId, u.id),
                eq(advisingEventRegistrations.status, "registered"),
              ),
            )
            .returning({ id: advisingEventRegistrations.id })
        ).length,
    );
    if (!n) return fail("You are not registered for this event.", "not_found");
  } catch (err) {
    // The registration policy only accepts writes while the event is published.
    if (pgCode(err) === "42501")
      return fail("This event is closed and can no longer be changed.", "invalid");
    throw err;
  }
  revalidateAdvising();
  return ok();
}

// ── Resources (advisor) ─────────────────────────────────────────────────────

const resourceSchema = z.object({
  id: uuid.optional().nullable(),
  title: reqText(1, 200),
  description: optText(4000),
  url: optText(1000).refine((s) => s === null || /^https?:\/\/[^\s]+$/i.test(s), {
    message: "Use a full http:// or https:// link",
  }),
  kind: z.enum(RESOURCE_KIND_KEYS),
  audience: z.enum(AUDIENCE_KEYS),
  published: z.boolean().default(false),
});

export async function saveResource(
  input: z.input<typeof resourceSchema>,
): Promise<ActionResult<{ id: string }>> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = resourceSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { id, ...values } = p.data;
  const res = await withUserScope(u.id, async (tx): Promise<ActionResult<{ id: string }>> => {
    if (id) {
      const n = (
        await tx
          .update(advisingResources)
          .set({ ...values, updatedAt: new Date() })
          .where(and(eq(advisingResources.id, id), eq(advisingResources.createdBy, u.id)))
          .returning({ id: advisingResources.id })
      ).length;
      return n ? ok({ id }) : fail("Resource not found.", "not_found");
    }
    const [row] = await tx
      .insert(advisingResources)
      .values({ ...values, createdBy: u.id })
      .returning({ id: advisingResources.id });
    return ok({ id: row!.id });
  });
  if (res.ok) revalidateAdvising();
  return res;
}

export async function deleteResource(input: { id: string }): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = z.object({ id: uuid }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const n = await withUserScope(
    u.id,
    async (tx) =>
      (
        await tx
          .delete(advisingResources)
          .where(and(eq(advisingResources.id, p.data.id), eq(advisingResources.createdBy, u.id)))
          .returning({ id: advisingResources.id })
      ).length,
  );
  if (!n) return fail("Resource not found.", "not_found");
  revalidateAdvising();
  return ok();
}

// ── Advisor profile (the columns 0016/0018 let an advisor change) ───────────

const profileSchema = z.object({
  displayName: reqText(1, 120),
  title: optText(120),
  bio: optText(2000),
  contactEmail: optText(254).refine((s) => s === null || z.string().email().safeParse(s).success, {
    message: "Enter a valid email address",
  }),
  acceptingStudents: z.boolean(),
  listedInDirectory: z.boolean(),
});

export async function saveAdvisorProfile(
  input: z.input<typeof profileSchema>,
): Promise<ActionResult> {
  const u = await requireAdvisor();
  if (!u) return notAdvisor();
  const p = profileSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  await withUserScope(u.id, (tx) =>
    tx
      .update(advisorProfiles)
      .set({ ...p.data, updatedAt: new Date() })
      .where(eq(advisorProfiles.userId, u.id)),
  );
  revalidateAdvising();
  return ok();
}

// ── Platform administrator: advisor roles ───────────────────────────────────

async function requireAdmin() {
  try {
    return await assertAdmin();
  } catch {
    return null;
  }
}
const adminOnly = () => fail("Administrator access required.", "unauthenticated");

async function audit(
  adminId: string,
  action: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await getDb()
    .insert(adminAuditLog)
    .values({ adminId, action, entityTable: "advisor_profiles", entityId, details });
}

async function uniqueInviteCode(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = generateInviteCode(10);
    const clash = await getDb()
      .select({ id: advisorProfiles.userId })
      .from(advisorProfiles)
      .where(eq(advisorProfiles.inviteCode, code))
      .limit(1);
    if (!clash.length) return code;
  }
  throw new Error("Could not generate a unique invite code");
}

const grantSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(ADVISOR_ROLES),
  displayName: reqText(1, 120),
  title: optText(120),
  institution: optText(200),
});

/**
 * Admin: give an existing account an advisor role (or reactivate and update an existing advisor
 * profile). Written with the owner connection, because prelaw_app_user has no INSERT on
 * advisor_profiles at all, and audited.
 */
export async function grantAdvisorRole(input: z.input<typeof grantSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return adminOnly();
  const p = grantSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const d = p.data;
  const user = (
    await getDb()
      .select({ id: authUser.id })
      .from(authUser)
      .where(eq(authUser.email, d.email))
      .limit(1)
  )[0];
  if (!user) return fail("No account uses that email. The person must sign up first.", "not_found");
  const existing = (
    await getDb().select().from(advisorProfiles).where(eq(advisorProfiles.userId, user.id)).limit(1)
  )[0];
  if (existing) {
    await getDb()
      .update(advisorProfiles)
      .set({
        role: d.role,
        displayName: d.displayName,
        title: d.title,
        institution: d.institution,
        status: "active",
        grantedBy: admin.id,
        updatedAt: new Date(),
      })
      .where(eq(advisorProfiles.userId, user.id));
    await audit(admin.id, "advisor_role_updated", user.id, {
      role: d.role,
      institution: d.institution,
      previousRole: existing.role,
      previousStatus: existing.status,
    });
  } else {
    await getDb()
      .insert(advisorProfiles)
      .values({
        userId: user.id,
        role: d.role,
        displayName: d.displayName,
        title: d.title,
        institution: d.institution,
        inviteCode: await uniqueInviteCode(),
        status: "active",
        grantedBy: admin.id,
      });
    await audit(admin.id, "advisor_role_granted", user.id, {
      role: d.role,
      institution: d.institution,
    });
  }
  revalidatePath("/admin/advisors");
  return ok();
}

/** Admin: deactivate or reactivate an advisor. Deactivation hides all shared data at once. */
export async function setAdvisorStatus(input: {
  userId: string;
  status: "active" | "inactive";
}): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return adminOnly();
  const p = z
    .object({ userId: z.string().min(1).max(200), status: z.enum(["active", "inactive"]) })
    .safeParse(input);
  if (!p.success) return invalid(p.error);
  const n = (
    await getDb()
      .update(advisorProfiles)
      .set({ status: p.data.status, updatedAt: new Date() })
      .where(eq(advisorProfiles.userId, p.data.userId))
      .returning({ id: advisorProfiles.userId })
  ).length;
  if (!n) return fail("Advisor not found.", "not_found");
  await audit(
    admin.id,
    p.data.status === "active" ? "advisor_reactivated" : "advisor_deactivated",
    p.data.userId,
    {},
  );
  revalidatePath("/admin/advisors");
  return ok();
}

/** Admin: replace an advisor's invite code (the old one stops working immediately). */
export async function regenerateInviteCode(input: { userId: string }): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return adminOnly();
  const p = z.object({ userId: z.string().min(1).max(200) }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const n = (
    await getDb()
      .update(advisorProfiles)
      .set({ inviteCode: await uniqueInviteCode(), updatedAt: new Date() })
      .where(eq(advisorProfiles.userId, p.data.userId))
      .returning({ id: advisorProfiles.userId })
  ).length;
  if (!n) return fail("Advisor not found.", "not_found");
  await audit(admin.id, "advisor_invite_code_regenerated", p.data.userId, {});
  revalidatePath("/admin/advisors");
  return ok();
}
