import "server-only";
import { and, eq, gte, inArray, or, sql } from "drizzle-orm";
import { candidateChanges, lawSchools, notificationPreferences } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { addDays, DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { withUserScope } from "@/lib/db/user-scope";
import {
  normalizeMuted,
  RECENT_WINDOW,
  REMINDER_WINDOW,
  sortNotifications,
  toNotification,
  withoutMuted,
  type Notification,
  type NotificationCategory,
  type NotificationRow,
} from "@/lib/notifications";

export {
  REMINDER_WINDOW,
  RECENT_WINDOW,
  type Notification,
  type NotificationKind,
} from "@/lib/notifications";

/** The categories this student turned off (none when they never changed a setting). */
export async function mutedCategoriesFor(userId: string): Promise<NotificationCategory[]> {
  const [row] = await withUserScope(userId, (tx) =>
    tx
      .select({ muted: notificationPreferences.mutedCategories })
      .from(notificationPreferences)
      .limit(1),
  );
  return normalizeMuted(row?.muted ?? []);
}

/**
 * Verified changes to official data for the student's saved schools, made after each school
 * was saved and within the last `RECENT_WINDOW` days. The saved list is read under RLS; the
 * changes themselves are public data, read with the owner connection like every school page.
 * One row per school, kind of data and day.
 */
export async function savedSchoolChanges(
  userId: string,
  since: string,
  limit = 20,
): Promise<NotificationRow[]> {
  const saved = await withUserScope(userId, (tx) =>
    tx
      .execute<{ law_school_id: string; saved_at: string }>(
        sql`select law_school_id, created_at::text as saved_at from saved_schools`,
      )
      .then((r) => r.rows),
  );
  if (!saved.length) return [];
  const changedAt = sql`coalesce(${candidateChanges.reviewedAt}, ${candidateChanges.createdAt})`;
  const day = sql<string>`(${changedAt} at time zone 'UTC')::date::text`;
  const rows = await getDb()
    .select({
      entityTable: candidateChanges.entityTable,
      schoolName: lawSchools.name,
      slug: lawSchools.slug,
      day,
    })
    .from(candidateChanges)
    .innerJoin(lawSchools, eq(lawSchools.id, candidateChanges.lawSchoolId))
    .where(
      and(
        inArray(candidateChanges.status, ["auto_approved", "approved"]),
        gte(changedAt, sql`${since}::date`),
        or(
          ...saved.map(
            (s) =>
              sql`(${candidateChanges.lawSchoolId} = ${s.law_school_id} and ${changedAt} >= ${s.saved_at}::timestamptz)`,
          ),
        ),
      ),
    )
    .groupBy(candidateChanges.entityTable, lawSchools.name, lawSchools.slug, day)
    .orderBy(sql`4 desc`)
    .limit(limit);
  return rows.map((r) => ({
    kind: "school_data_change",
    id: `${r.slug}-${r.entityTable}-${r.day}`,
    date: r.day,
    title: r.schoolName,
    detail: r.entityTable,
    ref: r.slug,
  }));
}

/** Every notice derived from the student's own records, before preferences are applied. */
export async function allNotificationsFor(userId: string, today: string): Promise<Notification[]> {
  const horizon = addDays(today, REMINDER_WINDOW);
  const since = addDays(today, -RECENT_WINDOW);
  const zone = DEFAULT_TIME_ZONE;
  const rows = await withUserScope(userId, (tx) =>
    tx
      .execute<NotificationRow>(
        sql`
        select 'overdue_item' as kind, i.id::text as id, i.due_date::text as date, i.title,
               s.name as detail, i.application_id::text as ref
          from application_checklist_items i
          join applications a on a.id = i.application_id
          join law_schools s on s.id = a.law_school_id
         where i.due_date < ${today}::date
           and i.status not in ('submitted', 'complete', 'not_applicable')
        union all
        select 'item_due', i.id::text, i.due_date::text, i.title, s.name, i.application_id::text
          from application_checklist_items i
          join applications a on a.id = i.application_id
          join law_schools s on s.id = a.law_school_id
         where i.due_date between ${today}::date and ${horizon}::date
           and i.status not in ('submitted', 'complete', 'not_applicable')
        union all
        select 'deadline', d.id::text, d.due_date::text, d.title, s.name, d.application_id::text
          from user_deadlines d
          left join law_schools s on s.id = d.law_school_id
         where d.completed_at is null
           and d.due_date between ${today}::date and ${horizon}::date
        union all
        select 'deposit_deadline', dd.id::text || '-1', dd.deposit_deadline::text,
               'Seat deposit', s.name, a.id::text
          from admissions_decisions dd
          join applications a on a.id = dd.application_id
          join law_schools s on s.id = a.law_school_id
         where dd.outcome = 'admitted' and not dd.deposit_paid
           and a.status not in ('withdrawn', 'rejected', 'attending', 'deposited')
           and dd.deposit_deadline between ${since}::date and ${horizon}::date
        union all
        select 'deposit_deadline', dd.id::text || '-2', dd.second_deposit_deadline::text,
               'Second seat deposit', s.name, a.id::text
          from admissions_decisions dd
          join applications a on a.id = dd.application_id
          join law_schools s on s.id = a.law_school_id
         where dd.outcome = 'admitted' and dd.deposit_paid and not dd.second_deposit_paid
           and a.status not in ('withdrawn', 'rejected')
           and dd.second_deposit_deadline between ${today}::date and ${horizon}::date
        union all
        select 'letter_overdue', r.id::text, r.target_date::text, r.name, r.status::text, null
          from recommenders r
         where r.target_date < ${today}::date
           and r.status not in ('submitted', 'complete')
        union all
        select 'letter_follow_up', r.id::text, r.follow_up_on::text, r.name, r.status::text, null
          from recommenders r
         where r.follow_up_on <= ${horizon}::date
           and r.status not in ('submitted', 'complete')
        union all
        select 'opportunity_deadline', o.id::text, o.deadline::text, o.title, o.organization, o.slug
          from saved_opportunities so
          join legal_opportunities o on o.id = so.opportunity_id
         where so.status in ('interested', 'applying')
           and o.deadline_kind = 'fixed'
           and o.availability <> 'closed'
           and o.deadline between ${today}::date and ${horizon}::date
        union all
        select 'opportunity_target', so.id::text, so.own_deadline::text, o.title, o.organization, o.slug
          from saved_opportunities so
          join legal_opportunities o on o.id = so.opportunity_id
         where so.status in ('interested', 'applying')
           and so.own_deadline between ${since}::date and ${horizon}::date
        union all
        select case when sd.date < ${today}::date then 'scholarship_overdue'
                    else 'scholarship_deadline' end,
               sd.id::text, sd.date::text, sd.title, sd.basis, sd.slug
          from (
            select ss.id,
                   coalesce(ss.my_deadline,
                            case when es.deadline_kind = 'fixed' then es.deadline end) as date,
                   coalesce(es.name, 'Saved scholarship') as title,
                   case when ss.my_deadline is not null then 'mine' else 'provider' end as basis,
                   es.slug
              from saved_scholarships ss
              left join external_scholarships es on es.id = ss.scholarship_id
             where ss.status in ('interested', 'preparing')
          ) sd
         where sd.date between ${since}::date and ${horizon}::date
        union all
        select 'status_change', h.id::text, (h.changed_at at time zone 'UTC')::date::text,
               s.name, h.to_status::text, h.application_id::text
          from application_status_history h
          join applications a on a.id = h.application_id
          join law_schools s on s.id = a.law_school_id
         where h.changed_at >= ${since}::date
           and h.from_status is not null
        union all
        select 'lsat_test', t.id::text, t.test_date::text, 'Planned LSAT', null, null
          from applicant_test_scores t
         where t.test = 'lsat' and t.is_planned and t.attempt_kind = 'official'
           and t.test_date between ${today}::date and ${addDays(today, 30)}::date
        union all
        select 'advisor_feedback', n.id::text,
               (n.updated_at at time zone ${zone})::date::text,
               coalesce(p.display_name, 'your advisor'), n.body, null
          from advising_notes n
          left join advisor_profiles p on p.user_id = n.advisor_id
         where n.student_id = app_current_user_id()
           and n.visibility = 'shared_with_student'
           and n.updated_at >= ${since}::date
        union all
        select 'appointment', ap.id::text,
               (ap.scheduled_start at time zone coalesce(ap.time_zone, ${zone}))::date::text,
               ap.topic, p.display_name, null
          from advising_appointments ap
          left join advisor_profiles p on p.user_id = ap.advisor_id
         where ap.student_id = app_current_user_id()
           and ap.status = 'confirmed'
           and ap.scheduled_start is not null
           and (ap.scheduled_start at time zone coalesce(ap.time_zone, ${zone}))::date
               between ${today}::date and ${horizon}::date
        `,
      )
      .then((r) => r.rows),
  );
  const changes = await savedSchoolChanges(userId, since);
  return sortNotifications([...rows, ...changes].map((r) => toNotification(r, today)));
}

/**
 * The notification center, derived on request from the student's own records (RLS-scoped),
 * with the categories the student turned off removed. No notice is stored, sent or invented:
 * each one points at the record it comes from.
 */
export async function notificationsFor(userId: string, today: string): Promise<Notification[]> {
  const [all, muted] = await Promise.all([
    allNotificationsFor(userId, today),
    mutedCategoriesFor(userId),
  ]);
  return withoutMuted(all, muted);
}
