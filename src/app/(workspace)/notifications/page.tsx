import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertCircle,
  Bell,
  CalendarClock,
  ClipboardCheck,
  Database,
  Mail,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import { formatDateOnly, relativeLabel, todayIn } from "@/lib/deadlines";
import {
  ACTIVITY_KINDS,
  categoryOf,
  NOTIFICATION_CATEGORIES,
  RECENT_WINDOW,
  REMINDER_WINDOW,
  withoutMuted,
  type Notification,
  type NotificationKind,
} from "@/lib/notifications";
import { requireUser } from "@/lib/session";
import { saveNotificationPreferences } from "@/server/actions/notifications";
import { backWith, list as formList } from "@/server/forms";
import { allNotificationsFor, mutedCategoriesFor } from "@/server/notifications";
import { FlashMessage } from "@/components/ui/flash";
import { Panel } from "@/components/ui/panel";
import { SubmitButton } from "@/components/ui/submit";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

const ICONS: Record<NotificationKind, typeof Bell> = {
  overdue_item: AlertCircle,
  item_due: ClipboardCheck,
  deadline: CalendarClock,
  deposit_deadline: CalendarClock,
  letter_overdue: Mail,
  letter_follow_up: Mail,
  opportunity_deadline: CalendarClock,
  scholarship_deadline: CalendarClock,
  scholarship_overdue: AlertCircle,
  opportunity_target: CalendarClock,
  status_change: RefreshCw,
  lsat_test: CalendarClock,
  advisor_feedback: MessageSquare,
  appointment: CalendarClock,
  school_data_change: Database,
};

const noticesWord = (n: number) => (n === 1 ? "notice" : "notices");

async function onSavePreferences(fd: FormData) {
  "use server";
  const on = new Set(formList(fd, "on"));
  const muted = NOTIFICATION_CATEGORIES.map((c) => c.key).filter((k) => !on.has(k));
  backWith(
    "/notifications#settings",
    await saveNotificationPreferences({ muted }),
    "Notification settings saved.",
  );
}

function NoticeList({
  items,
  empty,
  today,
}: Readonly<{ items: Notification[]; empty: string; today: string }>) {
  if (!items.length)
    return <p className="text-fg-muted px-5 py-4 text-[0.9375rem] sm:px-6">{empty}</p>;
  return (
    <ul className="divide-border divide-y">
      {items.map((n) => {
        const Icon = ICONS[n.kind];
        const activity = ACTIVITY_KINDS.has(n.kind);
        return (
          <li key={n.key}>
            <Link
              href={n.href}
              className="group hover:bg-surface-muted flex gap-4 px-5 py-3.5 sm:px-6"
            >
              <Icon
                className={`mt-0.5 h-5 w-5 shrink-0 ${n.urgent ? "text-danger" : "text-fg-muted"}`}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="group-hover:text-primary block font-semibold">{n.title}</span>
                <span className="t-meta block">{n.detail}</span>
              </span>
              <span className="shrink-0 text-right text-sm">
                <span className="num block font-semibold">
                  {formatDateOnly(n.date, { short: true })}
                </span>
                {activity ? null : (
                  <span className={n.urgent ? "text-danger text-xs font-semibold" : "t-meta"}>
                    {n.urgent ? "Overdue · " : ""}
                    {relativeLabel(n.date, today)}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function NotificationsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<Record<string, string | undefined>> }>) {
  const sp = await searchParams;
  const user = await requireUser("/notifications");
  const today = todayIn();
  const [everything, muted] = await Promise.all([
    allNotificationsFor(user.id, today),
    mutedCategoriesFor(user.id),
  ]);
  const all = withoutMuted(everything, muted);
  const hidden = everything.length - all.length;
  const action = all.filter((n) => n.urgent);
  const upcoming = all.filter((n) => !n.urgent && !ACTIVITY_KINDS.has(n.kind));
  const activity = all
    .filter((n) => ACTIVITY_KINDS.has(n.kind))
    .sort((a, b) => b.date.localeCompare(a.date));
  const off = new Set<string>(muted);
  const countFor = (key: string) => everything.filter((n) => categoryOf(n.kind) === key).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="bg-surface border-border border-t-primary rounded-lg border border-t-4 px-5 py-6 sm:px-7">
        <p className="t-eyebrow text-primary text-[0.6875rem]">Dashboard</p>
        <h1 className="t-h2 mt-1.5">Notifications</h1>
        <p className="text-fg-muted mt-2 max-w-2xl text-[0.9375rem]">
          Drawn from your own checklists, deadlines, decisions, recommenders, saved opportunities
          and advising, and from verified changes at schools you saved. Reminders look{" "}
          {REMINDER_WINDOW} days ahead. Nothing is emailed; open an item to act on it.
        </p>
        {muted.length ? (
          <p className="t-meta mt-2">
            {muted.length} {muted.length === 1 ? "category is" : "categories are"} turned off
            {hidden ? ` (${hidden} hidden ${noticesWord(hidden)})` : ""}.{" "}
            <a href="#settings" className="link">
              Change settings
            </a>
          </p>
        ) : null}
      </header>
      <FlashMessage sp={sp} />
      <Panel id="action" title="Needs your attention" description="Past a date you set." flush>
        <NoticeList items={action} empty="Nothing is overdue." today={today} />
      </Panel>
      <Panel id="upcoming" title={`Coming up in the next ${REMINDER_WINDOW} days`} flush>
        <NoticeList
          items={upcoming}
          empty="No deadlines, checklist items or appointments fall in the next two weeks."
          today={today}
        />
      </Panel>
      <Panel
        id="activity"
        title="Recent activity"
        description={`Status changes, advisor feedback and changes at your saved schools in the last ${RECENT_WINDOW} days.`}
        flush
      >
        <NoticeList
          items={activity}
          empty={`Nothing in the last ${RECENT_WINDOW} days.`}
          today={today}
        />
      </Panel>
      <Panel
        id="settings"
        title="Notification settings"
        description="Choose which kinds of notices appear here and in the count on the Dashboard tab. Turning a kind off hides it; your records are not changed."
      >
        <form action={onSavePreferences} className="space-y-4">
          <fieldset>
            <legend className="sr-only">Show these notifications</legend>
            <ul className="divide-border border-border divide-y border-y">
              {NOTIFICATION_CATEGORIES.map((c) => (
                <li key={c.key} className="py-3">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      name="on"
                      value={c.key}
                      defaultChecked={!off.has(c.key)}
                      className="border-border-strong mt-1 h-4 w-4 rounded accent-[var(--primary)]"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold">{c.label}</span>
                      <span className="t-meta block">
                        {c.description}{" "}
                        {countFor(c.key) ? `${countFor(c.key)} now.` : "None at the moment."}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <SubmitButton>Save settings</SubmitButton>
        </form>
      </Panel>
    </div>
  );
}
