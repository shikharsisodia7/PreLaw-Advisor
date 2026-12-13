import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, Bell, CalendarClock, ClipboardCheck, Mail, RefreshCw } from "lucide-react";
import { formatDateOnly, relativeLabel, todayIn } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { notificationsFor, REMINDER_WINDOW, type NotificationKind } from "@/server/notifications";
import { Panel } from "@/components/ui/panel";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

const ICONS: Record<NotificationKind, typeof Bell> = {
  overdue_item: AlertCircle,
  item_due: ClipboardCheck,
  deadline: CalendarClock,
  letter_overdue: Mail,
  letter_follow_up: Mail,
  opportunity_deadline: CalendarClock,
  scholarship_deadline: CalendarClock,
  scholarship_overdue: AlertCircle,
  status_change: RefreshCw,
  lsat_test: CalendarClock,
};

export default async function NotificationsPage() {
  const user = await requireUser("/notifications");
  const today = todayIn();
  const all = await notificationsFor(user.id, today);
  const action = all.filter((n) => n.urgent);
  const upcoming = all.filter((n) => !n.urgent && n.kind !== "status_change");
  const activity = all.filter((n) => n.kind === "status_change").reverse();

  const list = (items: typeof all, empty: string) =>
    items.length ? (
      <ul className="divide-border divide-y">
        {items.map((n) => {
          const Icon = ICONS[n.kind];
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
                  {n.kind !== "status_change" ? (
                    <span className={n.urgent ? "text-danger text-xs font-semibold" : "t-meta"}>
                      {relativeLabel(n.date, today)}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    ) : (
      <p className="text-fg-muted px-5 py-4 text-[0.9375rem] sm:px-6">{empty}</p>
    );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="bg-surface border-border border-t-primary rounded-lg border border-t-4 px-5 py-6 sm:px-7">
        <p className="t-eyebrow text-primary text-[0.6875rem]">Dashboard</p>
        <h1 className="t-h2 mt-1.5">Notifications</h1>
        <p className="text-fg-muted mt-2 max-w-2xl text-[0.9375rem]">
          Drawn from your own checklists, deadlines, recommenders and saved opportunities. Reminders
          look {REMINDER_WINDOW} days ahead. Nothing is emailed; open an item to act on it.
        </p>
      </header>
      <Panel id="action" title="Needs your attention" description="Past a date you set." flush>
        {list(action, "Nothing is overdue.")}
      </Panel>
      <Panel id="upcoming" title={`Coming up in the next ${REMINDER_WINDOW} days`} flush>
        {list(upcoming, "No deadlines or checklist items fall in the next two weeks.")}
      </Panel>
      <Panel
        id="activity"
        title="Recent application status changes"
        description="The last 30 days."
        flush
      >
        {list(activity, "No status changes in the last 30 days.")}
      </Panel>
    </div>
  );
}
