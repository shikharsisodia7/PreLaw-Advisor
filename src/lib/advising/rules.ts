import type { AppointmentStatus, RelationshipStatus } from "@/db/schema/advising";

/**
 * Transition rules for the Advisor Center, as pure functions. Server actions call these before
 * writing; the database policies are a second, independent check on who may write at all.
 */

export type Party = "student" | "advisor";
export type Verdict = { ok: true } | { ok: false; reason: string };
const yes: Verdict = { ok: true };
const no = (reason: string): Verdict => ({ ok: false, reason });

// ── Relationships ───────────────────────────────────────────────────────────

export type RelationshipAction = "accept" | "decline" | "withdraw" | "end";

/**
 * - Only the party who did NOT send a pending request may accept or decline it.
 * - The requesting party may withdraw a pending request (it becomes "ended").
 * - Either party may end an active relationship.
 * - Declined and ended relationships are final: a new request creates a new relationship.
 */
export function relationshipTransition(
  rel: { status: RelationshipStatus; requestedBy: Party },
  actor: Party,
  action: RelationshipAction,
): Verdict & { next?: RelationshipStatus } {
  if (rel.status === "declined" || rel.status === "ended")
    return no("This connection has closed. Send a new request to connect again.");
  switch (action) {
    case "accept":
    case "decline":
      if (rel.status !== "pending") return no("Only a pending request can be answered.");
      if (rel.requestedBy === actor) return no("The other person has to answer this request.");
      return { ok: true, next: action === "accept" ? "active" : "declined" };
    case "withdraw":
      if (rel.status !== "pending") return no("Only a pending request can be withdrawn.");
      if (rel.requestedBy !== actor)
        return no("Only the person who sent a request can withdraw it.");
      return { ok: true, next: "ended" };
    case "end":
      if (rel.status !== "active") return no("Only an active connection can be ended.");
      return { ok: true, next: "ended" };
  }
}

/** The actions a party may take on a relationship now (for rendering buttons). */
export function relationshipActions(
  rel: { status: RelationshipStatus; requestedBy: Party },
  actor: Party,
): RelationshipAction[] {
  return (["accept", "decline", "withdraw", "end"] as const).filter(
    (a) => relationshipTransition(rel, actor, a).ok,
  );
}

// ── Appointments ────────────────────────────────────────────────────────────

export type AppointmentAction = "confirm" | "decline" | "cancel" | "complete";

/**
 * requested → confirmed (advisor; needs a start time) | declined (advisor) | cancelled (either)
 * confirmed → confirmed (advisor reschedules) | completed (advisor, once it has started) |
 *             cancelled (either)
 * declined, cancelled and completed are final.
 */
export function appointmentTransition(
  appt: { status: AppointmentStatus; scheduledStart?: Date | null },
  actor: Party,
  action: AppointmentAction,
  now: Date = new Date(),
): Verdict & { next?: AppointmentStatus } {
  const s = appt.status;
  if (s === "declined" || s === "cancelled" || s === "completed")
    return no("This appointment is closed.");
  switch (action) {
    case "confirm":
      if (actor !== "advisor") return no("Only the advisor confirms an appointment.");
      return { ok: true, next: "confirmed" };
    case "decline":
      if (actor !== "advisor") return no("Only the advisor declines a request.");
      if (s !== "requested") return no("Only a requested appointment can be declined.");
      return { ok: true, next: "declined" };
    case "cancel":
      return { ok: true, next: "cancelled" };
    case "complete":
      if (actor !== "advisor") return no("Only the advisor marks an appointment completed.");
      if (s !== "confirmed") return no("Only a confirmed appointment can be completed.");
      if (!appt.scheduledStart || appt.scheduledStart.getTime() > now.getTime())
        return no("An appointment can be marked completed once it has started.");
      return { ok: true, next: "completed" };
  }
}

export function appointmentActions(
  appt: { status: AppointmentStatus; scheduledStart?: Date | null },
  actor: Party,
  now: Date = new Date(),
): AppointmentAction[] {
  return (["confirm", "decline", "cancel", "complete"] as const).filter(
    (a) => appointmentTransition(appt, actor, a, now).ok,
  );
}

// ── Events ──────────────────────────────────────────────────────────────────

export type EventStatus = "draft" | "published" | "cancelled";

/** draft → published | cancelled; published → cancelled. Cancelled is final. */
export function eventTransition(from: EventStatus, to: EventStatus): Verdict {
  if (from === to) return no("The event already has that status.");
  if (from === "cancelled") return no("A cancelled event cannot be changed.");
  if (from === "published" && to === "draft")
    return no("A published event cannot go back to draft. Cancel it instead.");
  return yes;
}

/** Only drafts may be deleted; a published event keeps its registrations, so it is cancelled. */
export function canDeleteEvent(status: EventStatus): boolean {
  return status === "draft";
}

/** Editing details is allowed until the event is cancelled. */
export function canEditEvent(status: EventStatus): boolean {
  return status !== "cancelled";
}

/** A student may register for a published event that has not started and has room. */
export function registrationCheck(
  ev: { status: EventStatus; startsAt: Date; capacity: number | null },
  taken: number,
  now: Date = new Date(),
): Verdict {
  if (ev.status !== "published") return no("This event is not open for registration.");
  if (ev.startsAt.getTime() <= now.getTime()) return no("This event has already started.");
  if (ev.capacity !== null && taken >= ev.capacity) return no("This event is full.");
  return yes;
}

/**
 * Whether a host may mark or unmark attendance now. Mirrors the guard trigger in
 * drizzle/0023_event_attendance.sql, which also requires an active connection to the student.
 */
export function attendanceCheck(
  ev: { status: EventStatus; startsAt: Date },
  now: Date = new Date(),
): Verdict {
  if (ev.status !== "published") return no("Attendance is recorded only for published events.");
  if (ev.startsAt.getTime() > now.getTime())
    return no("Attendance can be recorded once the event has started.");
  return yes;
}
