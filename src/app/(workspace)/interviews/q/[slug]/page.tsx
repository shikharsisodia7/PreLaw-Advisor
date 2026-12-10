import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CATEGORY_LABELS } from "@/lib/interviews/bank";
import { requireUser } from "@/lib/session";
import { applicationOptions } from "@/server/finance";
import { getQuestionBySlug, listAnswers } from "@/server/interviews";
import { InterviewAnswerForm } from "@/components/planning/interview-answer-form";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { deleteAnswerForm, practiceAnswerForm, saveAnswerForm } from "../../form-actions";

export const metadata: Metadata = { title: "Interview question" };
export const dynamic = "force-dynamic";

export default async function QuestionPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/interviews/q/${slug}`);
  const q = await getQuestionBySlug(slug);
  if (!q) notFound();
  const [all, apps] = await Promise.all([listAnswers(user.id), applicationOptions(user.id)]);
  const answers = all.filter((a) => a.questionId === q.id);
  const back = `/interviews/q/${q.slug}`;
  const appLabel = new Map(apps.map((a) => [a.id, a.label]));
  const used = answers.map((a) => a.applicationId).filter((x): x is string => !!x);
  const hasGeneral = answers.some((a) => !a.applicationId);
  const canAddMore = !hasGeneral || apps.some((a) => !used.includes(a.id));

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section={`Interview preparation · ${CATEGORY_LABELS[q.category]}`}
        title={q.prompt}
        description="A general practice prompt written by PreLaw Advisor. It is not attributed to any school."
        actions={
          <Link href="/interviews" className="link text-sm">
            All questions
          </Link>
        }
      />
      <FlashMessage sp={sp} />
      {q.status === "retired" ? <Badge>Retired from the bank; your answers are kept</Badge> : null}
      {q.guidance ? (
        <WorkspaceSection id="guidance" title="How to prepare">
          <p className="text-[0.9375rem]">{q.guidance}</p>
          <p className="t-meta mt-2">
            Your answer should be your own. Facts about a school belong in it only after you check
            them on the school&rsquo;s own site.
          </p>
        </WorkspaceSection>
      ) : null}

      {answers.map((a, i) => (
        <WorkspaceSection
          key={a.id}
          id={`answer-${i}`}
          title={
            a.applicationId
              ? `Answer for ${appLabel.get(a.applicationId) ?? "an application"}`
              : "General answer"
          }
        >
          <InterviewAnswerForm
            idPrefix={`a${i}`}
            save={saveAnswerForm}
            practice={practiceAnswerForm}
            remove={deleteAnswerForm}
            answer={a}
            applications={apps}
            back={back}
            usedApplicationIds={used}
          />
        </WorkspaceSection>
      ))}

      {canAddMore ? (
        <WorkspaceSection
          id="new-answer"
          title={answers.length ? "Add an answer for another application" : "Your answer"}
          description={
            answers.length ? "Keep a separate version tailored to one application." : undefined
          }
        >
          <InterviewAnswerForm
            idPrefix="new"
            save={saveAnswerForm}
            questionId={q.id}
            applications={apps}
            back={back}
            usedApplicationIds={used}
          />
          {hasGeneral ? (
            <p className="t-meta mt-2">
              You already have a general answer; saving another general answer updates it.
            </p>
          ) : null}
        </WorkspaceSection>
      ) : null}
    </div>
  );
}
