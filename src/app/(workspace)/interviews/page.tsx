import type { Metadata } from "next";
import Link from "next/link";
import {
  ANSWER_STATUSES,
  ANSWER_STATUS_LABELS,
  CATEGORY_LABELS,
  INTERVIEW_CATEGORIES,
  type AnswerStatus,
} from "@/lib/interviews/bank";
import { requireUser } from "@/lib/session";
import { applicationOptions } from "@/server/finance";
import { listAnswers, listQuestions } from "@/server/interviews";
import { Badge, type Tone } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { StatGrid } from "@/components/workspace/filter-tabs";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { addCustomQuestionForm, practiceQuestionForm } from "./form-actions";

export const metadata: Metadata = { title: "Interview preparation" };
export const dynamic = "force-dynamic";

const TONE: Record<AnswerStatus, Tone> = {
  not_started: "neutral",
  drafting: "info",
  practiced: "primary",
  confident: "success",
};

/** The furthest-along status among several answers to one question. */
function best(statuses: AnswerStatus[]): AnswerStatus {
  let i = 0;
  for (const s of statuses) i = Math.max(i, ANSWER_STATUSES.indexOf(s));
  return ANSWER_STATUSES[i]!;
}

/** The value when it is one of the allowed options, otherwise "" (no filter). */
function pickFilter(value: string | undefined, allowed: readonly string[]): string {
  return value && allowed.includes(value) ? value : "";
}

/** This page's address with the active filters, for returning after a form posts. */
function backPath(filtered: boolean, category: string, status: string): string {
  if (!filtered) return "/interviews";
  const query = new URLSearchParams({
    ...(category ? { category } : {}),
    ...(status ? { status } : {}),
  });
  return `/interviews?${query}`;
}

function BankEmpty({ hasQuestions }: Readonly<{ hasQuestions: boolean }>) {
  if (!hasQuestions) {
    return (
      <EmptyState title="No practice questions yet">
        The question bank is published with <code>npm run data:interview-questions</code>.
      </EmptyState>
    );
  }
  return (
    <EmptyState
      title="No questions match these filters"
      action={
        <Link href="/interviews" className="link">
          Clear filters
        </Link>
      }
    />
  );
}

export default async function InterviewsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/interviews");
  const [questions, answers, apps] = await Promise.all([
    listQuestions(),
    listAnswers(user.id),
    applicationOptions(user.id),
  ]);
  const category = pickFilter(sp.category, INTERVIEW_CATEGORIES);
  const status = pickFilter(sp.status, ANSWER_STATUSES);

  const byQuestion = new Map<string, typeof answers>();
  for (const a of answers)
    if (a.questionId) byQuestion.set(a.questionId, [...(byQuestion.get(a.questionId) ?? []), a]);
  const custom = answers.filter((a) => !a.questionId);
  const qStatus = (id: string): AnswerStatus => {
    const list = byQuestion.get(id);
    return list?.length ? best(list.map((a) => a.status)) : "not_started";
  };
  const practiceCount = (id: string) =>
    (byQuestion.get(id) ?? []).reduce((s, a) => s + a.practiceCount, 0);

  const filtered = questions.filter(
    (q) => (!category || q.category === category) && (!status || qStatus(q.id) === status),
  );
  const counts = Object.fromEntries(ANSWER_STATUSES.map((s) => [s, 0])) as Record<
    AnswerStatus,
    number
  >;
  for (const q of questions) counts[qStatus(q.id)]++;
  for (const a of custom) counts[a.status]++;
  const sessions = answers.reduce((s, a) => s + a.practiceCount, 0);
  const total = questions.length + custom.length;
  const back = backPath(Boolean(sp.category || sp.status), category, status);

  return (
    <div className="space-y-9">
      <WorkspaceHeader
        section="My Applications"
        title="Interview preparation"
        description="Practice prompts written by PreLaw Advisor, grouped by theme. They are general practice and are not questions any particular school is known to ask."
        actions={
          <ButtonLink href="/advisor" variant="secondary">
            AI-generated practice with the advisor
          </ButtonLink>
        }
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection id="progress" title="Your progress">
        {total ? (
          <StatGrid
            items={[
              ...ANSWER_STATUSES.map((s) => ({ label: ANSWER_STATUS_LABELS[s], value: counts[s] })),
              { label: "Practice sessions logged", value: sessions },
            ]}
          />
        ) : (
          <p className="text-fg-muted text-sm">The question bank has not been published yet.</p>
        )}
        <p className="t-meta mt-3">
          Counts cover {questions.length} bank questions and {custom.length} of your own. A question
          counts once, at its furthest-along answer.
        </p>
      </WorkspaceSection>

      <WorkspaceSection id="bank" title="Question bank">
        <form
          method="get"
          action="/interviews"
          className="bg-surface-muted border-border mb-6 grid gap-4 rounded-lg border p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <Field label="Theme" htmlFor="category">
            <Select id="category" name="category" defaultValue={category}>
              <option value="">All themes</option>
              {INTERVIEW_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="status">
            <Select id="status" name="status" defaultValue={status}>
              <option value="">Any status</option>
              {ANSWER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ANSWER_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
          <SubmitButton variant="secondary" pendingText="Filtering…">
            Filter
          </SubmitButton>
        </form>

        {filtered.length === 0 ? (
          <BankEmpty hasQuestions={questions.length > 0} />
        ) : (
          <div className="space-y-8">
            {INTERVIEW_CATEGORIES.filter((c) => filtered.some((q) => q.category === c)).map((c) => (
              <section key={c} aria-labelledby={`cat-${c}`}>
                <h3 id={`cat-${c}`} className="font-bold">
                  {CATEGORY_LABELS[c]}
                </h3>
                <ul className="divide-border border-border mt-2 divide-y rounded-lg border">
                  {filtered
                    .filter((q) => q.category === c)
                    .map((q) => {
                      const st = qStatus(q.id);
                      const n = practiceCount(q.id);
                      return (
                        <li
                          key={q.id}
                          className="hover:bg-surface-muted flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
                        >
                          <Link
                            href={`/interviews/q/${q.slug}`}
                            className="min-w-0 flex-1 font-medium hover:underline"
                          >
                            {q.prompt}
                          </Link>
                          <Badge tone={TONE[st]}>{ANSWER_STATUS_LABELS[st]}</Badge>
                          <span className="t-meta whitespace-nowrap">
                            {n} {n === 1 ? "session" : "sessions"}
                          </span>
                          <form action={practiceQuestionForm}>
                            <input type="hidden" name="questionId" value={q.id} />
                            <input type="hidden" name="back" value={back} />
                            <SubmitButton
                              variant="ghost"
                              size="sm"
                              pendingText="Recording…"
                              aria-label={`Mark practiced: ${q.prompt}`}
                            >
                              Mark practiced
                            </SubmitButton>
                          </form>
                        </li>
                      );
                    })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </WorkspaceSection>

      <WorkspaceSection id="custom" title="Your own questions">
        {custom.length ? (
          <ul className="divide-border border-border mb-6 divide-y rounded-lg border">
            {custom.map((a) => (
              <li
                key={a.id}
                className="hover:bg-surface-muted flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
              >
                <Link
                  href={`/interviews/a/${a.id}`}
                  className="min-w-0 flex-1 font-medium hover:underline"
                >
                  {a.customQuestion}
                </Link>
                <Badge tone={TONE[a.status]}>{ANSWER_STATUS_LABELS[a.status]}</Badge>
                <span className="t-meta whitespace-nowrap">
                  {a.practiceCount} {a.practiceCount === 1 ? "session" : "sessions"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted mb-4 text-sm">
            Add a question you want to prepare for, such as one from a school&rsquo;s own interview
            instructions or one your advisor suggested.
          </p>
        )}
        <form
          action={addCustomQuestionForm}
          className="border-border grid gap-4 rounded-lg border p-4 sm:grid-cols-[2fr_1fr_auto] sm:items-end sm:p-5"
        >
          <Field label="New question" htmlFor="customQuestion" required>
            <Textarea
              id="customQuestion"
              name="customQuestion"
              required
              maxLength={500}
              className="min-h-16"
            />
          </Field>
          <Field label="For an application (optional)" htmlFor="customApp">
            <Select id="customApp" name="applicationId" defaultValue="">
              <option value="">General</option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
          <SubmitButton>Add question</SubmitButton>
        </form>
      </WorkspaceSection>

      <WorkspaceSection id="ai" title="Practice with the AI advisor">
        <p className="text-sm">
          The{" "}
          <Link href="/advisor" className="link">
            AI advisor
          </Link>{" "}
          can generate practice questions and react to your answers. Its questions are AI-generated
          practice: they are not questions any school is known to use, and its feedback is not an
          evaluation by a school.
        </p>
      </WorkspaceSection>
    </div>
  );
}
