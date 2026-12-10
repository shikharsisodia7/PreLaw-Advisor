import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { applicationOptions } from "@/server/finance";
import { getAnswer } from "@/server/interviews";
import { InterviewAnswerForm } from "@/components/planning/interview-answer-form";
import { FlashMessage } from "@/components/ui/flash";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { deleteAnswerForm, practiceAnswerForm, saveAnswerForm } from "../../form-actions";

export const metadata: Metadata = { title: "Your interview question" };
export const dynamic = "force-dynamic";

export default async function CustomAnswerPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/interviews/a/${id}`);
  const a = await getAnswer(user.id, id);
  if (!a) notFound();
  const apps = await applicationOptions(user.id);
  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Interview preparation · Your own question"
        title={a.customQuestion ?? "Interview answer"}
        actions={
          <Link href={a.questionId ? "/interviews" : "/interviews#custom"} className="link text-sm">
            All questions
          </Link>
        }
      />
      <FlashMessage sp={sp} />
      <WorkspaceSection id="answer" title="Your answer">
        <InterviewAnswerForm
          idPrefix="c"
          save={saveAnswerForm}
          practice={practiceAnswerForm}
          remove={deleteAnswerForm}
          answer={a}
          applications={apps}
          back={`/interviews/a/${a.id}`}
          customQuestion={a.questionId ? undefined : a.customQuestion}
        />
      </WorkspaceSection>
    </div>
  );
}
