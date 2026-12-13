import "server-only";
import { sql } from "drizzle-orm";
import { withUserScope } from "@/lib/db/user-scope";
import { todayIn } from "@/lib/deadlines";
import { alertCount } from "@/lib/notifications";
import { notificationsFor } from "@/server/notifications";
import { listApplications } from "@/server/workspace-queries";
import type { SidebarState } from "@/components/layout/nav-data";

function profileMark(c: { profile_complete: boolean; profile_exists: boolean }) {
  if (c.profile_complete) return "complete" as const;
  if (c.profile_exists) return "started" as const;
  return "empty" as const;
}

/**
 * Counts and completion marks for the workspace section sidebar, read under the student's own
 * RLS scope. Everything shown comes from what the student has entered; nothing is estimated.
 */
export async function workspaceProgress(userId: string): Promise<SidebarState> {
  const [counts] = await withUserScope(userId, (tx) =>
    tx
      .execute<{
        profile_exists: boolean;
        profile_complete: boolean;
        saved_schools: number;
        applications: number;
        essays: number;
        recommenders: number;
        documents: number;
        deadlines: number;
        lsat_scores: number;
        gre_scores: number;
        lsat_target: boolean;
        journal: number;
        study_sessions: number;
        saved_opps: number;
        saved_scholarships: number;
        saved_resources: number;
        scenarios: number;
        activities: number;
      }>(
        sql`select
          exists(select 1 from applicant_profiles) as profile_exists,
          exists(select 1 from applicant_profiles
            where coalesce(cas_gpa, self_reported_gpa) is not null
              and graduation_year is not null
              and undergraduate_institution is not null) as profile_complete,
          (select count(*)::int from saved_schools) as saved_schools,
          (select count(*)::int from applications) as applications,
          (select count(*)::int from user_essays) as essays,
          (select count(*)::int from recommenders) as recommenders,
          (select count(*)::int from user_documents) as documents,
          (select count(*)::int from user_deadlines) as deadlines,
          (select count(*)::int from applicant_test_scores where test = 'lsat') as lsat_scores,
          (select count(*)::int from applicant_test_scores where test = 'gre') as gre_scores,
          exists(select 1 from lsat_targets) as lsat_target,
          (select count(*)::int from lsat_journal_entries) as journal,
          (select count(*)::int from lsat_study_sessions) as study_sessions,
          (select count(*)::int from saved_opportunities) as saved_opps,
          (select count(*)::int from saved_scholarships) as saved_scholarships,
          (select count(*)::int from saved_resources) as saved_resources,
          (select count(*)::int from financial_scenarios) as scenarios,
          (select count(*)::int from applicant_activities) as activities`,
      )
      .then((r) => r.rows),
  );
  const [apps, notices] = await Promise.all([
    listApplications(userId),
    notificationsFor(userId, todayIn()),
  ]);
  const c = counts!;
  return {
    alerts: alertCount(notices),
    marks: {
      "/profile": profileMark(c),
      "/lsat/target": c.lsat_target ? "complete" : "empty",
    },
    counts: {
      "/saved": c.saved_schools,
      "/applications": c.applications,
      "/essays": c.essays,
      "/recommenders": c.recommenders,
      "/documents": c.documents,
      "/deadlines": c.deadlines,
      "/lsat/scores": c.lsat_scores,
      "/lsat/gre": c.gre_scores,
      "/lsat/journal": c.journal,
      "/lsat/study": c.study_sessions,
      "/saved-opportunities": c.saved_opps,
      "/saved-scholarships": c.saved_scholarships,
      "/saved-resources": c.saved_resources,
      "/finances": c.scenarios,
      "/activities": c.activities,
    },
    applications: apps.map((a) => ({
      id: a.id,
      schoolName: a.schoolName,
      done: a.progress.done,
      applicable: a.progress.applicable,
      label: a.progress.label,
    })),
  };
}
