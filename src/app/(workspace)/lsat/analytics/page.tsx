import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { addDays, dayNumber, isIsoDate, monthDay, shortDate } from "@/lib/lsat/dates";
import { one, qs } from "@/lib/lsat/form";
import { dateTicks, dayDomain, scoreDomain } from "@/lib/lsat/chart";
import {
  ATTEMPT_KIND_LABELS,
  ATTEMPT_KINDS,
  KIND_STYLE,
  SECTION_LABELS,
  SECTION_STYLE,
  SECTION_TYPES,
} from "@/lib/lsat/taxonomy";
import {
  fmt,
  practiceProgression,
  practiceVsOfficial,
  PRACTICE_WINDOW_DAYS,
  scoreSeries,
  sectionAccuracy,
  signed,
  summarizeAllKinds,
  timedComparison,
  weeklyMinutes,
  type DateRange,
} from "@/lib/lsat/stats";
import {
  loadAllSessions,
  loadAttemptsAndSections,
  loadStudy,
  loadTarget,
  toStat,
} from "@/server/lsat";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { Field, Input } from "@/components/ui/form";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { LineChart, niceTicks } from "@/components/data/line-chart";
import { ScoreBars, WeeklyMinutesChart } from "@/components/lsat/bar-charts";
import { DescriptiveNote, KindSummaryBlock } from "@/components/lsat/bits";
import { ScoreTrendChart } from "@/components/lsat/score-trend";

export const metadata: Metadata = { title: "LSAT analytics" };
export const dynamic = "force-dynamic";

const PRESETS = [
  { key: "all", label: "All time", days: null },
  { key: "90", label: "Last 90 days", days: 90 },
  { key: "180", label: "Last 6 months", days: 182 },
  { key: "365", label: "Last 12 months", days: 365 },
] as const;

type Progression = ReturnType<typeof practiceProgression>;
type Comparisons = ReturnType<typeof practiceVsOfficial>;
type Accuracy = ReturnType<typeof sectionAccuracy>;
type Timing = ReturnType<typeof timedComparison>;
type TimingGroup = Timing[number];
type Weeks = ReturnType<typeof weeklyMinutes>;
type Preset = (typeof PRESETS)[number];
type Plans = Awaited<ReturnType<typeof loadStudy>>["plans"];
type Target = Awaited<ReturnType<typeof loadTarget>>;

function resolveRange(
  fromP: string | undefined,
  toP: string | undefined,
  preset: Preset | undefined,
  today: string,
): { range: DateRange; rangeKey: string } {
  let range: DateRange = {};
  let rangeKey = "all";
  if (isIsoDate(fromP) || isIsoDate(toP)) {
    range = { from: isIsoDate(fromP) ? fromP : null, to: isIsoDate(toP) ? toP : null };
    if (range.from && range.to && range.from > range.to) range = { from: range.to, to: range.from };
    rangeKey = "custom";
  } else if (preset?.days) {
    range = { from: addDays(today, -preset.days), to: today };
    rangeKey = preset.key;
  }
  return { range, rangeKey };
}

function describeRange(range: DateRange, rangeKey: string) {
  if (rangeKey === "all") return "All recorded attempts";
  const from = range.from ? shortDate(range.from) : "Start";
  const to = range.to ? shortDate(range.to) : "today";
  return `${from} to ${to}`;
}

function weeklyGoal(plans: Plans, target: Target): number | null {
  const activePlan = plans.find((p) => p.status === "active" && p.weeklyMinutesGoal);
  return (
    activePlan?.weeklyMinutesGoal ??
    (target?.weeklyHours ? Math.round(target.weeklyHours * 60) : null)
  );
}

function accuracyPointsText(points: Accuracy["series"][keyof Accuracy["series"]]) {
  return points.map((p) => `${Math.round(p.accuracy)}% on ${shortDate(p.date)}`).join(", ");
}

function compareByDate(a: { date: string }, b: { date: string }) {
  if (a.date < b.date) return -1;
  if (a.date > b.date) return 1;
  return 0;
}

function timingSummaryLabel(key: TimingGroup["key"]) {
  if (key === "unrecorded") return "Timing not recorded";
  return key === "timed" ? "Timed" : "Untimed";
}

function timingRowLabel(key: TimingGroup["key"]) {
  if (key === "timed") return "Timed";
  return key === "untimed" ? "Untimed" : "Not recorded";
}

function timingSummary(g: TimingGroup) {
  const mean = g.mean === null ? "" : `, mean ${g.mean.toFixed(1)}`;
  return `${timingSummaryLabel(g.key)}: ${g.count} attempts${mean}.`;
}

function timingNote(g: TimingGroup) {
  if (!g.count) return "No attempts";
  return `mean ${g.mean!.toFixed(1)} across ${g.count} attempt${g.count === 1 ? "" : "s"}`;
}

function PracticeSection({ progression }: Readonly<{ progression: Progression }>) {
  const progressionSummary = progression.map((p) => `attempt ${p.n}, ${p.score}`).join("; ");
  return (
    <WorkspaceSection
      id="practice"
      title="Practice-test progression"
      description="Practice attempts only, numbered in the order taken."
    >
      {progression.length ? (
        <LineChart
          title="Practice scores by attempt number"
          summary={`Practice scores in order: ${progressionSummary}.`}
          series={[
            {
              id: "practice",
              name: "Practice",
              ...KIND_STYLE.practice,
              dashed: false,
              points: progression.map((p) => ({
                x: p.n,
                y: p.score,
                label: `Practice ${p.n} (${shortDate(p.date)}): ${p.score}`,
              })),
            },
          ]}
          xDomain={[progression.length === 1 ? 0 : 0.6, progression.length + 0.4]}
          yDomain={scoreDomain(progression.map((p) => p.score))}
          xTicks={progression
            .filter((_, i) => i % Math.ceil(progression.length / 10) === 0)
            .map((p) => ({ value: p.n, label: `#${p.n}` }))}
          yTicks={niceTicks(...scoreDomain(progression.map((p) => p.score)), 5)}
          height={220}
          table={
            <DataTable caption="Practice attempts in order">
              <thead>
                <tr>
                  <Th>#</Th>
                  <Th>Date</Th>
                  <Th>Test</Th>
                  <Th className="text-right">Score</Th>
                  <Th className="text-right">Change from previous</Th>
                </tr>
              </thead>
              <tbody>
                {progression.map((p) => (
                  <tr key={p.id}>
                    <Td>{p.n}</Td>
                    <Td>{shortDate(p.date)}</Td>
                    <Td>{p.testName ?? "—"}</Td>
                    <TdNum>{p.score}</TdNum>
                    <TdNum>{p.change === null ? "First" : signed(p.change)}</TdNum>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          }
        />
      ) : (
        <p className="text-fg-muted text-sm">No dated, scored practice attempts in this range.</p>
      )}
    </WorkspaceSection>
  );
}

function ComparisonSection({ comparisons }: Readonly<{ comparisons: Comparisons }>) {
  return (
    <WorkspaceSection
      id="official-vs-practice"
      title="Practice before each official test"
      description={`Mean practice score in the ${PRACTICE_WINDOW_DAYS} days before each official test, beside that official score.`}
    >
      <DescriptiveNote>
        Descriptive only. This compares numbers you recorded; it does not mean practice scores
        predict official scores.
      </DescriptiveNote>
      {comparisons.length ? (
        <DataTable caption="Official score compared with recent practice" className="mt-4">
          <thead>
            <tr>
              <Th>Official test</Th>
              <Th className="text-right">Official score</Th>
              <Th className="text-right">Practice tests in window</Th>
              <Th className="text-right">Mean practice score</Th>
              <Th className="text-right">Official − practice mean</Th>
            </tr>
          </thead>
          <tbody>
            {comparisons.map((c) => (
              <tr key={c.officialId}>
                <Td>
                  <Link href={`/lsat/scores/${c.officialId}`} className="link">
                    {shortDate(c.officialDate)}
                  </Link>
                </Td>
                <TdNum>{c.officialScore}</TdNum>
                <TdNum>{c.practiceCount}</TdNum>
                <TdNum>{c.practiceMean === null ? "No practice tests" : fmt(c.practiceMean)}</TdNum>
                <TdNum>{signed(c.difference, 1)}</TdNum>
              </tr>
            ))}
          </tbody>
        </DataTable>
      ) : (
        <p className="text-fg-muted mt-4 text-sm">
          No dated, scored official attempts in this range.
        </p>
      )}
    </WorkspaceSection>
  );
}

function SectionAccuracySection({ accuracy }: Readonly<{ accuracy: Accuracy }>) {
  const sectionTypes = SECTION_TYPES.filter((t) => accuracy.series[t].length);
  return (
    <WorkspaceSection
      id="sections"
      title="Section accuracy over time"
      description="Percent correct, from sections where you entered both the question count and the number correct. Two sections of the same type in one attempt are combined."
    >
      {sectionTypes.length ? (
        <>
          <LineChart
            title="Percent correct by section type"
            summary={sectionTypes
              .map((t) => `${SECTION_LABELS[t]}: ${accuracyPointsText(accuracy.series[t])}.`)
              .join(" ")}
            series={sectionTypes.map((t) => ({
              id: t,
              name: SECTION_LABELS[t],
              ...SECTION_STYLE[t],
              points: accuracy.series[t].map((p) => ({
                x: dayNumber(p.date),
                y: p.accuracy,
                label: `${SECTION_LABELS[t]}, ${shortDate(p.date)}: ${p.correct} of ${p.questions} (${Math.round(p.accuracy)}%)`,
              })),
            }))}
            xDomain={dayDomain(sectionTypes.flatMap((t) => accuracy.series[t].map((p) => p.date)))}
            yDomain={[0, 100]}
            xTicks={dateTicks(
              dayDomain(sectionTypes.flatMap((t) => accuracy.series[t].map((p) => p.date))),
            )}
            yTicks={[0, 25, 50, 75, 100]}
            yFormat={(n) => `${n}%`}
            table={
              <DataTable caption="Accuracy per attempt and section type">
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Kind</Th>
                    <Th>Section</Th>
                    <Th className="text-right">Correct</Th>
                    <Th className="text-right">Questions</Th>
                    <Th className="text-right">Accuracy</Th>
                  </tr>
                </thead>
                <tbody>
                  {sectionTypes
                    .flatMap((t) => accuracy.series[t].map((p) => ({ ...p, t })))
                    .sort(compareByDate)
                    .map((p) => (
                      <tr key={`${p.attemptId}-${p.t}`}>
                        <Td>{shortDate(p.date)}</Td>
                        <Td>{ATTEMPT_KIND_LABELS[p.kind]}</Td>
                        <Td>{SECTION_LABELS[p.t]}</Td>
                        <TdNum>{p.correct}</TdNum>
                        <TdNum>{p.questions}</TdNum>
                        <TdNum>{p.accuracy.toFixed(1)}%</TdNum>
                      </tr>
                    ))}
                </tbody>
              </DataTable>
            }
          />
          <DataTable caption="Totals in this range" className="mt-6">
            <thead>
              <tr>
                <Th>Section</Th>
                <Th className="text-right">Sections counted</Th>
                <Th className="text-right">Correct / questions</Th>
                <Th className="text-right">Accuracy</Th>
                <Th className="text-right">Sections without counts</Th>
              </tr>
            </thead>
            <tbody>
              {SECTION_TYPES.filter(
                (t) => accuracy.totals[t].sections || accuracy.totals[t].missingCounts,
              ).map((t) => {
                const x = accuracy.totals[t];
                return (
                  <tr key={t}>
                    <Td>{SECTION_LABELS[t]}</Td>
                    <TdNum>{x.sections}</TdNum>
                    <TdNum>{x.questions ? `${x.correct} / ${x.questions}` : "—"}</TdNum>
                    <TdNum>
                      {x.questions ? `${((x.correct / x.questions) * 100).toFixed(1)}%` : "—"}
                    </TdNum>
                    <TdNum>{x.missingCounts}</TdNum>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        </>
      ) : (
        <p className="text-fg-muted text-sm">
          No section results with question counts in this range. Add sections from an
          attempt&rsquo;s page in{" "}
          <Link href="/lsat/scores" className="link">
            Score history
          </Link>
          .
        </p>
      )}
    </WorkspaceSection>
  );
}

function TimingSection({ timing }: Readonly<{ timing: Timing }>) {
  return (
    <WorkspaceSection
      id="timing"
      title="Timed and untimed attempts"
      description="Mean score of practice, diagnostic and simulated attempts by whether they were timed. Official tests are always timed and are left out."
    >
      {timing.some((g) => g.count) ? (
        <ScoreBars
          title="Mean scaled score by timing (scale 120–180)"
          summary={timing.map(timingSummary).join(" ")}
          rows={timing.map((g) => ({
            label: timingRowLabel(g.key),
            value: g.mean,
            note: timingNote(g),
          }))}
          table={
            <DataTable caption="Scores by timing">
              <thead>
                <tr>
                  <Th>Timing</Th>
                  <Th className="text-right">Attempts</Th>
                  <Th className="text-right">Mean</Th>
                  <Th className="text-right">Median</Th>
                </tr>
              </thead>
              <tbody>
                {timing.map((g) => (
                  <tr key={g.key}>
                    <Td>{timingRowLabel(g.key)}</Td>
                    <TdNum>{g.count}</TdNum>
                    <TdNum>{fmt(g.mean)}</TdNum>
                    <TdNum>{fmt(g.median)}</TdNum>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          }
        />
      ) : (
        <p className="text-fg-muted text-sm">No scored non-official attempts in this range.</p>
      )}
    </WorkspaceSection>
  );
}

function MinutesSection({ weeks, goal }: Readonly<{ weeks: Weeks; goal: number | null }>) {
  const weeksText = weeks.map((w) => `week of ${monthDay(w.week)}, ${w.actual}`).join("; ");
  const goalText = goal ? ` Weekly goal ${goal} minutes.` : "";
  return (
    <WorkspaceSection
      id="minutes"
      title="Weekly study minutes"
      description="Minutes you recorded on completed study sessions, by week (Monday to Sunday)."
    >
      {weeks.length ? (
        <WeeklyMinutesChart
          weeks={weeks}
          goal={goal}
          summary={`Minutes recorded per week: ${weeksText}.${goalText}`}
          table={
            <DataTable caption="Study minutes by week">
              <thead>
                <tr>
                  <Th>Week of</Th>
                  <Th className="text-right">Minutes recorded</Th>
                  <Th className="text-right">Minutes planned</Th>
                  <Th className="text-right">Completed without minutes</Th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((w) => (
                  <tr key={w.week}>
                    <Td>{shortDate(w.week)}</Td>
                    <TdNum>{w.actual}</TdNum>
                    <TdNum>{w.planned}</TdNum>
                    <TdNum>{w.completedWithoutMinutes}</TdNum>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          }
        />
      ) : (
        <p className="text-fg-muted text-sm">
          No study sessions in this range.{" "}
          <Link href="/lsat/study" className="link">
            Plan study sessions
          </Link>
        </p>
      )}
      <p className="text-fg-muted mt-3 text-xs">
        Study time is shown to help you keep a routine. More hours do not guarantee a higher score.
      </p>
    </WorkspaceSection>
  );
}

export default async function AnalyticsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/lsat/analytics");
  const today = todayIn();
  const fromP = one(sp.from);
  const toP = one(sp.to);
  const preset = PRESETS.find((p) => p.key === one(sp.range));
  const { range, rangeKey } = resolveRange(fromP, toP, preset, today);
  const rangeLabel = describeRange(range, rangeKey);

  const [{ attempts: rows, sections }, sessions, target, { plans }] = await Promise.all([
    loadAttemptsAndSections(user.id),
    loadAllSessions(user.id),
    loadTarget(user.id),
    loadStudy(user.id, { from: today, to: today }),
  ]);
  const attempts = rows.map(toStat);
  const summaries = summarizeAllKinds(attempts, range);
  const series = scoreSeries(attempts, range);
  const progression = practiceProgression(attempts, range);
  const comparisons = practiceVsOfficial(attempts, PRACTICE_WINDOW_DAYS, range);
  const accuracy = sectionAccuracy(attempts, sections, range);
  const timing = timedComparison(attempts, range);
  const weeks = weeklyMinutes(sessions, range);
  const goal = weeklyGoal(plans, target);

  const allPoints = ATTEMPT_KINDS.flatMap((k) => series[k]);
  const hasScores = allPoints.length > 0;

  return (
    <div className="space-y-12">
      <WorkspaceHeader
        section="LSAT Center"
        title="Analytics"
        description="Descriptive summaries of the attempts and study sessions you recorded. Each kind of attempt is summarized on its own, and nothing here predicts a future score."
      />

      <section
        aria-labelledby="range-h"
        className="bg-surface-muted border-border rounded-lg border p-4 sm:px-5"
      >
        <h2 id="range-h" className="font-sans text-sm font-bold">
          Date range<span className="text-fg-muted ml-2 font-normal">{rangeLabel}</span>
        </h2>
        <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-4">
          <nav aria-label="Preset ranges" className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <Link
                key={p.key}
                href={`/lsat/analytics${qs({ range: p.key === "all" ? null : p.key })}`}
                aria-current={rangeKey === p.key ? "true" : undefined}
                className="border-border-strong bg-surface hover:border-fg aria-[current=true]:border-primary aria-[current=true]:bg-primary aria-[current=true]:text-on-primary rounded-full border px-3.5 py-1.5 text-xs font-semibold"
              >
                {p.label}
              </Link>
            ))}
          </nav>
          <form method="get" className="flex flex-wrap items-end gap-3">
            <Field label="From" htmlFor="r-from">
              <Input id="r-from" name="from" type="date" defaultValue={range.from ?? ""} />
            </Field>
            <Field label="To" htmlFor="r-to">
              <Input id="r-to" name="to" type="date" defaultValue={range.to ?? ""} />
            </Field>
            <button type="submit" className={buttonClass("secondary")}>
              Apply
            </button>
          </form>
        </div>
        {rangeKey !== "all" ? (
          <p className="text-fg-muted mt-3 text-xs">
            Attempts without a test date are left out when a date range is set.
          </p>
        ) : null}
      </section>

      <WorkspaceSection
        id="kinds"
        title="Statistics by kind"
        description="Official, practice, diagnostic and simulated attempts are never combined."
      >
        <div className="grid gap-4 md:grid-cols-2">
          {summaries.map((s) => (
            <KindSummaryBlock
              key={s.kind}
              summary={s}
              detailed
              rangeLabel={rangeKey === "all" ? undefined : "in this date range"}
            />
          ))}
        </div>
        <p className="text-fg-muted mt-3 text-xs">
          Only completed attempts with a scaled score are counted. &ldquo;First → latest&rdquo; is
          the latest dated score minus the first dated score in the range. Volatility is the sample
          standard deviation and is shown only with at least three scored attempts.
        </p>
      </WorkspaceSection>

      <WorkspaceSection
        id="history"
        title="Score history"
        description="One series per kind, each with its own color, marker and line style. The dotted line is your target."
      >
        {hasScores ? (
          <ScoreTrendChart attempts={attempts} range={range} target={target?.targetScore ?? null} />
        ) : (
          <EmptyState
            title="No dated, scored attempts in this range"
            action={<ButtonLink href="/lsat/scores#add">Add an attempt</ButtonLink>}
          >
            Charts appear once you record completed attempts with a test date and score.
          </EmptyState>
        )}
      </WorkspaceSection>

      <PracticeSection progression={progression} />

      <ComparisonSection comparisons={comparisons} />

      <SectionAccuracySection accuracy={accuracy} />

      <TimingSection timing={timing} />

      <MinutesSection weeks={weeks} goal={goal} />
    </div>
  );
}
