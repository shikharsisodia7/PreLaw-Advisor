import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { cn } from "@/lib/cn";
import {
  addDays,
  addMonths,
  isIsoDate,
  longMonthYear,
  monthDay,
  monthEnd,
  monthGridMonday,
  monthStart,
  shortDate,
  weekDates,
  weekStart,
} from "@/lib/lsat/dates";
import { minutesLabel, one, qs, sessionFromForm } from "@/lib/lsat/form";
import { goalStreak, sessionConsistency } from "@/lib/lsat/study";
import {
  SECTION_LABELS,
  SECTION_SHORT,
  SECTION_TYPES,
  SESSION_STATUS_LABELS,
  STUDY_ACTIVITY_LABELS,
} from "@/lib/lsat/taxonomy";
import { STUDY_ACTIVITIES } from "@/db/schema";
import {
  completeSession,
  deletePlan,
  deleteSession,
  rescheduleSession,
  savePlan,
  saveSession,
  setPlanStatus,
  setSessionStatus,
} from "@/server/actions/lsat";
import { backWith, str } from "@/server/forms";
import {
  loadAllSessions,
  loadAttempts,
  loadStudy,
  loadTarget,
  type PlanRow,
  type SessionRow,
} from "@/server/lsat";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { KeyFigure, KeyFigures, SessionBadge } from "@/components/lsat/bits";
import { ProgressBar } from "@/components/ui/panel";
import { attemptOptionLabel } from "@/components/lsat/journal-fields";

export const metadata: Metadata = { title: "LSAT study plan" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

/** The later of two YYYY-MM-DD dates (they sort as text). */
function laterDate(a: string, b: string): string {
  if (a < b) return b;
  return a;
}

function back(fd: FormData) {
  const r = str(fd, "return");
  return r.startsWith("/lsat/study") ? r : "/lsat/study";
}

async function onAddSession(fd: FormData) {
  "use server";
  backWith(back(fd), await saveSession(sessionFromForm(fd)), "Session added.");
}
async function onEditSession(fd: FormData) {
  "use server";
  backWith(back(fd), await saveSession(sessionFromForm(fd, str(fd, "id"))), "Session updated.");
}
async function onComplete(fd: FormData) {
  "use server";
  backWith(
    back(fd),
    await completeSession({ id: str(fd, "id"), actualMinutes: str(fd, "actualMinutes") }),
    "Session marked complete.",
  );
}
async function onStatus(fd: FormData) {
  "use server";
  const status = str(fd, "status") as "missed" | "skipped" | "planned";
  backWith(
    back(fd),
    await setSessionStatus({ id: str(fd, "id"), status }),
    status === "planned" ? "Session set back to planned." : `Session marked ${status}.`,
  );
}
async function onReschedule(fd: FormData) {
  "use server";
  backWith(
    back(fd),
    await rescheduleSession({ id: str(fd, "id"), newDate: str(fd, "newDate") }),
    "Session rescheduled. The original is kept as rescheduled.",
  );
}
async function onDeleteSession(fd: FormData) {
  "use server";
  backWith(back(fd), await deleteSession(str(fd, "id")), "Session deleted.");
}
async function onSavePlan(fd: FormData) {
  "use server";
  backWith(
    back(fd),
    await savePlan({
      id: str(fd, "id") || undefined,
      name: str(fd, "name"),
      startsOn: str(fd, "startsOn"),
      endsOn: str(fd, "endsOn"),
      weeklyMinutesGoal: str(fd, "weeklyMinutesGoal"),
      notes: str(fd, "notes"),
    }),
    "Plan saved.",
  );
}
async function onPlanStatus(fd: FormData) {
  "use server";
  const status = str(fd, "status") === "archived" ? "archived" : "active";
  backWith(
    back(fd),
    await setPlanStatus({ id: str(fd, "id"), status }),
    status === "archived" ? "Plan archived." : "Plan reactivated.",
  );
}
async function onDeletePlan(fd: FormData) {
  "use server";
  backWith(back(fd), await deletePlan(str(fd, "id")), "Plan deleted. Its sessions were kept.");
}

function Hidden({ id, ret }: Readonly<{ id: string; ret: string }>) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return" value={ret} />
    </>
  );
}

function sessionTitle(s: SessionRow) {
  const section = s.sectionType ? ` (${SECTION_SHORT[s.sectionType]})` : "";
  return `${STUDY_ACTIVITY_LABELS[s.activity]}${section}`;
}

function SessionFields({
  s,
  prefix,
  plans,
  attempts,
  defaultDate,
}: Readonly<{
  s?: SessionRow;
  prefix: string;
  plans: PlanRow[];
  attempts: Awaited<ReturnType<typeof loadAttempts>>;
  defaultDate: string;
}>) {
  const id = (k: string) => `${prefix}-${k}`;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Date" htmlFor={id("date")} required>
        <Input
          id={id("date")}
          name="scheduledOn"
          type="date"
          required
          defaultValue={s?.scheduledOn ?? defaultDate}
        />
      </Field>
      <Field label="Activity" htmlFor={id("activity")} required>
        <Select
          id={id("activity")}
          name="activity"
          defaultValue={s?.activity ?? "section_practice"}
        >
          {STUDY_ACTIVITIES.map((a) => (
            <option key={a} value={a}>
              {STUDY_ACTIVITY_LABELS[a]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Section focus" htmlFor={id("section")}>
        <Select id={id("section")} name="sectionType" defaultValue={s?.sectionType ?? ""}>
          <option value="">None</option>
          {SECTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {SECTION_LABELS[t]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Planned minutes" htmlFor={id("min")}>
        <Input
          id={id("min")}
          name="plannedMinutes"
          type="number"
          min={0}
          max={960}
          defaultValue={s?.plannedMinutes ?? 60}
        />
      </Field>
      <Field label="Plan" htmlFor={id("plan")}>
        <Select
          id={id("plan")}
          name="planId"
          defaultValue={s?.planId ?? plans.find((p) => p.status === "active")?.id ?? ""}
        >
          <option value="">No plan</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.status === "archived" ? " (archived)" : ""}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Linked attempt"
        htmlFor={id("attempt")}
        hint="For a practice test you recorded."
      >
        <Select id={id("attempt")} name="testScoreId" defaultValue={s?.testScoreId ?? ""}>
          <option value="">None</option>
          {[...attempts].reverse().map((a) => (
            <option key={a.id} value={a.id}>
              {attemptOptionLabel(a)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Notes" htmlFor={id("notes")} className="sm:col-span-2">
        <Textarea
          id={id("notes")}
          name="notes"
          maxLength={2000}
          className="min-h-10"
          defaultValue={s?.notes ?? ""}
        />
      </Field>
    </div>
  );
}

type View = "week" | "month";
type Consistency = ReturnType<typeof sessionConsistency>;
type Streak = NonNullable<ReturnType<typeof goalStreak>>;

function studyPeriod(view: View, anchor: string) {
  if (view === "week") {
    const from = weekStart(anchor);
    const to = addDays(from, 6);
    return {
      from,
      to,
      periodFrom: from,
      periodTo: to,
      prev: addDays(from, -7),
      next: addDays(from, 7),
      periodLabel: `Week of ${shortDate(from)}`,
    };
  }
  return {
    from: weekStart(monthStart(anchor)),
    to: addDays(weekStart(monthEnd(anchor)), 6),
    periodFrom: monthStart(anchor),
    periodTo: monthEnd(anchor),
    prev: addMonths(anchor, -1),
    next: addMonths(anchor, 1),
    periodLabel: longMonthYear(anchor),
  };
}

function groupByDay(visible: SessionRow[]) {
  const byDay = new Map<string, SessionRow[]>();
  for (const s of visible) byDay.set(s.scheduledOn, [...(byDay.get(s.scheduledOn) ?? []), s]);
  return byDay;
}

function countByPlan(sessions: SessionRow[]) {
  const sessionCount = new Map<string, number>();
  for (const s of sessions)
    if (s.planId) sessionCount.set(s.planId, (sessionCount.get(s.planId) ?? 0) + 1);
  return sessionCount;
}

function goalSourceLabel(
  activePlan: PlanRow | undefined,
  target: Awaited<ReturnType<typeof loadTarget>>,
): string | null {
  if (activePlan?.weeklyMinutesGoal) return `the “${activePlan.name}” plan`;
  return target?.weeklyHours ? "your target's weekly hours" : null;
}

function streakNote(streak: Streak) {
  const current = streak.includesCurrentWeek ? ", including this week" : "";
  return `In a row${current}`;
}

function goalMetLabel(met: boolean, isCurrentWeek: boolean) {
  if (met) return "Yes";
  return isCurrentWeek ? "Not yet" : "No";
}

export default async function StudyPage({ searchParams }: Readonly<{ searchParams: Promise<SP> }>) {
  const sp = await searchParams;
  const user = await requireUser("/lsat/study");
  const today = todayIn();
  const view = one(sp.view) === "month" ? "month" : "week";
  const anchor = isIsoDate(one(sp.date)) ? one(sp.date)! : today;
  const { from, to, periodFrom, periodTo, prev, next, periodLabel } = studyPeriod(view, anchor);
  const ret = `/lsat/study${qs({ view: view === "month" ? "month" : null, date: anchor === today ? null : anchor })}`;

  const [{ plans }, sessions, attempts, target] = await Promise.all([
    loadStudy(user.id, { from, to }),
    loadAllSessions(user.id),
    loadAttempts(user.id),
    loadTarget(user.id),
  ]);
  const visible = sessions.filter((s) => s.scheduledOn >= from && s.scheduledOn <= to);
  const inPeriod = visible.filter((s) => s.scheduledOn >= periodFrom && s.scheduledOn <= periodTo);
  const overdue = sessions.filter(
    (s) =>
      s.status === "planned" &&
      s.scheduledOn < today &&
      !(s.scheduledOn >= periodFrom && s.scheduledOn <= periodTo),
  );
  const byDay = groupByDay(visible);
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const movedTo = new Map(
    sessions.filter((s) => s.rescheduledFromId).map((s) => [s.rescheduledFromId!, s]),
  );
  const planName = new Map(plans.map((p) => [p.id, p.name]));

  const activePlan = plans.find((p) => p.status === "active" && p.weeklyMinutesGoal);
  const goal =
    activePlan?.weeklyMinutesGoal ??
    (target?.weeklyHours ? Math.round(target.weeklyHours * 60) : null);
  const goalSource = goalSourceLabel(activePlan, target);
  const consistency = sessionConsistency(sessions, today);
  const periodConsistency = sessionConsistency(sessions, today, { from: periodFrom, to: periodTo });
  const streak = goal ? goalStreak(sessions, goal, today, 8) : null;
  const weekMinutes = streak?.weeks.find((w) => w.week === weekStart(today))?.minutes ?? 0;
  const sessionCount = countByPlan(sessions);

  const ctx: ItemCtx = { movedTo, byId, planName, ret, today, plans, attempts };

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="LSAT Center"
        title="Study plan"
        description="Plan sessions, record what you did and keep an honest record of your routine."
        actions={<ButtonLink href="#add-session">Add a session</ButtonLink>}
      />
      <FlashMessage sp={sp} />

      <ConsistencySection
        view={view}
        consistency={consistency}
        periodConsistency={periodConsistency}
        inPeriodCount={inPeriod.length}
        streak={streak}
        goal={goal}
        goalSource={goalSource}
        weekMinutes={weekMinutes}
        today={today}
      />

      <CalendarSection
        view={view}
        anchor={anchor}
        today={today}
        from={from}
        prev={prev}
        next={next}
        periodLabel={periodLabel}
        byDay={byDay}
      />

      <WorkspaceSection
        id="agenda"
        title={view === "week" ? "Sessions this week" : "Sessions this month"}
        description="Record each session as completed, missed or skipped, or move it to another date."
      >
        {inPeriod.length ? (
          <ul className="divide-border border-border divide-y rounded-lg border px-4 sm:px-5">
            {inPeriod.map((s) => (
              <SessionItem key={s.id} s={s} ctx={ctx} />
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No sessions in this period"
            action={<ButtonLink href="#add-session">Add a session</ButtonLink>}
          />
        )}
      </WorkspaceSection>

      {overdue.length ? (
        <WorkspaceSection
          id="overdue"
          title="Earlier sessions still marked as planned"
          description="Record what happened so your consistency numbers stay accurate."
        >
          <ul className="divide-border border-warning/40 divide-y rounded-lg border px-4 sm:px-5">
            {overdue.slice(0, 20).map((s) => (
              <SessionItem key={s.id} s={s} ctx={ctx} />
            ))}
          </ul>
        </WorkspaceSection>
      ) : null}

      <WorkspaceSection id="add-session" title="Add a session">
        <form
          action={onAddSession}
          className="bg-surface-muted border-border space-y-3 rounded-lg border p-4 sm:p-5"
        >
          <input type="hidden" name="return" value={ret} />
          <SessionFields
            prefix="new-session"
            plans={plans}
            attempts={attempts}
            defaultDate={
              anchor >= periodFrom && anchor <= periodTo && anchor >= today ? anchor : today
            }
          />
          <SubmitButton>Add session</SubmitButton>
        </form>
      </WorkspaceSection>

      <PlansSection plans={plans} ret={ret} today={today} sessionCount={sessionCount} />
    </div>
  );
}

function ConsistencySection({
  view,
  consistency,
  periodConsistency,
  inPeriodCount,
  streak,
  goal,
  goalSource,
  weekMinutes,
  today,
}: Readonly<{
  view: View;
  consistency: Consistency;
  periodConsistency: Consistency;
  inPeriodCount: number;
  streak: Streak | null;
  goal: number | null;
  goalSource: string | null;
  weekMinutes: number;
  today: string;
}>) {
  return (
    <WorkspaceSection
      id="consistency"
      title="Consistency"
      description="Sessions whose date has arrived, not counting ones you moved to another date."
    >
      <KeyFigures label="Study consistency">
        <KeyFigure
          label="Completed, all time"
          value={`${consistency.completed} of ${consistency.due}`}
          sub={
            consistency.completionRate === null
              ? "Nothing due yet"
              : `${Math.round(consistency.completionRate)}% of sessions due`
          }
        />
        <KeyFigure
          label={view === "week" ? "This week shown" : "This month shown"}
          value={`${periodConsistency.completed} of ${periodConsistency.due}`}
          sub={`${inPeriodCount} session${inPeriodCount === 1 ? "" : "s"} in the period`}
        />
        <KeyFigure
          label="Missed or skipped"
          value={consistency.missed + consistency.skipped}
          sub={`${consistency.overdue} planned, past date`}
        />
        <KeyFigure
          label="Weeks meeting goal"
          value={streak ? streak.streak : null}
          sub={streak ? streakNote(streak) : "Set a weekly goal on a plan or your target"}
        />
      </KeyFigures>
      {goal ? (
        <div className="bg-surface-muted border-border mt-5 rounded-lg border px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="font-semibold">Weekly goal: {minutesLabel(goal)}</p>
            <p className="num text-[0.9375rem]">
              <span className="font-bold">{minutesLabel(weekMinutes)}</span>
              <span className="text-fg-muted"> recorded this week</span>
            </p>
          </div>
          <ProgressBar
            className="mt-2"
            value={(weekMinutes / goal) * 100}
            label="Study minutes this week against your weekly goal"
            tone={weekMinutes >= goal ? "success" : "primary"}
          />
          <p className="t-meta mt-1.5">
            Goal from {goalSource}. Counted from minutes recorded on completed sessions.
          </p>
        </div>
      ) : null}
      {streak ? (
        <details className="mt-4 text-sm">
          <summary className="text-primary cursor-pointer font-semibold">
            Minutes recorded in the last 8 weeks
          </summary>
          <div className="mt-2">
            <DataTable caption="Recorded minutes in the last 8 weeks against the weekly goal">
              <thead>
                <tr>
                  <Th>Week of</Th>
                  <Th className="text-right">Minutes recorded</Th>
                  <Th>Goal met</Th>
                </tr>
              </thead>
              <tbody>
                {streak.weeks.map((w) => (
                  <tr key={w.week}>
                    <Td>
                      {shortDate(w.week)}
                      {w.week === weekStart(today) ? (
                        <span className="text-fg-muted"> (this week)</span>
                      ) : null}
                    </Td>
                    <TdNum>{w.minutes}</TdNum>
                    <Td>{goalMetLabel(w.met, w.week === weekStart(today))}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        </details>
      ) : null}
      <p className="text-fg-muted mt-3 text-xs">
        These numbers describe your routine. Study time alone does not guarantee a higher score.
      </p>
    </WorkspaceSection>
  );
}

function WeekGrid({
  from,
  today,
  byDay,
}: Readonly<{ from: string; today: string; byDay: Map<string, SessionRow[]> }>) {
  return (
    <ol className="border-border grid gap-px overflow-hidden rounded-md border bg-[var(--border)] sm:grid-cols-7">
      {weekDates(from).map((d) => {
        const items = byDay.get(d) ?? [];
        return (
          <li key={d} className={cn("bg-surface min-h-28 p-2", d === today && "bg-primary-soft")}>
            <p className="text-xs font-bold">
              {shortDate(d).split(",")[0]}
              {d === today ? <span className="text-primary"> · Today</span> : null}
            </p>
            {items.length ? (
              <ul className="mt-1.5 space-y-1">
                {items.map((s) => (
                  <li key={s.id} className="border-border rounded-sm border-l-2 pl-1.5 text-xs">
                    <span
                      className={cn("font-medium", s.status === "rescheduled" && "line-through")}
                    >
                      {sessionTitle(s)}
                    </span>
                    <span className="text-fg-muted block">
                      {SESSION_STATUS_LABELS[s.status]} ·{" "}
                      {minutesLabel(
                        s.status === "completed"
                          ? (s.actualMinutes ?? s.plannedMinutes)
                          : s.plannedMinutes,
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted mt-1.5 text-xs">Nothing planned</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function MonthGrid({
  anchor,
  today,
  byDay,
}: Readonly<{ anchor: string; today: string; byDay: Map<string, SessionRow[]> }>) {
  return (
    <div className="overflow-x-auto">
      <table className="border-border w-full min-w-[42rem] table-fixed border-collapse border text-left text-xs">
        <caption className="sr-only">Study sessions in {longMonthYear(anchor)}</caption>
        <thead>
          <tr>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <th
                key={d}
                scope="col"
                className="border-border bg-surface-muted text-fg-muted border px-2 py-1.5 font-bold uppercase"
              >
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGridMonday(anchor).map((week) => (
            <tr key={week[0]!.date}>
              {week.map((c) => {
                const items = byDay.get(c.date) ?? [];
                return (
                  <td
                    key={c.date}
                    className={cn(
                      "border-border h-20 border p-1.5 align-top",
                      !c.inMonth && "bg-surface-muted text-fg-muted",
                      c.date === today && "bg-primary-soft",
                    )}
                  >
                    <span className="font-bold">
                      {Number(c.date.slice(8))}
                      <span className="sr-only"> {monthDay(c.date)}</span>
                    </span>
                    {items.map((s) => (
                      <span
                        key={s.id}
                        className={cn(
                          "mt-0.5 block truncate",
                          s.status === "rescheduled" && "line-through",
                        )}
                        title={`${sessionTitle(s)}: ${SESSION_STATUS_LABELS[s.status]}`}
                      >
                        {s.sectionType ? `${SECTION_SHORT[s.sectionType]} ` : ""}
                        {STUDY_ACTIVITY_LABELS[s.activity]}
                        <span className="text-fg-muted"> · {SESSION_STATUS_LABELS[s.status]}</span>
                      </span>
                    ))}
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

function CalendarSection({
  view,
  anchor,
  today,
  from,
  prev,
  next,
  periodLabel,
  byDay,
}: Readonly<{
  view: View;
  anchor: string;
  today: string;
  from: string;
  prev: string;
  next: string;
  periodLabel: string;
  byDay: Map<string, SessionRow[]>;
}>) {
  const nav = (date: string, v = view) =>
    `/lsat/study${qs({ view: v === "month" ? "month" : null, date })}`;
  return (
    <WorkspaceSection id="calendar" title="Calendar" description={periodLabel}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Calendar view" className="flex gap-1.5">
          {(["week", "month"] as const).map((v) => (
            <Link
              key={v}
              href={nav(anchor === today ? "" : anchor, v)}
              aria-current={view === v ? "true" : undefined}
              className="border-border-strong bg-surface hover:border-fg aria-[current=true]:border-primary aria-[current=true]:bg-primary aria-[current=true]:text-on-primary rounded-full border px-3.5 py-1.5 text-xs font-semibold"
            >
              {v === "week" ? "Week" : "Month"}
            </Link>
          ))}
        </nav>
        <nav aria-label="Change period" className="flex gap-1.5">
          <Link href={nav(prev)} className={buttonClass("secondary", "sm")}>
            <span aria-hidden>←</span> Previous<span className="sr-only"> {view}</span>
          </Link>
          <Link href={nav("")} className={buttonClass("ghost", "sm")}>
            Today
          </Link>
          <Link href={nav(next)} className={buttonClass("secondary", "sm")}>
            Next<span className="sr-only"> {view}</span> <span aria-hidden>→</span>
          </Link>
        </nav>
      </div>

      {view === "week" ? (
        <WeekGrid from={from} today={today} byDay={byDay} />
      ) : (
        <MonthGrid anchor={anchor} today={today} byDay={byDay} />
      )}
    </WorkspaceSection>
  );
}

function PlanItem({
  p,
  ret,
  today,
  sessionCount,
}: Readonly<{ p: PlanRow; ret: string; today: string; sessionCount: number }>) {
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            {p.name}{" "}
            {p.status === "archived" ? (
              <span className="text-fg-muted text-sm font-normal">(archived)</span>
            ) : null}
          </p>
          <p className="text-fg-muted text-sm">
            {shortDate(p.startsOn)} to {p.endsOn ? shortDate(p.endsOn) : "no end date"} · goal{" "}
            {p.weeklyMinutesGoal === null
              ? "not set"
              : `${minutesLabel(p.weeklyMinutesGoal)} a week`}{" "}
            · {sessionCount} sessions
          </p>
          {p.notes ? <p className="mt-1 text-sm whitespace-pre-wrap">{p.notes}</p> : null}
        </div>
        <div className="flex gap-2">
          <form action={onPlanStatus}>
            <Hidden id={p.id} ret={ret} />
            <input
              type="hidden"
              name="status"
              value={p.status === "active" ? "archived" : "active"}
            />
            <SubmitButton variant="secondary" size="sm">
              {p.status === "active" ? "Archive" : "Reactivate"}
            </SubmitButton>
          </form>
          <form action={onDeletePlan}>
            <Hidden id={p.id} ret={ret} />
            <ConfirmSubmit
              variant="ghost"
              message={`Delete the plan “${p.name}”? Its sessions are kept.`}
            >
              Delete
            </ConfirmSubmit>
          </form>
        </div>
      </div>
      <details className="mt-2">
        <summary className="text-primary cursor-pointer text-sm font-semibold">Edit plan</summary>
        <PlanForm p={p} ret={ret} today={today} />
      </details>
    </li>
  );
}

function PlansSection({
  plans,
  ret,
  today,
  sessionCount,
}: Readonly<{ plans: PlanRow[]; ret: string; today: string; sessionCount: Map<string, number> }>) {
  return (
    <WorkspaceSection
      id="plans"
      title="Study plans"
      description="Group sessions under a plan and set a weekly goal in minutes."
    >
      {plans.length ? (
        <ul className="divide-border border-border divide-y border-y">
          {plans.map((p) => (
            <PlanItem
              key={p.id}
              p={p}
              ret={ret}
              today={today}
              sessionCount={sessionCount.get(p.id) ?? 0}
            />
          ))}
        </ul>
      ) : (
        <p className="text-fg-muted text-sm">No plans yet. Sessions work without a plan too.</p>
      )}
      <div className="bg-surface-muted border-border mt-6 rounded-lg border p-4 sm:p-5">
        <h3 className="font-sans text-sm font-bold">New plan</h3>
        <PlanForm ret={ret} today={today} />
      </div>
    </WorkspaceSection>
  );
}

type ItemCtx = {
  movedTo: Map<string, SessionRow>;
  byId: Map<string, SessionRow>;
  planName: Map<string, string>;
  ret: string;
  today: string;
  plans: PlanRow[];
  attempts: Awaited<ReturnType<typeof loadAttempts>>;
};

function SessionItem({ s, ctx }: Readonly<{ s: SessionRow; ctx: ItemCtx }>) {
  const { movedTo, byId, planName, ret, today, plans, attempts } = ctx;
  const moved = movedTo.get(s.id);
  const origin = s.rescheduledFromId ? byId.get(s.rescheduledFromId) : undefined;
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">
            {sessionTitle(s)}
            <span className="text-fg-muted font-normal"> · {shortDate(s.scheduledOn)}</span>
          </p>
          <p className="text-fg-muted text-sm">
            Planned {minutesLabel(s.plannedMinutes)}
            {recordedNote(s)}
            {s.planId ? ` · ${planName.get(s.planId) ?? "Plan"}` : ""}
            {origin ? ` · moved from ${shortDate(origin.scheduledOn)}` : ""}
            {moved ? ` · moved to ${shortDate(moved.scheduledOn)}` : ""}
          </p>
          {s.notes ? <p className="mt-1 text-sm whitespace-pre-wrap">{s.notes}</p> : null}
        </div>
        <SessionBadge status={s.status} />
      </div>
      <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2">
        <SessionActions s={s} ret={ret} today={today} />
        <form action={onDeleteSession} className="ml-auto">
          <Hidden id={s.id} ret={ret} />
          <ConfirmSubmit variant="ghost" message="Delete this study session?">
            Delete
          </ConfirmSubmit>
        </form>
      </div>
      {s.status !== "rescheduled" ? (
        <details className="mt-2">
          <summary className="text-primary cursor-pointer text-sm font-semibold">
            Edit session
          </summary>
          <form action={onEditSession} className="mt-3 space-y-3">
            <Hidden id={s.id} ret={ret} />
            <SessionFields
              s={s}
              prefix={`es-${s.id}`}
              plans={plans}
              attempts={attempts}
              defaultDate={today}
            />
            <SubmitButton variant="secondary" size="sm">
              Save session
            </SubmitButton>
          </form>
        </details>
      ) : null}
    </li>
  );
}

function recordedNote(s: SessionRow) {
  if (s.status !== "completed") return "";
  const recorded = s.actualMinutes === null ? "no minutes" : minutesLabel(s.actualMinutes);
  return ` · recorded ${recorded}`;
}

function SessionActions({
  s,
  ret,
  today,
}: Readonly<{ s: SessionRow; ret: string; today: string }>) {
  const actionable = s.status === "planned" || s.status === "missed" || s.status === "skipped";
  if (actionable) {
    return (
      <>
        <form action={onComplete} className="flex items-end gap-2">
          <Hidden id={s.id} ret={ret} />
          <div>
            <label htmlFor={`am-${s.id}`} className="text-fg-muted block text-xs">
              Minutes studied
            </label>
            <Input
              id={`am-${s.id}`}
              name="actualMinutes"
              type="number"
              min={0}
              max={960}
              className="h-8 w-24"
              defaultValue={s.plannedMinutes ?? ""}
            />
          </div>
          <SubmitButton size="sm">Complete</SubmitButton>
        </form>
        {s.status === "planned" ? (
          <>
            <form action={onStatus}>
              <Hidden id={s.id} ret={ret} />
              <input type="hidden" name="status" value="missed" />
              <SubmitButton variant="secondary" size="sm">
                Mark missed
              </SubmitButton>
            </form>
            <form action={onStatus}>
              <Hidden id={s.id} ret={ret} />
              <input type="hidden" name="status" value="skipped" />
              <SubmitButton variant="ghost" size="sm">
                Skip
              </SubmitButton>
            </form>
          </>
        ) : (
          <form action={onStatus}>
            <Hidden id={s.id} ret={ret} />
            <input type="hidden" name="status" value="planned" />
            <SubmitButton variant="ghost" size="sm">
              Set back to planned
            </SubmitButton>
          </form>
        )}
        <form action={onReschedule} className="flex items-end gap-2">
          <Hidden id={s.id} ret={ret} />
          <div>
            <label htmlFor={`nd-${s.id}`} className="text-fg-muted block text-xs">
              New date
            </label>
            <Input
              id={`nd-${s.id}`}
              name="newDate"
              type="date"
              required
              className="h-8 w-40"
              defaultValue={addDays(laterDate(s.scheduledOn, today), 1)}
            />
          </div>
          <SubmitButton variant="secondary" size="sm">
            Reschedule
          </SubmitButton>
        </form>
      </>
    );
  }
  if (s.status === "completed") {
    return (
      <form action={onStatus}>
        <Hidden id={s.id} ret={ret} />
        <input type="hidden" name="status" value="planned" />
        <SubmitButton variant="ghost" size="sm">
          Undo completion
        </SubmitButton>
      </form>
    );
  }
  return null;
}

function PlanForm({ p, ret, today }: Readonly<{ p?: PlanRow; ret: string; today: string }>) {
  const idBase = p ? `p-${p.id}` : "new-plan";
  const id = (k: string) => `${idBase}-${k}`;
  return (
    <form action={onSavePlan} className="mt-3 space-y-3">
      <input type="hidden" name="return" value={ret} />
      {p ? <input type="hidden" name="id" value={p.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Name" htmlFor={id("name")} required>
          <Input
            id={id("name")}
            name="name"
            required
            maxLength={120}
            defaultValue={p?.name ?? ""}
          />
        </Field>
        <Field label="Starts" htmlFor={id("start")} required>
          <Input
            id={id("start")}
            name="startsOn"
            type="date"
            required
            defaultValue={p?.startsOn ?? today}
          />
        </Field>
        <Field label="Ends" htmlFor={id("end")}>
          <Input id={id("end")} name="endsOn" type="date" defaultValue={p?.endsOn ?? ""} />
        </Field>
        <Field label="Weekly goal (minutes)" htmlFor={id("goal")}>
          <Input
            id={id("goal")}
            name="weeklyMinutesGoal"
            type="number"
            min={0}
            max={4800}
            defaultValue={p?.weeklyMinutesGoal ?? ""}
          />
        </Field>
        <Field label="Notes" htmlFor={id("notes")} className="sm:col-span-2 lg:col-span-4">
          <Textarea
            id={id("notes")}
            name="notes"
            maxLength={2000}
            className="min-h-10"
            defaultValue={p?.notes ?? ""}
          />
        </Field>
      </div>
      <SubmitButton variant="secondary" size="sm">
        {p ? "Save plan" : "Create plan"}
      </SubmitButton>
    </form>
  );
}
