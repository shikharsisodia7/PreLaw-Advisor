import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { cache } from "react";
import { notFound } from "next/navigation";
import {
  admissionsCycles,
  admissionsDecisions,
  advisingAppointments,
  advisingEventRegistrations,
  advisingEvents,
  advisingNotes,
  advisingRelationships,
  advisingResources,
  advisorProfiles,
  advisorSharingEvents,
  advisorSharingGrants,
  applicantPracticeInterests,
  applicantProfileMajors,
  applicantProfiles,
  applicantTestScores,
  applicationChecklistItems,
  applications,
  authUser,
  cipFields,
  essayVersionComments,
  essayVersions,
  lawSchools,
  lsatTargets,
  practiceAreas,
  savedSchools,
  userDeadlines,
  userDocuments,
  userEssays,
  type ShareScope,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { type UserTx, withUserScope } from "@/lib/db/user-scope";
import { requireUser, type SessionUser } from "@/lib/session";
import {
  buildReport,
  cohortMetrics,
  type RawMetric,
  type ReportSection,
} from "@/lib/advising/report";
import type { AUDIENCE_KEYS, EVENT_KIND_KEYS, RESOURCE_KIND_KEYS } from "@/lib/advising/labels";
import {
  type AdvisorInvitationStatus,
  isAdvisorInvitationStatus,
} from "@/lib/advising/invitations";
import { isInvitationToken } from "@/lib/advising/invitation-token";
import type { TimeZoneId } from "@/lib/advising/time";
import { bool, str } from "@/server/forms";

/*
 * Loaders for the human Advisor Center. Every read of advising or student data runs inside
 * withUserScope(viewer), so Postgres RLS decides what is visible: an advisor sees a student's
 * rows only while the relationship is active and the student has an unrevoked grant for that
 * scope (drizzle/0016_advising.sql). Queries also filter by the student's id explicitly, because
 * an advisor is a user too and RLS would otherwise return the advisor's own workspace rows.
 */

export type AdvisorProfile = typeof advisorProfiles.$inferSelect;

/** Columns any signed-in user may see about an advisor. Never the invite code. */
const advisorPublic = {
  userId: advisorProfiles.userId,
  role: advisorProfiles.role,
  displayName: advisorProfiles.displayName,
  title: advisorProfiles.title,
  institution: advisorProfiles.institution,
  bio: advisorProfiles.bio,
  contactEmail: advisorProfiles.contactEmail,
  acceptingStudents: advisorProfiles.acceptingStudents,
};

// ── Advisor identity ────────────────────────────────────────────────────────

/** The viewer's own advisor profile (any status), read under their own RLS scope. */
export async function getOwnAdvisorProfile(userId: string): Promise<AdvisorProfile | null> {
  return withUserScope(userId, (tx) => ownProfile(tx, userId));
}

async function ownProfile(tx: UserTx, userId: string): Promise<AdvisorProfile | null> {
  return (
    (
      await tx.select().from(advisorProfiles).where(eq(advisorProfiles.userId, userId)).limit(1)
    )[0] ?? null
  );
}

export async function getActiveAdvisor(userId: string): Promise<AdvisorProfile | null> {
  const p = await getOwnAdvisorProfile(userId);
  return p?.status === "active" ? p : null;
}

/**
 * Authorization for every /advisor-portal page: a signed-in user with an ACTIVE advisor
 * profile. Anyone else gets a 404, which does not reveal the page.
 */
export async function requireAdvisorPage(
  path: string,
): Promise<{ user: SessionUser; profile: AdvisorProfile }> {
  const user = await requireUser(path);
  const profile = await getActiveAdvisor(user.id);
  if (!profile) notFound();
  return { user, profile };
}

/**
 * Display names for students. Allowed only for ids that came from advising_relationships read
 * under the advisor's RLS scope (the caller passes those ids), so an advisor never learns about
 * anyone who has not connected with them.
 */
async function studentNames(ids: string[]) {
  if (!ids.length) return new Map<string, { name: string; email: string }>();
  const rows = await getDb()
    .select({ id: authUser.id, name: authUser.name, email: authUser.email })
    .from(authUser)
    .where(inArray(authUser.id, [...new Set(ids)]));
  return new Map(rows.map((r) => [r.id, { name: r.name, email: r.email }]));
}

// ── Student side ────────────────────────────────────────────────────────────

export async function getStudentAdvisingOverview(userId: string) {
  return withUserScope(userId, async (tx) => {
    const relationships = await tx
      .select({ rel: advisingRelationships, advisor: advisorPublic })
      .from(advisingRelationships)
      .leftJoin(advisorProfiles, eq(advisorProfiles.userId, advisingRelationships.advisorId))
      .where(eq(advisingRelationships.studentId, userId))
      .orderBy(desc(advisingRelationships.createdAt))
      .limit(100);
    const grants = await tx
      .select({
        advisorId: advisorSharingGrants.advisorId,
        scope: advisorSharingGrants.scope,
        grantedAt: advisorSharingGrants.grantedAt,
      })
      .from(advisorSharingGrants)
      .where(
        and(eq(advisorSharingGrants.studentId, userId), isNull(advisorSharingGrants.revokedAt)),
      );
    return { relationships, grants };
  });
}

export type InvitationByToken = {
  id: string;
  message: string | null;
  createdAt: Date;
  expiresAt: Date;
  advisor: {
    userId: string;
    displayName: string;
    role: string;
    title: string | null;
    institution: string | null;
  };
};

/**
 * The invitation behind a one-time link, for the signed-in viewer, or null. The database
 * (app_invitation_by_token, drizzle/0027) hashes the token and returns a row only when it
 * matches a pending, unexpired invitation addressed to the viewer's account email from an
 * active advisor; the caller cannot tell which condition failed. Memoized per request so
 * generateMetadata and the page share one lookup.
 */
export const getInvitationByToken = cache(
  async (userId: string, token: string): Promise<InvitationByToken | null> => {
    if (!isInvitationToken(token)) return null;
    const row = await withUserScope(userId, async (tx) => {
      const r = await tx
        .execute(sql`select * from app_invitation_by_token(${token}::text)`)
        .catch(() => {
          // A query error carries its parameters (the token); never let it reach a log.
          throw new Error("Invitation lookup failed");
        });
      return r.rows[0] as
        | {
            id: string;
            message: string | null;
            created_at: string | Date;
            expires_at: string | Date;
            advisor_id: string;
            advisor_name: string;
            advisor_role: string;
            advisor_title: string | null;
            advisor_institution: string | null;
          }
        | undefined;
    });
    if (!row) return null;
    return {
      id: row.id,
      message: row.message,
      createdAt: new Date(row.created_at),
      expiresAt: new Date(row.expires_at),
      advisor: {
        userId: row.advisor_id,
        displayName: row.advisor_name,
        role: row.advisor_role,
        title: row.advisor_title,
        institution: row.advisor_institution,
      },
    };
  },
);

/** Advisors who chose to be listed. Excludes the viewer and never returns invite codes. */
export async function getAdvisorDirectory(userId: string) {
  return withUserScope(userId, (tx) =>
    tx
      .select(advisorPublic)
      .from(advisorProfiles)
      .where(
        and(
          eq(advisorProfiles.status, "active"),
          eq(advisorProfiles.listedInDirectory, true),
          ne(advisorProfiles.userId, userId),
        ),
      )
      .orderBy(asc(advisorProfiles.displayName))
      .limit(200),
  );
}

/** Everything the sharing page for one advisor needs. Null when not actively connected. */
export async function getSharingForAdvisor(userId: string, advisorId: string) {
  return withUserScope(userId, async (tx) => {
    const rel = (
      await tx
        .select({ rel: advisingRelationships, advisor: advisorPublic })
        .from(advisingRelationships)
        .innerJoin(advisorProfiles, eq(advisorProfiles.userId, advisingRelationships.advisorId))
        .where(
          and(
            eq(advisingRelationships.studentId, userId),
            eq(advisingRelationships.advisorId, advisorId),
            eq(advisingRelationships.status, "active"),
          ),
        )
        .limit(1)
    )[0];
    if (!rel) return null;
    const grants = await tx
      .select()
      .from(advisorSharingGrants)
      .where(
        and(
          eq(advisorSharingGrants.studentId, userId),
          eq(advisorSharingGrants.advisorId, advisorId),
          isNull(advisorSharingGrants.revokedAt),
        ),
      );
    const essays = await tx
      .select({ id: userEssays.id, title: userEssays.title, status: userEssays.status })
      .from(userEssays)
      .where(eq(userEssays.userId, userId))
      .orderBy(asc(userEssays.title));
    const documents = await tx
      .select({ id: userDocuments.id, title: userDocuments.title, kind: userDocuments.kind })
      .from(userDocuments)
      .where(eq(userDocuments.userId, userId))
      .orderBy(asc(userDocuments.title));
    return { advisor: rel.advisor, relationship: rel.rel, grants, essays, documents };
  });
}

/** The full, append-only sharing history for the student, newest first. */
export async function getSharingHistory(userId: string, advisorId?: string) {
  return withUserScope(userId, async (tx) => {
    const events = await tx
      .select()
      .from(advisorSharingEvents)
      .where(
        and(
          eq(advisorSharingEvents.studentId, userId),
          advisorId ? eq(advisorSharingEvents.advisorId, advisorId) : undefined,
        ),
      )
      .orderBy(desc(advisorSharingEvents.createdAt))
      .limit(500);
    const advisorIds = [...new Set(events.map((e) => e.advisorId))];
    const essayIds = events.filter((e) => e.scope === "essay" && e.itemId).map((e) => e.itemId!);
    const docIds = events.filter((e) => e.scope === "document" && e.itemId).map((e) => e.itemId!);
    const advisors = advisorIds.length
      ? await tx
          .select({ userId: advisorProfiles.userId, displayName: advisorProfiles.displayName })
          .from(advisorProfiles)
          .where(inArray(advisorProfiles.userId, advisorIds))
      : [];
    const essays = essayIds.length
      ? await tx
          .select({ id: userEssays.id, title: userEssays.title })
          .from(userEssays)
          .where(and(eq(userEssays.userId, userId), inArray(userEssays.id, essayIds)))
      : [];
    const docs = docIds.length
      ? await tx
          .select({ id: userDocuments.id, title: userDocuments.title })
          .from(userDocuments)
          .where(and(eq(userDocuments.userId, userId), inArray(userDocuments.id, docIds)))
      : [];
    const advisorName = new Map(advisors.map((a) => [a.userId, a.displayName]));
    const itemTitle = new Map([...essays, ...docs].map((i) => [i.id, i.title]));
    return events.map((e) => ({
      ...e,
      advisorName: advisorName.get(e.advisorId) ?? "Advisor no longer active",
      itemTitle: e.itemId ? (itemTitle.get(e.itemId) ?? "Deleted item") : null,
      byStudent: e.actorId === userId,
    }));
  });
}

export async function getStudentAppointments(userId: string) {
  return withUserScope(userId, async (tx) => {
    const appointments = await tx
      .select({ a: advisingAppointments, advisorName: advisorProfiles.displayName })
      .from(advisingAppointments)
      .leftJoin(advisorProfiles, eq(advisorProfiles.userId, advisingAppointments.advisorId))
      .where(eq(advisingAppointments.studentId, userId))
      .orderBy(desc(advisingAppointments.createdAt))
      .limit(200);
    const advisors = await tx
      .select({ userId: advisorProfiles.userId, displayName: advisorProfiles.displayName })
      .from(advisingRelationships)
      .innerJoin(advisorProfiles, eq(advisorProfiles.userId, advisingRelationships.advisorId))
      .where(
        and(
          eq(advisingRelationships.studentId, userId),
          eq(advisingRelationships.status, "active"),
          eq(advisorProfiles.status, "active"),
        ),
      );
    return { appointments, advisors };
  });
}

/** Upcoming published (or cancelled) events this student can see, with their registration. */
export async function getStudentEvents(userId: string, now: Date = new Date()) {
  return withUserScope(userId, async (tx) => {
    const events = await tx
      .select({ e: advisingEvents, hostName: advisorProfiles.displayName })
      .from(advisingEvents)
      .leftJoin(advisorProfiles, eq(advisorProfiles.userId, advisingEvents.createdBy))
      .where(
        and(
          inArray(advisingEvents.status, ["published", "cancelled"]),
          gte(advisingEvents.startsAt, new Date(now.getTime() - 6 * 3_600_000)),
        ),
      )
      .orderBy(asc(advisingEvents.startsAt))
      .limit(200);
    const ids = events.map((r) => r.e.id);
    const regs = ids.length
      ? await tx
          .select()
          .from(advisingEventRegistrations)
          .where(
            and(
              eq(advisingEventRegistrations.userId, userId),
              inArray(advisingEventRegistrations.eventId, ids),
            ),
          )
      : [];
    const counts = await registrationCounts(tx, ids);
    const reg = new Map(regs.map((r) => [r.eventId, r.status]));
    return events.map((r) => ({
      ...r.e,
      hostName: r.hostName ?? "Advisor",
      registration: reg.get(r.e.id) ?? null,
      taken: counts.get(r.e.id) ?? 0,
    }));
  });
}

async function registrationCounts(tx: UserTx, ids: string[]) {
  const out = new Map<string, number>();
  for (const id of ids) {
    const res = await tx.execute(sql`select app_event_registration_count(${id}::uuid) as n`);
    out.set(id, Number((res.rows[0] as { n: number } | undefined)?.n ?? 0));
  }
  return out;
}

export async function getStudentResources(userId: string) {
  return withUserScope(userId, async (tx) => {
    const resources = await tx
      .select({ r: advisingResources, hostName: advisorProfiles.displayName })
      .from(advisingResources)
      .leftJoin(advisorProfiles, eq(advisorProfiles.userId, advisingResources.createdBy))
      .where(and(eq(advisingResources.published, true), ne(advisingResources.createdBy, userId)))
      .orderBy(desc(advisingResources.updatedAt))
      .limit(300);
    const notes = await tx
      .select({ n: advisingNotes, advisorName: advisorProfiles.displayName })
      .from(advisingNotes)
      .leftJoin(advisorProfiles, eq(advisorProfiles.userId, advisingNotes.advisorId))
      .where(
        and(
          eq(advisingNotes.studentId, userId),
          eq(advisingNotes.visibility, "shared_with_student"),
        ),
      )
      .orderBy(desc(advisingNotes.createdAt))
      .limit(300);
    return { resources, notes };
  });
}

// ── Advisor side ────────────────────────────────────────────────────────────

export async function getAdvisorDashboard(advisorId: string, now: Date = new Date()) {
  const data = await withUserScope(advisorId, async (tx) => {
    const relationships = await tx
      .select()
      .from(advisingRelationships)
      .where(
        and(
          eq(advisingRelationships.advisorId, advisorId),
          inArray(advisingRelationships.status, ["pending", "active"]),
        ),
      )
      .orderBy(desc(advisingRelationships.createdAt));
    const grants = await tx
      .select({ studentId: advisorSharingGrants.studentId, scope: advisorSharingGrants.scope })
      .from(advisorSharingGrants)
      .where(
        and(eq(advisorSharingGrants.advisorId, advisorId), isNull(advisorSharingGrants.revokedAt)),
      );
    const events = await tx
      .select()
      .from(advisorSharingEvents)
      .where(eq(advisorSharingEvents.advisorId, advisorId))
      .orderBy(desc(advisorSharingEvents.createdAt))
      .limit(15);
    const appointments = await tx
      .select()
      .from(advisingAppointments)
      .where(
        and(
          eq(advisingAppointments.advisorId, advisorId),
          or(
            eq(advisingAppointments.status, "requested"),
            and(
              eq(advisingAppointments.status, "confirmed"),
              gte(advisingAppointments.scheduledStart, new Date(now.getTime() - 3_600_000)),
            ),
          ),
        ),
      )
      .orderBy(asc(advisingAppointments.scheduledStart), asc(advisingAppointments.createdAt))
      .limit(20);
    return { relationships, grants, events, appointments };
  });
  // Names only for students who connected with this advisor (ids came from RLS-scoped rows).
  const connected = new Set(data.relationships.map((r) => r.studentId));
  const names = await studentNames([...connected]);
  return {
    ...data,
    events: data.events.filter((e) => connected.has(e.studentId)),
    names,
  };
}

/** Names for the students in `ids` that have an open relationship with this advisor. */
export async function connectedStudentNames(advisorId: string, ids: string[]) {
  if (!ids.length) return new Map<string, { name: string; email: string }>();
  const allowed = await withUserScope(advisorId, async (tx) =>
    (
      await tx
        .select({ id: advisingRelationships.studentId })
        .from(advisingRelationships)
        .where(
          and(
            eq(advisingRelationships.advisorId, advisorId),
            inArray(advisingRelationships.status, ["pending", "active"]),
            inArray(advisingRelationships.studentId, ids),
          ),
        )
    ).map((r) => r.id),
  );
  return studentNames(allowed);
}

export type AdvisorInvitation = {
  id: string;
  email: string;
  message: string | null;
  status: AdvisorInvitationStatus;
  createdAt: Date;
  expiresAt: Date;
  /** Only after the student accepted, and only while they are still connected. */
  student: { id: string; name: string; email: string } | null;
};

/**
 * The advisor's own invitations from app_advisor_invitations() (drizzle/0024). The status is
 * masked in the database: declined reads "waiting" until it expires. The student's id comes back
 * only for accepted invitations, and a name is shown only while the connection is open.
 */
export async function getAdvisorInvitations(advisorId: string): Promise<AdvisorInvitation[]> {
  const rows = await withUserScope(advisorId, async (tx) => {
    const r = await tx.execute(
      sql`select id, email, message, display_status, created_at, expires_at, student_id from app_advisor_invitations()`,
    );
    return r.rows as Array<{
      id: string;
      email: string;
      message: string | null;
      display_status: string;
      created_at: string | Date;
      expires_at: string | Date;
      student_id: string | null;
    }>;
  });
  const names = await connectedStudentNames(
    advisorId,
    rows.flatMap((r) => (r.student_id ? [r.student_id] : [])),
  );
  return rows.map((r) => {
    const n = r.student_id ? names.get(r.student_id) : undefined;
    return {
      id: r.id,
      email: r.email,
      message: r.message,
      status: isAdvisorInvitationStatus(r.display_status) ? r.display_status : "expired",
      createdAt: new Date(r.created_at),
      expiresAt: new Date(r.expires_at),
      student: r.student_id && n ? { id: r.student_id, ...n } : null,
    };
  });
}

export type ProgressCounts = {
  applications: number;
  submitted: number;
  decided: number;
  checklist_total: number;
  checklist_done: number;
  essays_total: number;
  essays_final: number;
  deadlines_next_30: number;
};

/**
 * One student's record as this advisor may see it, or null when there is no active
 * relationship. Each section is read only if the matching scope is granted; RLS enforces the
 * same rule independently.
 */
export async function getAdvisorStudent(advisorId: string, studentId: string) {
  const data = await withUserScope(advisorId, async (tx) => {
    const rel = (
      await tx
        .select()
        .from(advisingRelationships)
        .where(
          and(
            eq(advisingRelationships.advisorId, advisorId),
            eq(advisingRelationships.studentId, studentId),
            eq(advisingRelationships.status, "active"),
          ),
        )
        .limit(1)
    )[0];
    if (!rel) return null;
    const grants = await tx
      .select()
      .from(advisorSharingGrants)
      .where(
        and(
          eq(advisorSharingGrants.advisorId, advisorId),
          eq(advisorSharingGrants.studentId, studentId),
          isNull(advisorSharingGrants.revokedAt),
        ),
      );
    const has = (s: ShareScope) => grants.some((g) => g.scope === s && g.itemId === null);
    const items = (s: "essay" | "document") =>
      grants.filter((g) => g.scope === s && g.itemId).map((g) => g.itemId!);

    const profile = has("profile") ? await readProfile(tx, studentId) : null;
    const lsat = has("lsat")
      ? {
          scores: await tx
            .select({
              id: applicantTestScores.id,
              test: applicantTestScores.test,
              lsatScore: applicantTestScores.lsatScore,
              greVerbal: applicantTestScores.greVerbal,
              greQuant: applicantTestScores.greQuant,
              greWriting: applicantTestScores.greWriting,
              mpreScore: applicantTestScores.mpreScore,
              jdNextScore: applicantTestScores.jdNextScore,
              testDate: applicantTestScores.testDate,
              isPlanned: applicantTestScores.isPlanned,
              attemptKind: applicantTestScores.attemptKind,
              attemptStatus: applicantTestScores.attemptStatus,
              testFormat: applicantTestScores.testFormat,
              provider: applicantTestScores.provider,
              testName: applicantTestScores.testName,
            })
            .from(applicantTestScores)
            .where(eq(applicantTestScores.userId, studentId))
            .orderBy(desc(applicantTestScores.testDate), desc(applicantTestScores.createdAt)),
          target:
            (
              await tx
                .select({
                  targetScore: lsatTargets.targetScore,
                  targetTestDate: lsatTargets.targetTestDate,
                })
                .from(lsatTargets)
                .where(eq(lsatTargets.userId, studentId))
                .limit(1)
            )[0] ?? null,
        }
      : null;
    const saved = has("saved_schools")
      ? await tx
          .select({ id: savedSchools.id, status: savedSchools.status, school: lawSchools.name })
          .from(savedSchools)
          .innerJoin(lawSchools, eq(lawSchools.id, savedSchools.lawSchoolId))
          .where(eq(savedSchools.userId, studentId))
          .orderBy(asc(lawSchools.name))
      : null;
    const apps = has("applications") ? await readApplications(tx, studentId) : null;
    const deadlines = has("deadlines")
      ? await tx
          .select({
            id: userDeadlines.id,
            title: userDeadlines.title,
            dueDate: userDeadlines.dueDate,
            completedAt: userDeadlines.completedAt,
          })
          .from(userDeadlines)
          .where(eq(userDeadlines.userId, studentId))
          .orderBy(asc(userDeadlines.dueDate))
          .limit(300)
      : null;
    const progressRes =
      has("progress") || has("applications")
        ? await tx.execute(sql`select * from app_student_progress(${studentId})`)
        : null;
    const progress = (progressRes?.rows[0] as ProgressCounts | undefined) ?? null;

    const essayIds = items("essay");
    const essays = essayIds.length
      ? await tx
          .select({
            id: userEssays.id,
            title: userEssays.title,
            promptText: userEssays.promptText,
            status: userEssays.status,
            wordLimit: userEssays.wordLimit,
          })
          .from(userEssays)
          .where(and(eq(userEssays.userId, studentId), inArray(userEssays.id, essayIds)))
      : [];
    const versions = essays.length
      ? await tx
          .select({
            id: essayVersions.id,
            essayId: essayVersions.essayId,
            versionNumber: essayVersions.versionNumber,
            content: essayVersions.content,
            wordCount: essayVersions.wordCount,
            createdAt: essayVersions.createdAt,
          })
          .from(essayVersions)
          .where(
            and(
              eq(essayVersions.userId, studentId),
              inArray(
                essayVersions.essayId,
                essays.map((e) => e.id),
              ),
            ),
          )
          .orderBy(desc(essayVersions.versionNumber))
      : [];
    const latest = new Map<string, (typeof versions)[number]>();
    for (const v of versions) if (!latest.has(v.essayId)) latest.set(v.essayId, v);
    // This advisor's own comments on the shared essays. RLS returns them only while the essay
    // is shared, and never another advisor's comments.
    const comments = essays.length
      ? await tx
          .select({
            id: essayVersionComments.id,
            essayId: essayVersionComments.essayId,
            body: essayVersionComments.body,
            authorName: essayVersionComments.authorName,
            createdAt: essayVersionComments.createdAt,
            resolvedAt: essayVersionComments.resolvedAt,
            versionNumber: essayVersions.versionNumber,
          })
          .from(essayVersionComments)
          .innerJoin(essayVersions, eq(essayVersions.id, essayVersionComments.essayVersionId))
          .where(
            and(
              eq(essayVersionComments.userId, studentId),
              eq(essayVersionComments.authorId, advisorId),
              inArray(
                essayVersionComments.essayId,
                essays.map((e) => e.id),
              ),
            ),
          )
          .orderBy(desc(essayVersionComments.createdAt))
      : [];

    const docIds = items("document");
    const documents = docIds.length
      ? await tx
          .select({
            id: userDocuments.id,
            title: userDocuments.title,
            kind: userDocuments.kind,
            byteSize: userDocuments.byteSize,
            createdAt: userDocuments.createdAt,
          })
          .from(userDocuments)
          .where(and(eq(userDocuments.userId, studentId), inArray(userDocuments.id, docIds)))
      : [];
    const notes = await tx
      .select()
      .from(advisingNotes)
      .where(and(eq(advisingNotes.advisorId, advisorId), eq(advisingNotes.studentId, studentId)))
      .orderBy(desc(advisingNotes.createdAt));
    return {
      relationship: rel,
      grants,
      profile,
      lsat,
      saved,
      apps,
      deadlines,
      progress,
      essays: essays.map((e) => ({
        ...e,
        latest: latest.get(e.id) ?? null,
        comments: comments.filter((c) => c.essayId === e.id),
      })),
      documents,
      notes,
    };
  });
  if (!data) return null;
  const name = (await studentNames([studentId])).get(studentId) ?? null;
  return { ...data, student: name };
}

async function readProfile(tx: UserTx, studentId: string) {
  const p = (
    await tx
      .select({
        fullName: applicantProfiles.fullName,
        graduationYear: applicantProfiles.graduationYear,
        undergraduateInstitution: applicantProfiles.undergraduateInstitution,
        undergraduateMajor: applicantProfiles.undergraduateMajor,
        casGpa: applicantProfiles.casGpa,
        selfReportedGpa: applicantProfiles.selfReportedGpa,
        preferredRegions: applicantProfiles.preferredRegions,
        preferredStates: applicantProfiles.preferredStates,
        careerSettings: applicantProfiles.careerSettings,
        formatPreferences: applicantProfiles.formatPreferences,
        desiredStartYear: applicantProfiles.desiredStartYear,
        annualBudget: applicantProfiles.annualBudget,
      })
      .from(applicantProfiles)
      .where(eq(applicantProfiles.userId, studentId))
      .limit(1)
  )[0];
  const majors = await tx
    .select({
      kind: applicantProfileMajors.kind,
      customName: applicantProfileMajors.customName,
      originalText: applicantProfileMajors.originalText,
      cipTitle: cipFields.title,
    })
    .from(applicantProfileMajors)
    .leftJoin(cipFields, eq(cipFields.code, applicantProfileMajors.cipCode))
    .where(eq(applicantProfileMajors.userId, studentId))
    .orderBy(asc(applicantProfileMajors.position));
  const areas = await tx
    .select({ name: practiceAreas.name })
    .from(applicantPracticeInterests)
    .innerJoin(practiceAreas, eq(practiceAreas.id, applicantPracticeInterests.practiceAreaId))
    .where(eq(applicantPracticeInterests.userId, studentId))
    .orderBy(asc(practiceAreas.name));
  return { profile: p ?? null, majors, areas: areas.map((a) => a.name) };
}

async function readApplications(tx: UserTx, studentId: string) {
  const rows = await tx
    .select({
      id: applications.id,
      school: lawSchools.name,
      cycle: admissionsCycles.label,
      track: applications.track,
      status: applications.status,
      earlyDecision: applications.earlyDecision,
      submittedOn: applications.submittedOn,
      completedOn: applications.completedOn,
    })
    .from(applications)
    .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
    .innerJoin(admissionsCycles, eq(admissionsCycles.id, applications.cycleId))
    .where(eq(applications.userId, studentId))
    .orderBy(asc(lawSchools.name));
  const decisions = await tx
    .select({
      applicationId: admissionsDecisions.applicationId,
      outcome: admissionsDecisions.outcome,
      decisionDate: admissionsDecisions.decisionDate,
    })
    .from(admissionsDecisions)
    .where(eq(admissionsDecisions.userId, studentId));
  const checklist = await tx
    .select({
      applicationId: applicationChecklistItems.applicationId,
      status: applicationChecklistItems.status,
    })
    .from(applicationChecklistItems)
    .where(eq(applicationChecklistItems.userId, studentId));
  const decision = new Map(decisions.map((d) => [d.applicationId, d]));
  return rows.map((r) => {
    const items = checklist.filter(
      (c) => c.applicationId === r.id && c.status !== "not_applicable",
    );
    return {
      ...r,
      decision: decision.get(r.id) ?? null,
      checklistTotal: items.length,
      checklistDone: items.filter((c) => c.status === "submitted" || c.status === "complete")
        .length,
    };
  });
}

export async function getAdvisorAppointments(advisorId: string) {
  const rows = await withUserScope(advisorId, (tx) =>
    tx
      .select()
      .from(advisingAppointments)
      .where(eq(advisingAppointments.advisorId, advisorId))
      .orderBy(desc(advisingAppointments.createdAt))
      .limit(300),
  );
  const names = await connectedStudentNames(
    advisorId,
    rows.map((r) => r.studentId),
  );
  return { rows, names };
}

export async function getAdvisorEvents(advisorId: string) {
  return withUserScope(advisorId, async (tx) => {
    const events = await tx
      .select()
      .from(advisingEvents)
      .where(eq(advisingEvents.createdBy, advisorId))
      .orderBy(desc(advisingEvents.startsAt))
      .limit(300);
    const counts = await registrationCounts(
      tx,
      events.map((e) => e.id),
    );
    return events.map((e) => ({ ...e, taken: counts.get(e.id) ?? 0 }));
  });
}

export async function getAdvisorEvent(advisorId: string, eventId: string) {
  const data = await withUserScope(advisorId, async (tx) => {
    const event = (
      await tx
        .select()
        .from(advisingEvents)
        .where(and(eq(advisingEvents.id, eventId), eq(advisingEvents.createdBy, advisorId)))
        .limit(1)
    )[0];
    if (!event) return null;
    const registrations = await tx
      .select()
      .from(advisingEventRegistrations)
      .where(eq(advisingEventRegistrations.eventId, eventId))
      .orderBy(asc(advisingEventRegistrations.createdAt));
    return { event, registrations };
  });
  if (!data) return null;
  // Names are shown only for registrants who are connected to this advisor.
  const names = await connectedStudentNames(
    advisorId,
    data.registrations.map((r) => r.userId),
  );
  return { ...data, names };
}

export async function getAdvisorResources(advisorId: string) {
  return withUserScope(advisorId, (tx) =>
    tx
      .select()
      .from(advisingResources)
      .where(eq(advisingResources.createdBy, advisorId))
      .orderBy(desc(advisingResources.updatedAt))
      .limit(300),
  );
}

export async function getAdvisorResource(advisorId: string, id: string) {
  return withUserScope(
    advisorId,
    async (tx) =>
      (
        await tx
          .select()
          .from(advisingResources)
          .where(and(eq(advisingResources.id, id), eq(advisingResources.createdBy, advisorId)))
          .limit(1)
      )[0] ?? null,
  );
}

// ── Reports ─────────────────────────────────────────────────────────────────

/**
 * Cohort aggregates for one advisor, computed only from rows visible to them under RLS, with
 * small cells suppressed (k = 5).
 */
export async function getAdvisorReport(advisorId: string): Promise<ReportSection[]> {
  const raw = await withUserScope(advisorId, async (tx) => {
    const rels = await tx
      .select({ studentId: advisingRelationships.studentId })
      .from(advisingRelationships)
      .where(
        and(
          eq(advisingRelationships.advisorId, advisorId),
          eq(advisingRelationships.status, "active"),
        ),
      );
    const ids = [...new Set(rels.map((r) => r.studentId))];
    if (!ids.length)
      return cohortMetrics({
        activeStudentIds: [],
        grants: [],
        lsatScores: [],
        applications: [],
        appointments: [],
      });
    const grants = await tx
      .select({
        studentId: advisorSharingGrants.studentId,
        scope: advisorSharingGrants.scope,
        itemId: advisorSharingGrants.itemId,
      })
      .from(advisorSharingGrants)
      .where(
        and(
          eq(advisorSharingGrants.advisorId, advisorId),
          isNull(advisorSharingGrants.revokedAt),
          inArray(advisorSharingGrants.studentId, ids),
        ),
      );
    const lsatScores = await tx
      .select({
        userId: applicantTestScores.userId,
        test: applicantTestScores.test,
        lsatScore: applicantTestScores.lsatScore,
        attemptKind: applicantTestScores.attemptKind,
        attemptStatus: applicantTestScores.attemptStatus,
        isPlanned: applicantTestScores.isPlanned,
      })
      .from(applicantTestScores)
      .where(inArray(applicantTestScores.userId, ids));
    const apps = await tx
      .select({ userId: applications.userId, status: applications.status })
      .from(applications)
      .where(inArray(applications.userId, ids));
    const appointments = await tx
      .select({ studentId: advisingAppointments.studentId, status: advisingAppointments.status })
      .from(advisingAppointments)
      .where(
        and(
          eq(advisingAppointments.advisorId, advisorId),
          inArray(advisingAppointments.studentId, ids),
        ),
      );
    return cohortMetrics({
      activeStudentIds: ids,
      grants,
      lsatScores,
      applications: apps,
      appointments,
    });
  });
  return buildReport(raw);
}

/**
 * Institution-level aggregates for a faculty administrator, from the SECURITY DEFINER function
 * in drizzle/0018_advising_reports.sql (which suppresses counts below 5 itself). Null when the
 * viewer is not an active faculty administrator with an institution set by an administrator.
 */
export async function getInstitutionReport(
  profile: AdvisorProfile,
): Promise<ReportSection[] | null> {
  if (profile.role !== "faculty_administrator" || !profile.institution?.trim()) return null;
  const raw = await withUserScope(profile.userId, async (tx) => {
    const res = await tx.execute(
      sql`select metric, bucket, students from app_institution_report()`,
    );
    return res.rows as RawMetric[];
  });
  return buildReport(raw);
}

// ── Form parsing shared by the portal pages (validated again by the actions) ──

export function eventFormInput(fd: FormData) {
  return {
    id: str(fd, "id") || null,
    title: str(fd, "title"),
    description: str(fd, "description"),
    kind: str(fd, "kind") as (typeof EVENT_KIND_KEYS)[number],
    startsAt: str(fd, "startsAt"),
    endsAt: str(fd, "endsAt"),
    timeZone: str(fd, "timeZone") as TimeZoneId,
    location: str(fd, "location"),
    virtualUrl: str(fd, "virtualUrl"),
    capacity: str(fd, "capacity"),
    audience: str(fd, "audience") as (typeof AUDIENCE_KEYS)[number],
  };
}

export function resourceFormInput(fd: FormData) {
  return {
    id: str(fd, "id") || null,
    title: str(fd, "title"),
    description: str(fd, "description"),
    url: str(fd, "url"),
    kind: str(fd, "kind") as (typeof RESOURCE_KIND_KEYS)[number],
    audience: str(fd, "audience") as (typeof AUDIENCE_KEYS)[number],
    published: bool(fd, "published"),
  };
}
