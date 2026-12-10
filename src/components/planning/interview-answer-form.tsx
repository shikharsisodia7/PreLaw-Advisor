import { ANSWER_STATUSES, ANSWER_STATUS_LABELS } from "@/lib/interviews/bank";
import type { ApplicationOption } from "@/server/finance";
import type { Answer } from "@/server/interviews";
import { Field, Select, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";

type Action = (fd: FormData) => Promise<void>;

/** One answer: text, notes, status, optional application, plus practice and delete controls. */
export function InterviewAnswerForm({
  idPrefix,
  save,
  practice,
  remove,
  answer,
  questionId,
  applications,
  back,
  customQuestion,
  usedApplicationIds = [],
}: Readonly<{
  idPrefix: string;
  save: Action;
  practice?: Action;
  remove?: Action;
  answer?: Answer | null;
  questionId?: string | null;
  applications: ApplicationOption[];
  back: string;
  /** Show an editable custom-question field (custom answers only). */
  customQuestion?: string | null;
  /** Applications that already have an answer to this question (not offered again). */
  usedApplicationIds?: string[];
}>) {
  const id = (n: string) => `${idPrefix}-${n}`;
  const appChoices = applications.filter(
    (a) => a.id === answer?.applicationId || !usedApplicationIds.includes(a.id),
  );
  return (
    <div className="space-y-3">
      <form action={save} className="space-y-4">
        <input type="hidden" name="back" value={back} />
        {answer ? <input type="hidden" name="answerId" value={answer.id} /> : null}
        {questionId ? <input type="hidden" name="questionId" value={questionId} /> : null}
        {customQuestion !== undefined ? (
          <Field label="Your question" htmlFor={id("cq")} required>
            <Textarea
              id={id("cq")}
              name="customQuestion"
              required
              maxLength={500}
              className="min-h-16"
              defaultValue={customQuestion ?? ""}
            />
          </Field>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Status" htmlFor={id("status")}>
            <Select id={id("status")} name="status" defaultValue={answer?.status ?? "drafting"}>
              {ANSWER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ANSWER_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="For an application (optional)"
            htmlFor={id("app")}
            hint={applications.length ? undefined : "You have no applications yet."}
          >
            <Select id={id("app")} name="applicationId" defaultValue={answer?.applicationId ?? ""}>
              <option value="">General answer</option>
              {appChoices.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label="Your answer"
          htmlFor={id("answer")}
          hint="Up to 6,000 characters. Bullet points are fine."
        >
          <Textarea
            id={id("answer")}
            name="answer"
            maxLength={6000}
            className="min-h-40"
            defaultValue={answer?.answer ?? ""}
          />
        </Field>
        <Field label="Notes" htmlFor={id("notes")}>
          <Textarea
            id={id("notes")}
            name="notes"
            maxLength={3000}
            className="min-h-16"
            defaultValue={answer?.notes ?? ""}
          />
        </Field>
        <SubmitButton>{answer ? "Save answer" : "Save new answer"}</SubmitButton>
      </form>
      {answer && (practice || remove) ? (
        <div className="flex flex-wrap items-center gap-3">
          {practice ? (
            <form action={practice}>
              <input type="hidden" name="answerId" value={answer.id} />
              <input type="hidden" name="back" value={back} />
              <SubmitButton variant="secondary" size="sm" pendingText="Recording…">
                Mark practiced
              </SubmitButton>
            </form>
          ) : null}
          <span className="t-meta">
            Practiced {answer.practiceCount} {answer.practiceCount === 1 ? "time" : "times"}
            {answer.lastPracticedAt
              ? `, last on ${answer.lastPracticedAt.toLocaleDateString("en-US", { dateStyle: "medium" })}`
              : ""}
          </span>
          {remove ? (
            <form action={remove} className="ml-auto">
              <input type="hidden" name="answerId" value={answer.id} />
              <input type="hidden" name="back" value={back} />
              <ConfirmSubmit message="Delete this answer? This cannot be undone." variant="ghost">
                Delete
              </ConfirmSubmit>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
