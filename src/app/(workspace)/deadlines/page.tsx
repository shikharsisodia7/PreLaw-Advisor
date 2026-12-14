import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Check, ChevronLeft, ChevronRight, Download, Trash2 } from "lucide-react";
import { admissionsCycles, applications, lawSchools, userDeadlines } from "@/db/schema";
import {
  CALENDAR_KINDS,
  entriesByDate,
  entriesInMonth,
  kindLabel,
  upcomingEntries,
  type CalendarEntry,
} from "@/lib/calendar";
import { withUserScope } from "@/lib/db/user-scope";
import {
  addDays,
  formatDateOnly,
  formatDeadlineTime,
  monthGrid,
  relativeLabel,
  todayIn,
  urgency,
} from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { humanize } from "@/lib/status";
import { deleteDeadline, saveDeadline, toggleDeadlineDone } from "@/server/actions/workspace";
import { calendarEntriesFor } from "@/server/calendar";
import { backWith, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { FilterTabs, StatGrid } from "@/components/workspace/filter-tabs";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Deadlines" };
export const dynamic = "force-dynamic";

const KINDS = [
  "regular",
  "priority",
  "early_decision",
  "early_decision_2",
  "final",
  "application_open",
  "scholarship",
  "financial_aid",
  "seat_deposit",
  "second_deposit",
  "other",
] as const;
const WEEKDAYS = [
  ["Sun", "Sunday"],
  ["Mon", "Monday"],
  ["Tue", "Tuesday"],
  ["Wed", "Wednesday"],
  ["Thu", "Thursday"],
  ["Fri", "Friday"],
  ["Sat", "Saturday"],
] as const;

/** How far ahead the list view shows dates other than deadlines. */
const OTHER_WINDOW = 60;

type Item = {
  d: typeof userDeadlines.$inferSelect;
  school: string | null;
};
type Action = (fd: FormData) => Promise<void>;

/** "YYYY-MM" for a year and month, with month overflow carried into the year. */
function ym(year: number, month: number) {
  const y = year + Math.floor((month - 1) / 12);
  const m = ((((month - 1) % 12) + 12) % 12) + 1;
  return `${y}-${String(m).padStart(2, "0")}`;
}

/** Text style for the relative due label in the wide-screen "Due" column. */
function dueLabelClass(u: ReturnType<typeof urgency>): string {
  if (u === "past") return "text-danger font-semibold";
  if (u === "today" || u === "this_week") return "text-warning font-semibold";
  return "text-fg-muted";
}

/** Chip style for one entry in a calendar cell. */
function calendarItemClass(e: CalendarEntry, today: string): string {
  if (e.done) return "border-border-strong bg-surface-muted text-fg-muted line-through";
  if (e.tentative) return "border-border-strong bg-surface text-fg-muted border-dashed";
  if (e.date < today) return "border-danger bg-danger-soft text-danger";
  return e.kind === "deadline" || e.kind === "deposit"
    ? "border-primary bg-primary-soft text-primary-strong"
    : "border-border-strong bg-surface text-fg";
}

/** Tooltip for a calendar chip: kind, title, and the school or organization. */
function calendarItemTitle(e: CalendarEntry): string {
  const detail = e.detail ? ` — ${e.detail}` : "";
  const time = e.timeLabel ? ` (${e.timeLabel})` : "";
  return `${kindLabel(e.kind)}: ${e.title}${detail}${time}`;
}

/** Heading above the month's deadline list. */
function monthListHeading(count: number, label: string): string {
  if (!count) return `Nothing due in ${label}`;
  const noun = count === 1 ? "deadline" : "deadlines";
  return `${count} ${noun} in ${label}`;
}

/** Month name for a YYYY-MM value, formatted at UTC noon of day 1 so no zone can shift it. */
function monthName(year: number, month: number) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1, 12)));
}

function DoneToggle({ item, action }: Readonly<{ item: Item; action: Action }>) {
  const done = !!item.d.completedAt;
  return (
    <form action={action}>
      <input type="hidden" name="id" value={item.d.id} />
      <input type="hidden" name="done" value={done ? "0" : "1"} />
      <button
        type="submit"
        className={cn(
          "flex h-6 w-6 items-center justify-center rounded border-2",
          done
            ? "border-success bg-success text-surface"
            : "border-border-strong hover:border-fg bg-surface",
        )}
        aria-label={done ? `Mark ${item.d.title} not done` : `Mark ${item.d.title} done`}
      >
        {done ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : null}
      </button>
    </form>
  );
}

function DeadlineTable({
  caption,
  items,
  today,
  onToggle,
  onDelete,
}: Readonly<{
  caption: string;
  items: Item[];
  today: string;
  onToggle: Action;
  onDelete: Action;
}>) {
  return (
    <DataTable
      caption={caption}
      captionHidden
      className="rounded-lg border max-sm:[&_table]:min-w-0"
    >
      <thead>
        <tr>
          <Th className="w-12">
            <span className="sr-only">Done</span>
          </Th>
          <Th>Deadline</Th>
          <Th className="hidden sm:table-cell">School</Th>
          <Th className="hidden sm:table-cell">Due</Th>
          <Th className="hidden sm:table-cell">Time</Th>
          <Th>
            <span className="sr-only">Remove</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {items.map((i) => {
          const done = !!i.d.completedAt;
          const u = urgency(i.d.dueDate, today);
          return (
            <tr key={i.d.id} className="hover:bg-surface-muted">
              <Td>
                <DoneToggle item={i} action={onToggle} />
              </Td>
              <Td className="sm:min-w-48">
                <span className={cn("font-semibold", done && "text-fg-muted line-through")}>
                  {i.d.title}
                </span>
                {done ? <span className="sr-only"> (done)</span> : null}
                {i.d.source === "official" ? (
                  <Badge tone="info" className="ml-2 align-middle">
                    Official
                  </Badge>
                ) : null}
                <span className="t-meta block">{humanize(i.d.kind)}</span>
                {/* Narrow screens: the date, school and time move under the title. */}
                <span className="mt-1 block text-sm sm:hidden">
                  <span className="num font-semibold">
                    {formatDateOnly(i.d.dueDate, { short: true, withWeekday: true })}
                  </span>
                  {formatDeadlineTime(i.d.dueTime, i.d.timeZone)
                    ? ` · ${formatDeadlineTime(i.d.dueTime, i.d.timeZone)}`
                    : ""}
                  {!done ? (
                    <span
                      className={cn(
                        "block text-xs",
                        u === "past" ? "text-danger font-semibold" : "text-fg-muted",
                      )}
                    >
                      {relativeLabel(i.d.dueDate, today)}
                    </span>
                  ) : null}
                  {i.school ? <span className="t-meta block">{i.school}</span> : null}
                </span>
                {i.d.notes ? (
                  <span className="text-fg-muted mt-0.5 line-clamp-2 block text-xs">
                    {i.d.notes}
                  </span>
                ) : null}
              </Td>
              <Td className="hidden min-w-32 sm:table-cell">
                {i.school ?? <span className="text-fg-muted">Not tied to a school</span>}
              </Td>
              <Td className="hidden whitespace-nowrap sm:table-cell">
                <span className="num font-semibold">
                  {formatDateOnly(i.d.dueDate, { short: true, withWeekday: true })}
                </span>
                {!done ? (
                  <span className={cn("block text-xs", dueLabelClass(u))}>
                    {relativeLabel(i.d.dueDate, today)}
                  </span>
                ) : (
                  <span className="text-fg-muted block text-xs">Done</span>
                )}
              </Td>
              <Td className="text-fg-muted hidden whitespace-nowrap sm:table-cell">
                {formatDeadlineTime(i.d.dueTime, i.d.timeZone) ?? "No time published"}
              </Td>
              <Td className="text-right">
                <form action={onDelete}>
                  <input type="hidden" name="id" value={i.d.id} />
                  <button
                    type="submit"
                    className="text-fg-muted hover:text-danger hover:bg-danger-soft rounded p-1.5"
                    aria-label={`Delete ${i.d.title}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </form>
              </Td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}

function MonthCalendar({
  grid,
  byDate,
  today,
  label,
}: Readonly<{
  grid: (string | null)[][];
  byDate: Map<string, CalendarEntry[]>;
  today: string;
  label: string;
}>) {
  return (
    <div className="border-border hidden overflow-hidden rounded-lg border sm:block">
      <table className="w-full table-fixed border-collapse text-sm">
        <caption className="sr-only">
          Calendar for {label}. Every date is also listed in the tables below.
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map(([short, long]) => (
              <th
                key={short}
                scope="col"
                className="border-border bg-surface-muted border-b px-2 py-2 text-left text-[0.8125rem] font-bold"
              >
                <abbr title={long} className="no-underline">
                  {short}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((week) => (
            // Every week row holds at least one date of the month.
            <tr key={week.find((d) => d !== null)}>
              {week.map((day, di) => {
                const list = day ? (byDate.get(day) ?? []) : [];
                return (
                  <td
                    key={WEEKDAYS[di]![0]}
                    className={cn(
                      "border-border h-28 border-r border-b p-1.5 align-top last:border-r-0",
                      !day && "bg-surface-muted",
                    )}
                  >
                    {day ? (
                      <>
                        <span
                          className={cn(
                            "num inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold",
                            day === today ? "bg-primary text-surface" : "text-fg-muted",
                          )}
                        >
                          {Number(day.slice(8))}
                          {day === today ? <span className="sr-only"> (today)</span> : null}
                        </span>
                        {list.length ? (
                          <ul className="mt-1 space-y-1">
                            {list.slice(0, 3).map((e) => (
                              <li key={e.key}>
                                <Link
                                  href={e.href}
                                  className={cn(
                                    "block truncate rounded border-l-[3px] px-1.5 py-0.5 text-xs leading-snug hover:underline",
                                    calendarItemClass(e, today),
                                  )}
                                  title={calendarItemTitle(e)}
                                >
                                  <span className="font-semibold">{kindLabel(e.kind)}:</span>{" "}
                                  {e.short}
                                  {e.done ? <span className="sr-only"> (done)</span> : null}
                                </Link>
                              </li>
                            ))}
                            {list.length > 3 ? (
                              <li className="text-fg-muted px-1 text-xs">
                                +{list.length - 3} more
                              </li>
                            ) : null}
                          </ul>
                        ) : null}
                      </>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MonthDeadlines({
  inMonth,
  label,
  today,
  onToggle,
  onDelete,
}: Readonly<{
  inMonth: Item[];
  label: string;
  today: string;
  onToggle: Action;
  onDelete: Action;
}>) {
  return (
    <div>
      <h3 className="mb-2 font-bold">{monthListHeading(inMonth.length, label)}</h3>
      {inMonth.length ? (
        <DeadlineTable
          caption={`Deadlines in ${label}`}
          items={inMonth}
          today={today}
          onToggle={onToggle}
          onDelete={onDelete}
        />
      ) : (
        <p className="text-fg-muted text-[0.9375rem]">
          Use the arrows to move between months, or add a deadline below.
        </p>
      )}
    </div>
  );
}

/** Dated records other than deadlines: checklist items, letters, appointments and more. */
function OtherDates({
  caption,
  items,
  today,
}: Readonly<{ caption: string; items: CalendarEntry[]; today: string }>) {
  return (
    <DataTable
      caption={caption}
      captionHidden
      className="rounded-lg border max-sm:[&_table]:min-w-0"
    >
      <thead>
        <tr>
          <Th>Date</Th>
          <Th>What</Th>
          <Th className="hidden sm:table-cell">Type</Th>
        </tr>
      </thead>
      <tbody>
        {items.map((e) => (
          <tr key={e.key} className="hover:bg-surface-muted">
            <Td className="whitespace-nowrap">
              <span className="num font-semibold">
                {formatDateOnly(e.date, { short: true, withWeekday: true })}
              </span>
              {e.done ? (
                <span className="text-fg-muted block text-xs">Done</span>
              ) : (
                <span
                  className={cn(
                    "block text-xs",
                    e.date < today ? "text-danger font-semibold" : "text-fg-muted",
                  )}
                >
                  {relativeLabel(e.date, today)}
                </span>
              )}
            </Td>
            <Td className="min-w-48">
              <Link
                href={e.href}
                className={cn(
                  "hover:text-primary font-semibold hover:underline",
                  e.done && "text-fg-muted line-through",
                )}
              >
                {e.title}
              </Link>
              <span className="t-meta block">
                {[e.detail, e.timeLabel].filter(Boolean).join(" · ")}
              </span>
              <span className="t-meta block sm:hidden">{kindLabel(e.kind)}</span>
            </Td>
            <Td className="hidden sm:table-cell">
              <Badge tone="neutral">{kindLabel(e.kind)}</Badge>
            </Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

function DeadlineLists({
  items,
  upcoming,
  overdue,
  done,
  others,
  today,
  onToggle,
  onDelete,
}: Readonly<{
  items: Item[];
  upcoming: Item[];
  overdue: Item[];
  done: Item[];
  others: CalendarEntry[];
  today: string;
  onToggle: Action;
  onDelete: Action;
}>) {
  const otherSection = others.length ? (
    <section aria-labelledby="other-h" className="space-y-3">
      <h2 id="other-h" className="t-h3">
        Other dates in the next {OTHER_WINDOW} days
      </h2>
      <p className="text-fg-muted text-[0.9375rem]">
        Checklist due dates, letters, deposits, saved opportunities, appointments and planned LSAT
        dates from your own records. An unconfirmed appointment is a request on the day you asked
        for; it is not booked until your advisor confirms a time. Edit each one where it lives.
      </p>
      <OtherDates caption="Other upcoming dates" items={others} today={today} />
    </section>
  ) : null;
  if (!items.length) {
    return (
      <div className="space-y-7">
        <EmptyState title="No deadlines yet">
          Add your own with the form below, or open an application record and import that
          school&rsquo;s verified official deadlines. They will appear here and on the month
          calendar.
        </EmptyState>
        {otherSection}
      </div>
    );
  }
  return (
    <div className="space-y-7">
      <section aria-labelledby="upcoming-h" className="space-y-3">
        <h2 id="upcoming-h" className="t-h3">
          Upcoming
        </h2>
        {upcoming.length ? (
          <DeadlineTable
            caption="Upcoming deadlines"
            items={upcoming}
            today={today}
            onToggle={onToggle}
            onDelete={onDelete}
          />
        ) : (
          <p className="text-fg-muted text-[0.9375rem]">
            Nothing upcoming. Add the next date you are working toward below.
          </p>
        )}
      </section>
      {overdue.length ? (
        <section aria-labelledby="overdue-h" className="space-y-3">
          <h2 id="overdue-h" className="t-h3">
            Past and not marked done
          </h2>
          <DeadlineTable
            caption="Past deadlines not marked done"
            items={overdue}
            today={today}
            onToggle={onToggle}
            onDelete={onDelete}
          />
        </section>
      ) : null}
      {done.length ? (
        <details className="group">
          <summary className="t-h3 cursor-pointer">Done ({done.length})</summary>
          <div className="mt-3">
            <DeadlineTable
              caption="Deadlines marked done"
              items={done}
              today={today}
              onToggle={onToggle}
              onDelete={onDelete}
            />
          </div>
        </details>
      ) : null}
      {otherSection}
    </div>
  );
}

export default async function DeadlinesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/deadlines");
  const today = todayIn();
  const m = /^(\d{4})-(\d{2})$/.exec(sp.month ?? "");
  // `?month=` alone (older links) also opens the calendar.
  const calendar = sp.view === "calendar" || (!sp.view && !!m);
  const year = m ? Number(m[1]) : Number(today.slice(0, 4));
  const month = m ? Math.min(12, Math.max(1, Number(m[2]))) : Number(today.slice(5, 7));
  const { items, apps } = await withUserScope(user.id, async (tx) => ({
    items: await tx
      .select({ d: userDeadlines, school: lawSchools.name })
      .from(userDeadlines)
      .leftJoin(lawSchools, eq(lawSchools.id, userDeadlines.lawSchoolId))
      .orderBy(asc(userDeadlines.dueDate)),
    apps: await tx
      .select({ id: applications.id, school: lawSchools.name, cycle: admissionsCycles.label })
      .from(applications)
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
      .innerJoin(admissionsCycles, eq(admissionsCycles.id, applications.cycleId))
      .orderBy(asc(lawSchools.name)),
  }));

  const entries = await calendarEntriesFor(user.id);
  const thisMonth = ym(year, month);
  const calHref = (v: string) => `/deadlines?view=calendar&month=${v}`;
  const self = calendar ? calHref(thisMonth) : "/deadlines";

  const upcoming = items.filter((i) => !i.d.completedAt && i.d.dueDate >= today);
  const overdue = items.filter((i) => !i.d.completedAt && i.d.dueDate < today);
  const done = items.filter((i) => i.d.completedAt);
  const soon = upcoming.filter((i) => urgency(i.d.dueDate, today) !== "later").length;

  async function onAdd(fd: FormData) {
    "use server";
    const res = await saveDeadline({
      title: str(fd, "title"),
      kind: str(fd, "kind") as (typeof KINDS)[number],
      dueDate: str(fd, "dueDate"),
      dueTime: str(fd, "dueTime"),
      timeZone: str(fd, "timeZone"),
      applicationId: str(fd, "applicationId") || null,
      notes: str(fd, "notes"),
    });
    backWith(self, res, "Deadline added.");
  }
  async function onToggle(fd: FormData) {
    "use server";
    backWith(self, await toggleDeadlineDone(str(fd, "id"), str(fd, "done") === "1"), "Updated.");
  }
  async function onDelete(fd: FormData) {
    "use server";
    backWith(self, await deleteDeadline(str(fd, "id")), "Deadline removed.");
  }

  // Calendar data: compare date-only strings; never parse them into Date for display.
  const grid = monthGrid(year, month);
  const byDate = entriesByDate(entries);
  const inMonth = items.filter((i) => i.d.dueDate.startsWith(`${thisMonth}-`));
  const othersInMonth = entriesInMonth(entries, thisMonth).filter((e) => e.kind !== "deadline");
  const othersUpcoming = upcomingEntries(entries, today, addDays(today, OTHER_WINDOW)).filter(
    (e) => e.kind !== "deadline",
  );
  const exportable = entries.some((e) => !e.done);
  const label = monthName(year, month);

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="My Applications"
        title="Deadlines & calendar"
        description="Your deadlines plus every other dated record in your workspace. Dates are calendar days. When a school publishes only a date, no time is shown, so confirm exact cut-off times on the school's own site."
        actions={
          exportable ? (
            // Plain anchor: a file download, not a client-side navigation.
            <a href="/api/deadlines/calendar" download className={buttonClass("secondary", "md")}>
              <Download className="h-4 w-4" aria-hidden />
              Export to calendar (.ics)
            </a>
          ) : null
        }
      />
      <FlashMessage sp={sp} />

      {items.length ? (
        <StatGrid
          items={[
            { label: "Upcoming", value: upcoming.length },
            { label: "Within 30 days", value: soon },
            { label: "Past, not done", value: overdue.length },
            { label: "Done", value: done.length },
          ]}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          label="Deadline views"
          items={[
            { href: "/deadlines", label: "List", current: !calendar },
            { href: calHref(thisMonth), label: "Month calendar", current: calendar },
          ]}
        />
        {calendar ? (
          <div className="flex items-center gap-2">
            <Link
              href={calHref(ym(year, month - 1))}
              className={buttonClass("secondary", "sm", "w-8 px-0!")}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Link>
            <Link href={calHref(today.slice(0, 7))} className={buttonClass("secondary", "sm")}>
              Today
            </Link>
            <Link
              href={calHref(ym(year, month + 1))}
              className={buttonClass("secondary", "sm", "w-8 px-0!")}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        ) : null}
      </div>

      {calendar ? (
        <section aria-labelledby="month-h" className="space-y-4">
          <h2 id="month-h" className="t-h3">
            {label}
          </h2>
          <MonthCalendar grid={grid} byDate={byDate} today={today} label={label} />
          <p className="t-meta hidden sm:block">
            {CALENDAR_KINDS.map((k) => `${k.label}: ${k.description}`).join(" · ")}
          </p>

          <MonthDeadlines
            inMonth={inMonth}
            label={label}
            today={today}
            onToggle={onToggle}
            onDelete={onDelete}
          />
          <div>
            <h3 className="mb-2 font-bold">
              {othersInMonth.length ? `Other dates in ${label}` : `No other dates in ${label}`}
            </h3>
            {othersInMonth.length ? (
              <OtherDates caption={`Other dates in ${label}`} items={othersInMonth} today={today} />
            ) : null}
          </div>
        </section>
      ) : (
        <DeadlineLists
          items={items}
          upcoming={upcoming}
          overdue={overdue}
          done={done}
          others={othersUpcoming}
          today={today}
          onToggle={onToggle}
          onDelete={onDelete}
        />
      )}
      {exportable ? (
        <p className="t-meta">
          The .ics export is a one-time copy of every open date above for any calendar app. It does
          not stay in sync; export again after you make changes.
        </p>
      ) : null}

      <Panel
        id="add-deadline"
        title="Add a deadline"
        description="Fields marked with an asterisk are required. Leave the time empty when the school publishes only a date."
      >
        <form action={onAdd} className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <Field label="Title" htmlFor="title" required>
            <Input id="title" name="title" required maxLength={200} />
          </Field>
          <Field label="Type" htmlFor="kind">
            <Select id="kind" name="kind" defaultValue="other">
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {humanize(k)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date" htmlFor="dueDate" required>
            <Input id="dueDate" name="dueDate" type="date" required />
          </Field>
          <div className="grid grid-cols-2 gap-x-4">
            <Field label="Time (optional)" htmlFor="dueTime">
              <Input id="dueTime" name="dueTime" type="time" />
            </Field>
            <Field label="Time zone" htmlFor="timeZone" hint="If a time is set">
              <Input id="timeZone" name="timeZone" placeholder="e.g. ET" maxLength={60} />
            </Field>
          </div>
          <Field label="Application" htmlFor="applicationId" className="sm:col-span-2">
            <Select id="applicationId" name="applicationId" defaultValue="">
              <option value="">Not tied to an application</option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.school} ({a.cycle})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
            <Textarea id="notes" name="notes" maxLength={2000} className="min-h-16" />
          </Field>
          <div className="border-border border-t pt-4 sm:col-span-2">
            <SubmitButton>Add deadline</SubmitButton>
          </div>
        </form>
      </Panel>
    </div>
  );
}
