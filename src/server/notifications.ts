import "server-only";
import { sql } from "drizzle-orm";
import { addDays } from "@/lib/deadlines";
import { withUserScope } from "@/lib/db/user-scope";
import { humanize } from "@/lib/status";

export type NotificationKind =
  | "overdue_item"
  | "item_due"
  | "deadline"
  | "letter_overdue"
  | "letter_follow_up"
  | "opportunity_deadline"
  | "opportunity_target"
  | "status_change"
  | "lsat_test";

export type Notification = {
  key: string;
  kind: NotificationKind;
  /** Date-only string the notice is about (due date, or the day a status changed). */
  date: string;
  title: string;
  detail: string;
  href: string;
  /** Needs action now (overdue), rather than a reminder. */
  urgent: boolean;
};

/** How far ahead reminders look, in days. */
export const REMINDER_WINDOW = 14;

/**
 * The notification center, derived on request from the student's own records (RLS-scoped). No
 * notice is stored, sent or invented: each one points at the record it comes from.
 */
export async function notificationsFor(userId: string, today: string): Promise<Notification[]> {
  const horizon = addDays(today, REMINDER_WINDOW);
  const since = addDays(today, -30);
  const rows = await withUserScope(userId, (tx) =>
    tx
      .execute<{
        kind: NotificationKind;
        id: string;
        date: string;
        title: string;
        detail: string | null;
        ref: string | null;
      }>(
        sql`
        select 'overdue_item' as kind, i.id::text, i.due_date::text as date, i.title,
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
           and so.own_deadline <= ${horizon}::date
           and so.own_deadline >= ${since}::date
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
         where t.test = 'lsat' and t.is_planned
           and t.test_date between ${today}::date and ${addDays(today, 30)}::date
        `,
      )
      .then((r) => r.rows),
  );
  return rows
    .map((r): Notification => {
      switch (r.kind) {
        case "overdue_item":
          return {
            key: `${r.kind}-${r.id}`,
            kind: r.kind,
            date: r.date,
            title: r.title,
            detail: `${r.detail} · checklist item past its due date`,
            href: `/applications/${r.ref}#checklist`,
            urgent: true,
          };
        case "item_due":
          return {
            key: `${r.kind}-${r.id}`,
            kind: r.kind,
            date: r.date,
            title: r.title,
            detail: `${r.detail} · checklist item due`,
            href: `/applications/${r.ref}#checklist`,
            urgent: false,
          };
        case "deadline":
          return {
            key: `${r.kind}-${r.id}`,
            kind: r.kind,
            date: r.date,
            title: r.title,
            detail: r.detail ? `${r.detail} · deadline` : "Deadline",
            href: r.ref ? `/applications/${r.ref}#status` : "/deadlines",
            urgent: false,
          };
        case "letter_overdue":
          return {
            key: `${r.kind}-${r.id}`,
            kind: r.kind,
            date: r.date,
            title: `Letter from ${r.title}`,
            detail: "Past the target date you set; consider a follow-up",
            href: "/recommenders",
            urgent: true,
          };
        case "letter_follow_up":
          return {
            key: `${r.kind}-${r.id}`,
            kind: r.kind,
            date: r.date,
            title: `Follow up with ${r.title}`,
            detail: "The check-in date you set for this letter",
            href: "/recommenders",
            urgent: r.date < today,
          };
        case "opportunity_deadline":
          return {
            key: `${r.kind}-${r.id}`,
            kind: r.kind,
            date: r.date,
            title: r.title,
            detail: `${r.detail} · saved opportunity closes`,
            href: `/experience/${r.ref}`,
            urgent: false,
          };
        case "opportunity_target":
          return {
            key: `${r.kind}-${r.id}`,
            kind: r.kind,
            date: r.date,
            title: r.title,
            detail:
              r.date < today
                ? `${r.detail} · your target date has passed`
                : `${r.detail} · your target date`,
            href: "/saved-opportunities",
            urgent: r.date < today,
          };
        case "status_change":
          return {
            key: `${r.kind}-${r.id}`,
            kind: r.kind,
            date: r.date,
            title: r.title,
            detail: `You changed the status to ${humanize(r.detail ?? "")}`,
            href: `/applications/${r.ref}#status`,
            urgent: false,
          };
        case "lsat_test":
          return {
            key: `${r.kind}-${r.id}`,
            kind: r.kind,
            date: r.date,
            title: r.title,
            detail: "Check your LSAC account for test-day details",
            href: "/lsat",
            urgent: false,
          };
      }
    })
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.date.localeCompare(b.date));
}
