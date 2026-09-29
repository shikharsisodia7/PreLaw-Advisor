import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import {
  admissionsCycles,
  admissionsDecisions,
  applicationChecklistItems,
  applications,
  candidateChanges,
  lawSchools,
  recommenders,
  recommendationTracking,
  savedSchools,
  userDeadlines,
  userEssays,
  userScholarshipOffers,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { checklistProgress, type ChecklistStatus } from "@/lib/status";

export async function listApplications(userId: string) {
  const rows = await withUserScope(userId, async (tx) => {
    const apps = await tx
      .select({
        id: applications.id,
        status: applications.status,
        track: applications.track,
        earlyDecision: applications.earlyDecision,
        submittedOn: applications.submittedOn,
        lawSchoolId: applications.lawSchoolId,
        cycleLabel: admissionsCycles.label,
        schoolName: lawSchools.name,
        schoolSlug: lawSchools.slug,
        state: lawSchools.state,
        updatedAt: applications.updatedAt,
      })
      .from(applications)
      .innerJoin(admissionsCycles, eq(admissionsCycles.id, applications.cycleId))
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
      .orderBy(desc(applications.updatedAt));
    const ids = apps.map((a) => a.id);
    const items = ids.length
      ? await tx
          .select({
            app: applicationChecklistItems.applicationId,
            status: applicationChecklistItems.status,
          })
          .from(applicationChecklistItems)
          .where(inArray(applicationChecklistItems.applicationId, ids))
      : [];
    const decisions = ids.length
      ? await tx
          .select()
          .from(admissionsDecisions)
          .where(inArray(admissionsDecisions.applicationId, ids))
      : [];
    return apps.map((a) => ({
      ...a,
      progress: checklistProgress(
        items.filter((i) => i.app === a.id).map((i) => i.status as ChecklistStatus),
      ),
      decision: decisions.find((d) => d.applicationId === a.id) ?? null,
    }));
  });
  return rows;
}

export async function dashboardData(userId: string, today: string) {
  const data = await withUserScope(userId, async (tx) => {
    const [deadlines, openItems, recs, essays, saved, offers] = await Promise.all([
      tx
        .select({
          id: userDeadlines.id,
          title: userDeadlines.title,
          dueDate: userDeadlines.dueDate,
          dueTime: userDeadlines.dueTime,
          timeZone: userDeadlines.timeZone,
          kind: userDeadlines.kind,
          applicationId: userDeadlines.applicationId,
          schoolName: lawSchools.name,
        })
        .from(userDeadlines)
        .leftJoin(lawSchools, eq(lawSchools.id, userDeadlines.lawSchoolId))
        .where(and(isNull(userDeadlines.completedAt), gte(userDeadlines.dueDate, today)))
        .orderBy(asc(userDeadlines.dueDate))
        .limit(8),
      tx
        .select({
          id: applicationChecklistItems.id,
          title: applicationChecklistItems.title,
          status: applicationChecklistItems.status,
          dueDate: applicationChecklistItems.dueDate,
          applicationId: applicationChecklistItems.applicationId,
          schoolName: lawSchools.name,
        })
        .from(applicationChecklistItems)
        .innerJoin(applications, eq(applications.id, applicationChecklistItems.applicationId))
        .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
        .where(
          and(
            inArray(applicationChecklistItems.status, ["not_started", "in_progress", "ready"]),
            inArray(applications.status, ["planning", "in_progress"]),
          ),
        )
        .orderBy(
          sql`${applicationChecklistItems.dueDate} asc nulls last`,
          asc(applicationChecklistItems.sortOrder),
        )
        .limit(8),
      tx
        .select()
        .from(recommenders)
        .where(inArray(recommenders.status, ["planned", "requested", "confirmed"]))
        .orderBy(sql`${recommenders.targetDate} asc nulls last`),
      tx
        .select()
        .from(userEssays)
        .where(inArray(userEssays.status, ["not_started", "drafting", "revising"]))
        .orderBy(desc(userEssays.updatedAt))
        .limit(6),
      tx
        .select({
          id: savedSchools.id,
          status: savedSchools.status,
          lawSchoolId: savedSchools.lawSchoolId,
          name: lawSchools.name,
          slug: lawSchools.slug,
        })
        .from(savedSchools)
        .innerJoin(lawSchools, eq(lawSchools.id, savedSchools.lawSchoolId))
        .orderBy(desc(savedSchools.updatedAt)),
      tx.select({ n: sql<number>`count(*)::int` }).from(userScholarshipOffers),
    ]);
    const recAssignments = recs.length
      ? await tx
          .select({ r: recommendationTracking.recommenderId })
          .from(recommendationTracking)
          .where(
            inArray(
              recommendationTracking.recommenderId,
              recs.map((r) => r.id),
            ),
          )
      : [];
    return {
      deadlines,
      openItems,
      recs: recs.map((r) => ({ ...r, schools: recAssignments.filter((a) => a.r === r.id).length })),
      essays,
      saved,
      offerCount: offers[0]?.n ?? 0,
    };
  });
  // Recent verified data changes for schools on the user's list (public data, owner connection).
  const schoolIds = [...new Set(data.saved.map((s) => s.lawSchoolId))];
  const changes = schoolIds.length
    ? await getDb()
        // One line per school, kind of data and day, so a batch of reviewed records reads as
        // one update rather than dozens of identical lines.
        .select({
          entityTable: candidateChanges.entityTable,
          schoolName: lawSchools.name,
          slug: lawSchools.slug,
          count: sql<number>`count(*)::int`,
          on: sql<string>`max(coalesce(${candidateChanges.reviewedAt}, ${candidateChanges.createdAt}))::date::text`,
        })
        .from(candidateChanges)
        .innerJoin(lawSchools, eq(lawSchools.id, candidateChanges.lawSchoolId))
        .where(
          and(
            inArray(candidateChanges.lawSchoolId, schoolIds),
            inArray(candidateChanges.status, ["auto_approved", "approved"]),
          ),
        )
        .groupBy(
          candidateChanges.entityTable,
          lawSchools.name,
          lawSchools.slug,
          sql`coalesce(${candidateChanges.reviewedAt}, ${candidateChanges.createdAt})::date`,
        )
        .orderBy(
          desc(sql`max(coalesce(${candidateChanges.reviewedAt}, ${candidateChanges.createdAt}))`),
        )
        .limit(8)
    : [];
  return { ...data, changes };
}
