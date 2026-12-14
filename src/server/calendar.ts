import "server-only";
import { sql } from "drizzle-orm";
import { buildEntries, type CalendarEntry, type CalendarRow } from "@/lib/calendar";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { withUserScope } from "@/lib/db/user-scope";

/**
 * Every dated record in the student's workspace, read under their own RLS scope: deadlines,
 * checklist due dates, seat deposits, recommender target and follow-up dates, saved
 * opportunities' published closing dates, saved scholarships' dates (the student's own date, else
 * the provider's fixed deadline, while still interested or preparing), confirmed advising
 * appointments, appointment requests on the day the student asked for (labelled unconfirmed) and
 * planned LSAT dates. Nothing is estimated; a record without a date is simply not on the calendar.
 */
export async function calendarEntriesFor(userId: string): Promise<CalendarEntry[]> {
  const zone = DEFAULT_TIME_ZONE;
  const rows = await withUserScope(userId, (tx) =>
    tx
      .execute<CalendarRow>(
        sql`
        select 'deadline' as kind, d.id::text as id, d.due_date::text as date, d.title,
               s.name as detail, d.application_id::text as ref,
               (d.completed_at is not null) as done, d.due_time::text as due_time,
               d.time_zone, null::text as start_at, null::text as end_at,
               d.kind::text as note, d.notes, (d.source = 'official') as official
          from user_deadlines d
          left join law_schools s on s.id = d.law_school_id
        union all
        select 'task', i.id::text, i.due_date::text, i.title, s.name, i.application_id::text,
               i.status in ('submitted', 'complete', 'not_applicable'), null, null, null, null,
               null, i.description, false
          from application_checklist_items i
          join applications a on a.id = i.application_id
          join law_schools s on s.id = a.law_school_id
         where i.due_date is not null
        union all
        select 'deposit', dd.id::text || '-1', dd.deposit_deadline::text, 'Seat deposit', s.name,
               a.id::text, dd.deposit_paid or a.status in ('withdrawn', 'rejected'), null, null,
               null, null, null, null, false
          from admissions_decisions dd
          join applications a on a.id = dd.application_id
          join law_schools s on s.id = a.law_school_id
         where dd.deposit_deadline is not null and dd.outcome = 'admitted'
        union all
        select 'deposit', dd.id::text || '-2', dd.second_deposit_deadline::text,
               'Second seat deposit', s.name, a.id::text,
               dd.second_deposit_paid or a.status in ('withdrawn', 'rejected'),
               null, null, null, null, null, null, false
          from admissions_decisions dd
          join applications a on a.id = dd.application_id
          join law_schools s on s.id = a.law_school_id
         where dd.second_deposit_deadline is not null and dd.outcome = 'admitted'
        union all
        select 'letter_target', r.id::text, r.target_date::text, r.name, r.organization,
               r.id::text, r.status in ('submitted', 'complete'), null, null, null, null, null,
               null, false
          from recommenders r
         where r.target_date is not null
        union all
        select 'follow_up', r.id::text, r.follow_up_on::text, r.name, r.organization, r.id::text,
               r.status in ('submitted', 'complete'), null, null, null, null, null, null, false
          from recommenders r
         where r.follow_up_on is not null
        union all
        select 'opportunity', o.id::text, o.deadline::text, o.title, o.organization, o.slug,
               false, null, null, null, null, 'Published deadline', null, false
          from saved_opportunities so
          join legal_opportunities o on o.id = so.opportunity_id
         where so.status in ('interested', 'applying')
           and o.deadline_kind = 'fixed' and o.deadline is not null
        union all
        select 'opportunity', so.id::text || '-own', so.own_deadline::text, o.title, o.organization,
               o.slug, false, null, null, null, null, 'Your target date', null, false
          from saved_opportunities so
          join legal_opportunities o on o.id = so.opportunity_id
         where so.status in ('interested', 'applying') and so.own_deadline is not null
        union all
        select 'scholarship', ss.id::text,
               coalesce(ss.my_deadline, case when x.deadline_kind = 'fixed' then x.deadline end)::text,
               x.name, x.provider, x.slug, false, null, null, null, null,
               case when ss.my_deadline is not null then 'Your date' else 'Published deadline' end,
               ss.notes, false
          from saved_scholarships ss
          join external_scholarships x on x.id = ss.scholarship_id
         where ss.status in ('interested', 'preparing')
           and coalesce(ss.my_deadline, case when x.deadline_kind = 'fixed' then x.deadline end)
               is not null
        union all
        select 'appointment', ap.id::text,
               (ap.scheduled_start at time zone coalesce(ap.time_zone, ${zone}))::date::text,
               ap.topic, p.display_name, null, ap.status = 'completed', null,
               coalesce(ap.time_zone, ${zone}),
               to_char(ap.scheduled_start at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
               to_char(ap.scheduled_end at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
               ap.mode, ap.location, false
          from advising_appointments ap
          left join advisor_profiles p on p.user_id = ap.advisor_id
         where ap.student_id = app_current_user_id()
           and ap.status in ('confirmed', 'completed')
           and ap.scheduled_start is not null
        union all
        select 'appointment_request', ap.id::text, ap.preferred_date::text, ap.topic,
               p.display_name, null, false, null, null, null, null, ap.mode,
               'Preferred times: ' || ap.preferred_times, false
          from advising_appointments ap
          left join advisor_profiles p on p.user_id = ap.advisor_id
         where ap.student_id = app_current_user_id()
           and ap.status = 'requested'
           and ap.preferred_date is not null
        union all
        select 'lsat', t.id::text, t.test_date::text, 'Planned LSAT', null, null, false, null,
               null, null, null, null, t.notes, false
          from applicant_test_scores t
         where t.test = 'lsat' and t.is_planned and t.attempt_kind = 'official'
           and t.test_date is not null
        `,
      )
      .then((r) => r.rows),
  );
  return buildEntries(rows);
}
