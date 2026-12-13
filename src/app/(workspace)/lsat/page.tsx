import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { daysBetween, shortDate, weekStart } from "@/lib/lsat/dates";
import { minutesLabel } from "@/lib/lsat/form";
import { goalStreak, sessionConsistency } from "@/lib/lsat/study";
import {
  recurringCategories,
  sectionAccuracy,
  signed,
  summarizeKind,
  targetGap,
} from "@/lib/lsat/stats";
import {
  ATTEMPT_KIND_LABELS,
  ATTEMPT_KINDS,
  categoryLabel,
  mistakeLabel,
  SECTION_LABELS,
  SECTION_SHORT,
  SECTION_TYPES,
  STUDY_ACTIVITY_LABELS,
} from "@/lib/lsat/taxonomy";
import { loadOverview, toStat } from "@/server/lsat";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { ButtonLink } from "@/components/ui/button";
import { FactList, Panel, ProgressBar } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { KeyFigure, KeyFigures, KindBadge } from "@/components/lsat/bits";
import { ScoreTrendChart } from "@/components/lsat/score-trend";
import { RelatedResources } from "@/components/resources/related-resources";

export const metadata: Metadata = { title: "LSAT Center" };
export const dynamic = "force-dynamic";

type Overview = Awaited<ReturnType<typeof loadOverview>>;
type KindSummary = ReturnType<typeof summarizeKind>;
type Accuracy = ReturnType<typeof sectionAccuracy>;
type RecurringResult = ReturnType<typeof recurringCategories>;
type Consistency = ReturnType<typeof sessionConsistency>;
type Streak = ReturnType<typeof goalStreak>;

function Muted({ children }: Readonly<{ children: React.ReactNode }>) {
  return <p className="text-fg-muted text-[0.9375rem]">{children}</p>;
}

function gapText(gap: number | null) {
  if (gap === null) return <span className="text-fg-muted font-normal">No score yet</span>;
  return gap <= 0 ? "At or above target" : `${signed(gap)} points`;
}

function pluralS(n: number | null | undefined) {
  return n === 1 ? "" : "s";
}

function relDays(today: string, date: string) {
  const d = daysBetween(today, date);
  if (d > 0) return `in ${d} day${pluralS(d)}`;
  if (d === 0) return "today";
  return `${-d} days ago`;
}

function gapCell(gap: number | null) {
  if (gap === null) return "—";
  return gap <= 0 ? "At or above" : `${signed(gap)}`;
}

function targetSub(tScore: number | null, target: Overview["target"]) {
  if (tScore === null) {
    return (
      <Link href="/lsat/target" className="link">
        Set a target
      </Link>
    );
  }
  return target?.baselineScore ? `Baseline ${target.baselineScore}` : "Your planning goal";
}

function officialSub(official: KindSummary) {
  if (!official.count) return "From your LSAC score report";
  const latest = official.latest ? ` · latest ${shortDate(official.latest.date)}` : "";
  return `${official.count} official attempt${pluralS(official.count)}${latest}`;
}

function practiceSub(practice: KindSummary) {
  if (!practice.latest) return "Never counted as official";
  return `${shortDate(practice.latest.date)} · ${practice.count} practice test${pluralS(practice.count)}`;
}

function weeklyGoal(
  activePlan: Overview["plans"][number] | undefined,
  target: Overview["target"],
): number | null {
  return (
    activePlan?.weeklyMinutesGoal ??
    (target?.weeklyHours ? Math.round(target.weeklyHours * 60) : null)
  );
}

function minutesThisWeek(sessions: Overview["sessions"], today: string) {
  const thisWeek = weekStart(today);
  return sessions
    .filter(
      (s) =>
        s.status === "completed" &&
        s.actualMinutes !== null &&
        weekStart(s.scheduledOn) === thisWeek,
    )
    .reduce((n, s) => n + (s.actualMinutes ?? 0), 0);
}

function isEmptyOverview(
  rows: Overview["attempts"],
  target: Overview["target"],
  sessions: Overview["sessions"],
  journal: Overview["journal"],
) {
  return rows.length === 0 && !target && !sessions.length && !journal.length;
}

function KindsPanel({
  summaries,
  tScore,
}: Readonly<{ summaries: KindSummary[]; tScore: number | null }>) {
  return (
    <Panel
      id="kinds"
      title="Scores by kind"
      description="Practice scores never stand in for official ones."
      action={{ href: "/lsat/scores", label: "Score history" }}
      flush
    >
      <DataTable
        caption="Latest and highest score for each kind of attempt"
        captionHidden
        className="border-y-0"
      >
        <thead>
          <tr>
            <Th className="pl-5 sm:pl-6">Kind</Th>
            <Th className="text-right">Scored</Th>
            <Th className="text-right">Latest</Th>
            <Th>Date</Th>
            <Th className="text-right">Highest</Th>
            <Th className="pr-5 text-right sm:pr-6">Latest vs. target</Th>
          </tr>
        </thead>
        <tbody>
          {summaries.map((s) => {
            const gap = targetGap(tScore, s.latest?.score);
            return (
              <tr key={s.kind} className={s.count ? "" : "text-fg-muted"}>
                <Td className="pl-5 sm:pl-6">
                  <KindBadge kind={s.kind} />
                </Td>
                <TdNum>{s.count}</TdNum>
                <TdNum className="font-semibold">{s.latest?.score ?? "—"}</TdNum>
                <Td className="whitespace-nowrap">{s.latest ? shortDate(s.latest.date) : "—"}</Td>
                <TdNum>{s.highest ?? "—"}</TdNum>
                <TdNum className="pr-5 sm:pr-6">{gapCell(gap)}</TdNum>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      {summaries.some((s) => s.undated) ? (
        <p className="t-meta px-5 py-3 sm:px-6">
          Attempts without a test date are counted but not used for &ldquo;latest&rdquo;.
        </p>
      ) : null}
    </Panel>
  );
}

function testDateSub(today: string, testDate: string | null) {
  if (testDate) return relDays(today, testDate);
  return (
    <Link href="/lsat/target" className="link">
      Add a test date
    </Link>
  );
}

function SectionAccuracyPanel({ accuracy }: Readonly<{ accuracy: Accuracy }>) {
  const accuracyTypes = SECTION_TYPES.filter((t) => accuracy.totals[t].questions > 0);
  return (
    <Panel
      id="sections"
      title="Section accuracy"
      description="Sections with question counts."
      action={{ href: "/lsat/analytics#sections-h", label: "Over time" }}
    >
      {accuracyTypes.length ? (
        <ul className="space-y-4">
          {accuracyTypes.map((t) => {
            const x = accuracy.totals[t];
            const pct = (x.correct / x.questions) * 100;
            const last = accuracy.series[t].at(-1);
            return (
              <li key={t}>
                <div className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
                  <span className="font-semibold">{SECTION_LABELS[t]}</span>
                  <span className="num font-bold">{pct.toFixed(0)}%</span>
                </div>
                <ProgressBar
                  className="mt-1.5"
                  value={pct}
                  label={`${SECTION_LABELS[t]} accuracy`}
                />
                <p className="t-meta mt-1">
                  {x.correct} of {x.questions} correct across {x.sections} section
                  {pluralS(x.sections)}
                  {last ? ` · latest ${Math.round(last.accuracy)}% on ${shortDate(last.date)}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <Muted>
          Add section results (questions and number correct) from an attempt&rsquo;s page to see
          accuracy by section.
        </Muted>
      )}
    </Panel>
  );
}

function RecurringLists({ recurring }: Readonly<{ recurring: RecurringResult }>) {
  return (
    <div className="space-y-4">
      {recurring.categories.length ? (
        <div>
          <h3 className="t-eyebrow text-fg-muted text-[0.6875rem]">Question types</h3>
          <ol className="divide-border mt-1 divide-y text-[0.9375rem]">
            {recurring.categories.slice(0, 4).map((r) => (
              <li key={`${r.section}-${r.key}`} className="flex justify-between gap-3 py-1.5">
                <span>
                  {categoryLabel(r.key)}{" "}
                  <span className="text-fg-muted text-xs">({SECTION_SHORT[r.section!]})</span>
                </span>
                <span className="num font-semibold">{r.count}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      {recurring.mistakes.length ? (
        <div>
          <h3 className="t-eyebrow text-fg-muted text-[0.6875rem]">Reasons</h3>
          <ol className="divide-border mt-1 divide-y text-[0.9375rem]">
            {recurring.mistakes.slice(0, 4).map((r) => (
              <li key={r.key} className="flex justify-between gap-3 py-1.5">
                <span>{mistakeLabel(r.key)}</span>
                <span className="num font-semibold">{r.count}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

function RecurringErrorsPanel({
  recurring,
  journalCount,
  dueReviews,
}: Readonly<{ recurring: RecurringResult; journalCount: number; dueReviews: number }>) {
  return (
    <Panel
      id="patterns"
      title="Recurring errors"
      description="Logged at least twice."
      action={{ href: "/lsat/journal", label: "Journal" }}
    >
      {recurring.categories.length || recurring.mistakes.length ? (
        <RecurringLists recurring={recurring} />
      ) : (
        <Muted>
          {journalCount
            ? "No question type or reason has been logged twice yet."
            : "No journal entries yet. Log missed questions in your own words after each practice test."}
        </Muted>
      )}
      {dueReviews ? (
        <p className="mt-3 text-sm">
          <Link href="/lsat/journal?due=1&reviewed=no" className="link font-semibold">
            {dueReviews} entr{dueReviews === 1 ? "y is" : "ies are"} due for review
          </Link>
        </p>
      ) : null}
    </Panel>
  );
}

function TargetPanel({
  tScore,
  target,
  official,
  practice,
  scheduledTests,
}: Readonly<{
  tScore: number | null;
  target: Overview["target"];
  official: KindSummary;
  practice: KindSummary;
  scheduledTests: Overview["attempts"];
}>) {
  return (
    <Panel
      id="target"
      title="Target"
      action={{ href: "/lsat/target", label: tScore === null ? "Set" : "Edit" }}
    >
      {tScore === null && !target?.targetTestDate ? (
        <Muted>No target set. A target lets you see the gap to your recorded scores.</Muted>
      ) : (
        <FactList
          items={[
            {
              label: "Target score",
              value: <span className="num">{tScore ?? "Not set"}</span>,
            },
            {
              label: "Gap to latest official",
              value: (
                <span className="num">{gapText(targetGap(tScore, official.latest?.score))}</span>
              ),
            },
            {
              label: "Gap to latest practice",
              value: (
                <span className="num">{gapText(targetGap(tScore, practice.latest?.score))}</span>
              ),
            },
          ]}
        />
      )}
      {scheduledTests.length ? (
        <p className="t-meta mt-2">
          Scheduled:{" "}
          {scheduledTests.map((a, i) => (
            <span key={a.id}>
              {i ? ", " : ""}
              <Link href={`/lsat/scores/${a.id}`} className="link">
                {shortDate(a.testDate)} ({ATTEMPT_KIND_LABELS[a.attemptKind].toLowerCase()})
              </Link>
            </span>
          ))}
        </p>
      ) : null}
    </Panel>
  );
}

function ConsistencyPanel({
  consistency,
  weekMinutes,
  goal,
  streak,
}: Readonly<{
  consistency: Consistency;
  weekMinutes: number;
  goal: number | null;
  streak: Streak | null;
}>) {
  return (
    <Panel
      id="consistency"
      title="Study consistency"
      action={{ href: "/lsat/study#consistency-h", label: "Details" }}
    >
      <div className="space-y-4">
        <div>
          <div className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
            <span className="font-semibold">Sessions completed</span>
            <span className="num font-bold">
              {consistency.completed} of {consistency.due}
            </span>
          </div>
          <ProgressBar
            className="mt-1.5"
            tone="success"
            value={consistency.completionRate ?? 0}
            label="Study sessions completed"
          />
          <p className="t-meta mt-1">
            {consistency.completionRate === null
              ? "Nothing due yet"
              : `${Math.round(consistency.completionRate)}% of sessions due · ${consistency.missed + consistency.skipped} missed or skipped`}
          </p>
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
            <span className="font-semibold">This week</span>
            <span className="num font-bold">
              {minutesLabel(weekMinutes)}
              {goal ? (
                <span className="text-fg-muted font-normal"> / {minutesLabel(goal)}</span>
              ) : null}
            </span>
          </div>
          {goal ? (
            <ProgressBar
              className="mt-1.5"
              value={(weekMinutes / goal) * 100}
              label="Study minutes this week against your weekly goal"
            />
          ) : null}
          <p className="t-meta mt-1">
            {goal
              ? `${streak?.streak ?? 0} week${pluralS(streak?.streak)} in a row meeting the goal`
              : "Set a weekly goal on a study plan or your target."}
          </p>
        </div>
      </div>
    </Panel>
  );
}

function UpcomingPanel({
  upcoming,
  overdue,
  today,
}: Readonly<{ upcoming: Overview["upcoming"]; overdue: Overview["overdue"]; today: string }>) {
  return (
    <Panel
      id="upcoming"
      title="Upcoming sessions"
      action={{ href: "/lsat/study", label: "Planner" }}
      flush
    >
      {upcoming.length ? (
        <ul className="divide-border divide-y">
          {upcoming.map((s) => (
            <li key={s.id} className="flex items-start gap-3 px-5 py-2.5 sm:px-6">
              <span className="bg-band num w-12 shrink-0 rounded-md py-1 text-center text-xs leading-tight font-bold">
                {s.scheduledOn === today
                  ? "Today"
                  : shortDate(s.scheduledOn).replace(/, \d{4}$/, "")}
              </span>
              <span className="min-w-0 text-[0.9375rem]">
                <span className="block font-semibold">
                  {STUDY_ACTIVITY_LABELS[s.activity]}
                  {s.sectionType ? ` (${SECTION_SHORT[s.sectionType]})` : ""}
                </span>
                <span className="t-meta block">
                  {s.plannedMinutes === null ? "No length set" : minutesLabel(s.plannedMinutes)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-5 py-4 sm:px-6">
          <Muted>No upcoming sessions planned.</Muted>
        </div>
      )}
      {overdue ? (
        <p className="border-border text-warning border-t px-5 py-3 text-sm font-medium sm:px-6">
          {overdue} earlier session{overdue === 1 ? " is" : "s are"} still marked as planned.{" "}
          <Link href="/lsat/study#overdue" className="link">
            Update {overdue === 1 ? "it" : "them"}
          </Link>
        </p>
      ) : null}
    </Panel>
  );
}

export default async function LsatOverviewPage() {
  const user = await requireUser("/lsat");
  const today = todayIn();
  const {
    attempts: rows,
    sections,
    sessions,
    plans,
    target,
    upcoming,
    overdue,
    journal,
  } = await loadOverview(user.id, today);
  const attempts = rows.map(toStat);
  const summaries = ATTEMPT_KINDS.map((k) => summarizeKind(attempts, k));
  const official = summaries.find((s) => s.kind === "official")!;
  const practice = summaries.find((s) => s.kind === "practice")!;
  const scheduledTests = rows.filter(
    (a) => a.attemptStatus === "scheduled" && a.testDate && a.testDate >= today,
  );
  const nextOfficial = scheduledTests.find((a) => a.attemptKind === "official") ?? null;
  const recurring = recurringCategories(journal);
  const dueReviews = journal.filter((e) => !e.reviewed && e.reviewOn && e.reviewOn <= today).length;
  const tScore = target?.targetScore ?? null;
  const testDate = nextOfficial?.testDate ?? target?.targetTestDate ?? null;
  const accuracy = sectionAccuracy(attempts, sections);
  const consistency = sessionConsistency(sessions, today);
  const activePlan = plans.find((p) => p.status === "active" && p.weeklyMinutesGoal);
  const goal = weeklyGoal(activePlan, target);
  const streak = goal ? goalStreak(sessions, goal, today, 1) : null;
  const weekMinutes = minutesThisWeek(sessions, today);
  const empty = isEmptyOverview(rows, target, sessions, journal);

  return (
    <div className="space-y-8">
      <WorkspaceHeader
        section="LSAT Center"
        title="LSAT overview"
        description="Your official and practice scores, kept apart, with your target, study routine and the patterns in questions you missed. Every number here is one you entered; nothing is imported or predicted."
        actions={
          <>
            <ButtonLink href="/lsat/scores#add">Add an attempt</ButtonLink>
            <ButtonLink href="/lsat/study#add-session" variant="secondary">
              Plan a session
            </ButtonLink>
          </>
        }
      />

      {empty ? (
        <EmptyState
          title="Start with one attempt"
          action={<ButtonLink href="/lsat/scores#add">Record an attempt</ButtonLink>}
        >
          Add a diagnostic or practice test, or an official score from your LSAC score report. Then
          set a target and plan your first week of study. Nothing is imported from LSAC: you stay in
          control of what is recorded.
        </EmptyState>
      ) : null}

      <KeyFigures label="Key LSAT figures">
        <KeyFigure
          label="Target score"
          source="goal"
          value={tScore}
          sub={targetSub(tScore, target)}
        />
        <KeyFigure
          label="Highest official"
          source="official"
          value={official.highest}
          sub={officialSub(official)}
        />
        <KeyFigure
          label="Latest practice"
          source="practice"
          value={practice.latest?.score ?? null}
          sub={practiceSub(practice)}
        />
        <KeyFigure
          label={nextOfficial ? "Next official test" : "Planned test date"}
          value={testDate ? shortDate(testDate) : null}
          className="[&_dd.num]:text-[1.375rem]"
          sub={testDateSub(today, testDate)}
        />
      </KeyFigures>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-6">
          <Panel
            id="trend"
            title="Score trend"
            description="One series per kind; kinds are never averaged together."
            action={{ href: "/lsat/analytics", label: "Full analytics" }}
          >
            <ScoreTrendChart
              attempts={attempts}
              target={tScore}
              height={230}
              title="Scaled score by test date"
            />
            {!summaries.some((s) => s.latest) ? (
              <Muted>
                The chart appears once you record a completed attempt with a test date and score.
              </Muted>
            ) : null}
          </Panel>

          <KindsPanel summaries={summaries} tScore={tScore} />

          <div className="grid gap-6 lg:grid-cols-2">
            <SectionAccuracyPanel accuracy={accuracy} />
            <RecurringErrorsPanel
              recurring={recurring}
              journalCount={journal.length}
              dueReviews={dueReviews}
            />
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          <TargetPanel
            tScore={tScore}
            target={target}
            official={official}
            practice={practice}
            scheduledTests={scheduledTests}
          />
          <ConsistencyPanel
            consistency={consistency}
            weekMinutes={weekMinutes}
            goal={goal}
            streak={streak}
          />
          <UpcomingPanel upcoming={upcoming} overdue={overdue} today={today} />

          <p className="t-meta">
            Need the rules? The{" "}
            <Link href="/lsat-guide" className="link">
              LSAT guide
            </Link>{" "}
            summarizes LSAC&rsquo;s published format, scoring and policies. Print or download your
            history from the{" "}
            <Link href="/lsat/report" className="link">
              printable report
            </Link>
            .
          </p>
        </div>
      </div>

      <RelatedResources
        categories={["lsat", "fee_waivers", "gre"]}
        title="Official LSAT resources"
        limit={5}
        audience="students"
      />
    </div>
  );
}
