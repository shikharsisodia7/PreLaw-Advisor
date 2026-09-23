import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { admissionsCycles, applications, lawSchools, userDeadlines } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import {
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
import { backWith, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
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
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function DeadlinesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/deadlines");
  const today = todayIn();
  const m = /^(\d{4})-(\d{2})$/.exec(sp.month ?? "");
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
  const grid = monthGrid(year, month);
  const byDate = new Map<string, typeof items>();
  for (const i of items) byDate.set(i.d.dueDate, [...(byDate.get(i.d.dueDate) ?? []), i]);
  const prev = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
  const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
  const upcoming = items.filter((i) => !i.d.completedAt && i.d.dueDate >= today);
  const self = `/deadlines${sp.month ? `?month=${sp.month}` : ""}`;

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
    backWith("/deadlines", res, "Deadline added.");
  }
  async function onToggle(fd: FormData) {
    "use server";
    backWith(self, await toggleDeadlineDone(str(fd, "id"), str(fd, "done") === "1"), "Updated.");
  }
  async function onDelete(fd: FormData) {
    "use server";
    backWith(self, await deleteDeadline(str(fd, "id")), "Deadline removed.");
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold">Deadlines</h1>
          <p className="text-fg-muted mt-1 text-sm">
            Dates are calendar days. When a school publishes only a date, no time is shown — confirm
            exact cut-off times on the school&rsquo;s site.
          </p>
        </div>
        {upcoming.length ? (
          // Plain anchor: a file download, not a client-side navigation.
          <a
            href="/api/deadlines/calendar"
            download
            className="border-border hover:bg-surface-muted inline-flex h-10 shrink-0 items-center rounded-lg border px-4 text-sm font-medium"
          >
            Export to calendar (.ics)
          </a>
        ) : null}
      </header>
      <FlashMessage sp={sp} />

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold">{monthLabel}</h2>
          <div className="flex gap-1">
            <Link
              href={`/deadlines?month=${prev}`}
              className="border-border hover:bg-surface-muted inline-flex h-9 w-9 items-center justify-center rounded-lg border"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href="/deadlines"
              className="border-border hover:bg-surface-muted inline-flex h-9 items-center rounded-lg border px-3 text-sm"
            >
              Today
            </Link>
            <Link
              href={`/deadlines?month=${next}`}
              className="border-border hover:bg-surface-muted inline-flex h-9 w-9 items-center justify-center rounded-lg border"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
        <table className="hidden w-full table-fixed border-collapse text-sm sm:table">
          <caption className="sr-only">Deadlines in {monthLabel}</caption>
          <thead>
            <tr>
              {WEEKDAYS.map((d) => (
                <th key={d} scope="col" className="text-fg-muted pb-2 text-xs font-medium">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((week, wi) => (
              <tr key={wi}>
                {week.map((day, di) => (
                  <td
                    key={di}
                    className={cn(
                      "border-border h-24 border p-1 align-top",
                      !day && "bg-surface-muted/40",
                      day === today && "bg-primary-soft/50",
                    )}
                  >
                    {day ? (
                      <>
                        <div
                          className={cn(
                            "text-xs",
                            day === today ? "text-primary-strong font-bold" : "text-fg-muted",
                          )}
                        >
                          {Number(day.slice(8))}
                        </div>
                        <ul className="mt-0.5 space-y-0.5">
                          {(byDate.get(day) ?? []).slice(0, 3).map((i) => (
                            <li
                              key={i.d.id}
                              className={cn(
                                "truncate rounded px-1 text-[11px]",
                                i.d.completedAt
                                  ? "bg-surface-muted text-fg-muted line-through"
                                  : "bg-info-soft text-info",
                              )}
                              title={`${i.d.title}${i.school ? ` — ${i.school}` : ""}`}
                            >
                              {i.d.title}
                            </li>
                          ))}
                          {(byDate.get(day)?.length ?? 0) > 3 ? (
                            <li className="text-fg-muted text-[11px]">
                              +{byDate.get(day)!.length - 3} more
                            </li>
                          ) : null}
                        </ul>
                      </>
                    ) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-fg-muted text-sm sm:hidden">
          The month grid is available on wider screens; your deadlines are listed below.
        </p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Card>
          <CardHeader title="All deadlines" description={`${upcoming.length} upcoming`} />
          {items.length ? (
            <ul className="divide-border divide-y">
              {items.map((i) => {
                const u = urgency(i.d.dueDate, today);
                return (
                  <li key={i.d.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                    <form action={onToggle}>
                      <input type="hidden" name="id" value={i.d.id} />
                      <input type="hidden" name="done" value={i.d.completedAt ? "0" : "1"} />
                      <button
                        className={cn(
                          "h-5 w-5 rounded border",
                          i.d.completedAt ? "border-success bg-success" : "border-border-strong",
                        )}
                        aria-label={
                          i.d.completedAt ? `Mark ${i.d.title} not done` : `Mark ${i.d.title} done`
                        }
                      >
                        {i.d.completedAt ? (
                          <span className="block text-center text-[11px] leading-5 text-white">
                            ✓
                          </span>
                        ) : null}
                      </button>
                    </form>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "font-medium",
                          i.d.completedAt && "text-fg-muted line-through",
                        )}
                      >
                        {i.d.title}{" "}
                        {i.d.source === "official" ? (
                          <Badge tone="info" className="ml-1">
                            Official
                          </Badge>
                        ) : null}
                      </p>
                      <p className="text-fg-muted text-xs">
                        {[i.school, humanize(i.d.kind)].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="num">
                        {formatDateOnly(i.d.dueDate, { short: true, withWeekday: true })}
                      </p>
                      <p className="text-fg-muted text-xs">
                        {formatDeadlineTime(i.d.dueTime, i.d.timeZone) ?? "No time published"}
                        {!i.d.completedAt ? (
                          <>
                            {" "}
                            ·{" "}
                            <span
                              className={
                                u === "past"
                                  ? "text-danger"
                                  : u === "today" || u === "this_week"
                                    ? "text-warning"
                                    : ""
                              }
                            >
                              {relativeLabel(i.d.dueDate, today)}
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <form action={onDelete}>
                      <input type="hidden" name="id" value={i.d.id} />
                      <button
                        className="text-fg-muted hover:text-danger rounded p-1"
                        aria-label={`Delete ${i.d.title}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="No deadlines yet">
              Add your own, or import verified official deadlines from an application workspace.
            </EmptyState>
          )}
        </Card>
        <Card>
          <CardHeader title="Add a deadline" as="h2" />
          <form action={onAdd} className="space-y-3">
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
            <div className="grid grid-cols-2 gap-2">
              <Field label="Date" htmlFor="dueDate" required>
                <Input id="dueDate" name="dueDate" type="date" required />
              </Field>
              <Field label="Time (optional)" htmlFor="dueTime">
                <Input id="dueTime" name="dueTime" type="time" />
              </Field>
            </div>
            <Field label="Time zone (if a time is set)" htmlFor="timeZone">
              <Input id="timeZone" name="timeZone" placeholder="e.g. ET" maxLength={60} />
            </Field>
            <Field label="Application" htmlFor="applicationId">
              <Select id="applicationId" name="applicationId" defaultValue="">
                <option value="">Not tied to an application</option>
                {apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.school} ({a.cycle})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Notes" htmlFor="notes">
              <Textarea id="notes" name="notes" maxLength={2000} className="min-h-14" />
            </Field>
            <SubmitButton className="w-full">Add deadline</SubmitButton>
          </form>
        </Card>
      </div>
    </div>
  );
}
