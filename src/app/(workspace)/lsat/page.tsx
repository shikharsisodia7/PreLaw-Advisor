import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { daysBetween, shortDate } from "@/lib/lsat/dates";
import { minutesLabel } from "@/lib/lsat/form";
import { recurringCategories, signed, summarizeKind, targetGap } from "@/lib/lsat/stats";
import {
  ATTEMPT_KIND_LABELS,
  categoryLabel,
  mistakeLabel,
  SECTION_SHORT,
  STUDY_ACTIVITY_LABELS,
} from "@/lib/lsat/taxonomy";
import { loadOverview, toStat } from "@/server/lsat";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { ArrowLink } from "@/components/editorial/layout";
import { KindSummaryBlock } from "@/components/lsat/bits";

export const metadata: Metadata = { title: "LSAT Center" };
export const dynamic = "force-dynamic";

const LINKS = [
  { href: "/lsat/scores", title: "Score history", text: "Every attempt, with section results." },
  {
    href: "/lsat/analytics",
    title: "Analytics",
    text: "Trends by kind, sections, timing, study time.",
  },
  { href: "/lsat/target", title: "Target", text: "Goal score, test date and weekly routine." },
  { href: "/lsat/study", title: "Study plan", text: "Week and month calendar of sessions." },
  {
    href: "/lsat/journal",
    title: "Wrong-answer journal",
    text: "Patterns in the questions you miss.",
  },
  {
    href: "/lsat/schools",
    title: "Saved schools",
    text: "Your official score beside published figures.",
  },
  { href: "/lsat/report", title: "Report", text: "Print or save your history; download CSV." },
  { href: "/lsat-guide", title: "LSAT guide", text: "Format, scoring and policies, from LSAC." },
];

export default async function LsatOverviewPage() {
  const user = await requireUser("/lsat");
  const today = todayIn();
  const { attempts: rows, target, upcoming, overdue, journal } = await loadOverview(user.id, today);
  const attempts = rows.map(toStat);
  const official = summarizeKind(attempts, "official");
  const practice = summarizeKind(attempts, "practice");
  const diagnostic = summarizeKind(attempts, "diagnostic");
  const simulated = summarizeKind(attempts, "simulated");
  const scheduledTests = rows.filter(
    (a) => a.attemptStatus === "scheduled" && a.testDate && a.testDate >= today,
  );
  const recurring = recurringCategories(journal);
  const dueReviews = journal.filter((e) => !e.reviewed && e.reviewOn && e.reviewOn <= today).length;
  const tScore = target?.targetScore ?? null;
  const gapOfficial = targetGap(tScore, official.latest?.score);
  const gapPractice = targetGap(tScore, practice.latest?.score);
  const empty = rows.length === 0 && !target && !upcoming.length && !journal.length;

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="My workspace"
        title="LSAT Center"
        description="Record official and practice attempts, see your trends, plan study time and learn from missed questions. Every score here is one you entered."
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

      <WorkspaceSection
        id="scores"
        title="Scores by kind"
        description="Each kind is shown on its own. Practice scores never stand in for official ones."
        action={<ArrowLink href="/lsat/analytics">Full analytics</ArrowLink>}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <KindSummaryBlock summary={official} />
          <KindSummaryBlock summary={practice} />
          <KindSummaryBlock summary={diagnostic} />
          <KindSummaryBlock summary={simulated} />
        </div>
      </WorkspaceSection>

      <div className="grid gap-10 lg:grid-cols-2">
        <WorkspaceSection
          id="target"
          title="Target"
          action={<ArrowLink href="/lsat/target">{tScore ? "Edit" : "Set a target"}</ArrowLink>}
        >
          {tScore === null && !target?.targetTestDate ? (
            <p className="text-fg-muted text-sm">No target set.</p>
          ) : (
            <dl className="divide-border border-border divide-y border-y text-sm">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-fg-muted">Target score</dt>
                <dd className="num font-semibold">{tScore ?? "Not set"}</dd>
              </div>
              {target?.targetTestDate ? (
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-fg-muted">Planned test date</dt>
                  <dd>
                    {shortDate(target.targetTestDate)}{" "}
                    <span className="text-fg-muted">
                      (
                      {(() => {
                        const d = daysBetween(today, target.targetTestDate);
                        return d > 0 ? `${d} days away` : d === 0 ? "today" : `${-d} days ago`;
                      })()}
                      )
                    </span>
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-fg-muted">Gap to latest official</dt>
                <dd className="num">
                  {gapOfficial === null
                    ? "—"
                    : gapOfficial <= 0
                      ? "At or above target"
                      : `${signed(gapOfficial)} points`}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-fg-muted">Gap to latest practice</dt>
                <dd className="num">
                  {gapPractice === null
                    ? "—"
                    : gapPractice <= 0
                      ? "At or above target"
                      : `${signed(gapPractice)} points`}
                </dd>
              </div>
            </dl>
          )}
          {scheduledTests.length ? (
            <p className="mt-3 text-sm">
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
        </WorkspaceSection>

        <WorkspaceSection
          id="upcoming"
          title="Next study sessions"
          action={<ArrowLink href="/lsat/study">Calendar</ArrowLink>}
        >
          {upcoming.length ? (
            <ul className="divide-border border-border divide-y border-y text-sm">
              {upcoming.map((s) => (
                <li key={s.id} className="flex justify-between gap-4 py-2">
                  <span>
                    {STUDY_ACTIVITY_LABELS[s.activity]}
                    {s.sectionType ? ` (${SECTION_SHORT[s.sectionType]})` : ""}
                  </span>
                  <span className="text-fg-muted whitespace-nowrap">
                    {s.scheduledOn === today ? "Today" : shortDate(s.scheduledOn)} ·{" "}
                    {minutesLabel(s.plannedMinutes)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted text-sm">No upcoming sessions planned.</p>
          )}
          {overdue ? (
            <p className="text-warning mt-3 text-sm font-medium">
              {overdue} earlier session{overdue === 1 ? " is" : "s are"} still marked as planned.{" "}
              <Link href="/lsat/study#overdue" className="link">
                Update {overdue === 1 ? "it" : "them"}
              </Link>
            </p>
          ) : null}
        </WorkspaceSection>
      </div>

      <WorkspaceSection
        id="patterns"
        title="Recurring errors in your journal"
        description="Question categories and mistake types logged at least twice."
        action={<ArrowLink href="/lsat/journal">Journal</ArrowLink>}
      >
        {recurring.categories.length || recurring.mistakes.length ? (
          <div className="grid gap-6 sm:grid-cols-2">
            <ol className="space-y-1.5 text-sm">
              {recurring.categories.slice(0, 5).map((r) => (
                <li key={`${r.section}-${r.key}`} className="flex justify-between gap-3">
                  <span>
                    {categoryLabel(r.key)}{" "}
                    <span className="text-fg-muted text-xs">({SECTION_SHORT[r.section!]})</span>
                  </span>
                  <span className="num font-semibold">{r.count}</span>
                </li>
              ))}
              {!recurring.categories.length ? (
                <li className="text-fg-muted">No repeated categories yet.</li>
              ) : null}
            </ol>
            <ol className="space-y-1.5 text-sm">
              {recurring.mistakes.slice(0, 5).map((r) => (
                <li key={r.key} className="flex justify-between gap-3">
                  <span>{mistakeLabel(r.key)}</span>
                  <span className="num font-semibold">{r.count}</span>
                </li>
              ))}
              {!recurring.mistakes.length ? (
                <li className="text-fg-muted">No repeated mistake types yet.</li>
              ) : null}
            </ol>
          </div>
        ) : (
          <p className="text-fg-muted text-sm">
            {journal.length
              ? "No category or mistake type has been logged twice yet."
              : "No journal entries yet."}
          </p>
        )}
        {dueReviews ? (
          <p className="mt-3 text-sm">
            <Link href="/lsat/journal?due=1&reviewed=no" className="link font-semibold">
              {dueReviews} entr{dueReviews === 1 ? "y is" : "ies are"} due for review
            </Link>
          </p>
        ) : null}
      </WorkspaceSection>

      <WorkspaceSection id="links" title="In the LSAT Center">
        <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="link font-semibold">
                {l.title}
              </Link>
              <p className="text-fg-muted text-sm">{l.text}</p>
            </li>
          ))}
        </ul>
      </WorkspaceSection>
    </div>
  );
}
