import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import {
  admissionsCycles,
  admissionsDecisions,
  applicantTestScores,
  applicationChecklistItems,
  applications,
  candidateChanges,
  lawSchools,
  legalOpportunities,
  lsatTargets,
  recommenders,
  recommendationTracking,
  savedOpportunities,
  savedSchools,
  userDeadlines,
  userEssays,
  userScholarshipOffers,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { nextScheduledOfficialLsat } from "@/lib/lsat/official";
import { checklistProgress, PREPARING_STATUSES, type ChecklistStatus } from "@/lib/status";

export async function listApplications(userId: string) {
  const rows = await withUserScope(userId, async (tx) => {
    const apps = await tx
      .select({
        id: applications.id,
        status: applications.status,
        track: applications.track,
        earlyDecision: applications.earlyDecision,
        submittedOn: applications.submittedOn,
        applicationFee: applications.applicationFee,
        feePaid: applications.feePaid,
        feeWaived: applications.feeWaived,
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
            inArray(applications.status, [...PREPARING_STATUSES]),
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
          savedAt: savedSchools.createdAt,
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
  // Verified data changes for schools on the user's list, made after each school was saved
  // (public data, owner connection).
  const schoolIds = [...new Set(data.saved.map((s) => s.lawSchoolId))];
  const changedAt = sql`coalesce(${candidateChanges.reviewedAt}, ${candidateChanges.createdAt})`;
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
            or(
              ...data.saved.map(
                (s) =>
                  sql`(${candidateChanges.lawSchoolId} = ${s.lawSchoolId} and ${changedAt} >= ${s.savedAt.toISOString()}::timestamptz)`,
              ),
            ),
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

/**
 * Dashboard additions (2026-12): LSAT progress, saved opportunities and the counts that drive
 * personalized next steps. Everything is read under the student's own RLS scope. Official LSAT
 * figures use completed official attempts only; practice tests are counted separately.
 */
export async function dashboardExtras(userId: string, today: string) {
  return withUserScope(userId, async (tx) => {
    const lsat = await tx
      .select({
        score: applicantTestScores.lsatScore,
        testDate: applicantTestScores.testDate,
        isPlanned: applicantTestScores.isPlanned,
        attemptKind: applicantTestScores.attemptKind,
        attemptStatus: applicantTestScores.attemptStatus,
      })
      .from(applicantTestScores)
      .where(eq(applicantTestScores.test, "lsat"))
      .orderBy(desc(applicantTestScores.testDate));
    const official = lsat.filter(
      (r) => r.attemptKind === "official" && r.attemptStatus === "completed" && !r.isPlanned,
    );
    const practice = lsat.filter((r) => r.attemptKind !== "official" && r.score !== null);
    // Official registrations only: a scheduled practice test is not "the next LSAT".
    const planned = nextScheduledOfficialLsat(
      lsat.map((r) => ({ ...r, test: "lsat", lsatScore: r.score })),
      today,
    );
    const [target] = await tx
      .select({ score: lsatTargets.targetScore, date: lsatTargets.targetTestDate })
      .from(lsatTargets)
      .limit(1);
    const [counts] = await tx
      .execute<{
        profile: boolean;
        interests: number;
        saved_schools: number;
        applications: number;
        essays: number;
        recommenders: number;
        saved_opps: number;
      }>(
        sql`select
        exists(select 1 from applicant_profiles) as profile,
        (select count(*)::int from applicant_practice_interests) as interests,
        (select count(*)::int from saved_schools) as saved_schools,
        (select count(*)::int from applications) as applications,
        (select count(*)::int from user_essays) as essays,
        (select count(*)::int from recommenders) as recommenders,
        (select count(*)::int from saved_opportunities) as saved_opps`,
      )
      .then((r) => r.rows);
    // Published opportunities only (RLS on legal_opportunities hides anything unpublished).
    const opps = await tx
      .select({
        id: legalOpportunities.id,
        slug: legalOpportunities.slug,
        title: legalOpportunities.title,
        organization: legalOpportunities.organization,
        deadline: legalOpportunities.deadline,
        deadlineKind: legalOpportunities.deadlineKind,
        availability: legalOpportunities.availability,
        status: savedOpportunities.status,
      })
      .from(savedOpportunities)
      .innerJoin(legalOpportunities, eq(legalOpportunities.id, savedOpportunities.opportunityId))
      .where(notInArray(savedOpportunities.status, ["not_pursuing", "not_selected"]))
      // Open listings first; closed or past-deadline ones (labelled on the page) after them.
      .orderBy(
        sql`case when ${legalOpportunities.availability} = 'closed' or (${legalOpportunities.deadlineKind} = 'fixed' and ${legalOpportunities.deadline} < ${today}::date) then 1 else 0 end`,
        sql`${legalOpportunities.deadline} asc nulls last`,
      )
      .limit(5);
    return {
      lsat: {
        officialScores: official.map((r) => r.score),
        officialCount: official.length,
        latestPractice: practice[0]?.score ?? null,
        latestPracticeDate: practice[0]?.testDate ?? null,
        practiceCount: practice.length,
        plannedDate: planned,
        targetScore: target?.score ?? null,
        targetDate: target?.date ?? null,
      },
      counts: counts!,
      opportunities: opps,
    };
  });
}
