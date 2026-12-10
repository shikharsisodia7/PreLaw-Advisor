import type { JournalRow } from "@/server/lsat";
import { shortDate } from "@/lib/lsat/dates";
import {
  ATTEMPT_KIND_LABELS,
  MISTAKE_TYPES,
  QUESTION_CATEGORIES,
  SECTION_LABELS,
  SECTION_TYPES,
} from "@/lib/lsat/taxonomy";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

export type AttemptOption = {
  id: string;
  testDate: string | null;
  attemptKind: keyof typeof ATTEMPT_KIND_LABELS;
  testName: string | null;
};

export function attemptOptionLabel(a: AttemptOption) {
  const testPart = a.testName ? ` · ${a.testName}` : "";
  return `${shortDate(a.testDate)} · ${ATTEMPT_KIND_LABELS[a.attemptKind]}${testPart}`;
}

/** Category options grouped by section. The server checks the category matches the section. */
export function CategoryOptions() {
  return (
    <>
      <option value="">Not categorized</option>
      {(["logical_reasoning", "reading_comprehension", "analytical_reasoning"] as const).map(
        (s) => (
          <optgroup
            key={s}
            label={
              s === "analytical_reasoning"
                ? `${SECTION_LABELS[s]} (earlier format)`
                : SECTION_LABELS[s]
            }
          >
            {QUESTION_CATEGORIES[s]
              .filter((c) => c.key !== "other")
              .map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
          </optgroup>
        ),
      )}
      <option value="other">Other or not sure</option>
    </>
  );
}

export function JournalFields({
  e,
  prefix,
  attempts,
  today,
}: Readonly<{
  e?: JournalRow | null;
  prefix: string;
  attempts: AttemptOption[];
  today: string;
}>) {
  const id = (k: string) => `${prefix}-${k}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Date" htmlFor={id("date")} required>
        <Input
          id={id("date")}
          name="entryDate"
          type="date"
          required
          defaultValue={e?.entryDate ?? today}
        />
      </Field>
      <Field label="Section" htmlFor={id("section")} required>
        <Select
          id={id("section")}
          name="sectionType"
          defaultValue={e?.sectionType ?? "logical_reasoning"}
        >
          {SECTION_TYPES.map((s) => (
            <option key={s} value={s}>
              {SECTION_LABELS[s]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Linked attempt" htmlFor={id("attempt")}>
        <Select id={id("attempt")} name="testScoreId" defaultValue={e?.testScoreId ?? ""}>
          <option value="">None</option>
          {attempts.map((a) => (
            <option key={a.id} value={a.id}>
              {attemptOptionLabel(a)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Question number" htmlFor={id("qnum")}>
        <Input
          id={id("qnum")}
          name="questionNumber"
          type="number"
          min={1}
          max={40}
          defaultValue={e?.questionNumber ?? ""}
        />
      </Field>
      <Field
        label="Test name"
        htmlFor={id("test")}
        hint="If the test is not one of your recorded attempts."
      >
        <Input id={id("test")} name="testName" maxLength={120} defaultValue={e?.testName ?? ""} />
      </Field>
      <Field label="Question type" htmlFor={id("cat")}>
        <Select id={id("cat")} name="questionCategory" defaultValue={e?.questionCategory ?? ""}>
          <CategoryOptions />
        </Select>
      </Field>
      <Field label="Reason for the miss" htmlFor={id("mistake")}>
        <Select id={id("mistake")} name="mistakeType" defaultValue={e?.mistakeType ?? ""}>
          <option value="">Not recorded</option>
          {MISTAKE_TYPES.map((m) => (
            <option key={m.key} value={m.key}>
              {m.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Review again on" htmlFor={id("review")}>
        <Input id={id("review")} name="reviewOn" type="date" defaultValue={e?.reviewOn ?? ""} />
      </Field>
      <Field
        label="Why I chose my answer"
        htmlFor={id("why")}
        className="sm:col-span-2"
        hint="Up to 2,000 characters, in your own words."
      >
        <Textarea
          id={id("why")}
          name="whyChosen"
          maxLength={2000}
          defaultValue={e?.whyChosen ?? ""}
        />
      </Field>
      <Field
        label="Why the right answer is right"
        htmlFor={id("right")}
        className="sm:col-span-2"
        hint="Up to 2,000 characters, in your own words."
      >
        <Textarea
          id={id("right")}
          name="correctReasoning"
          maxLength={2000}
          defaultValue={e?.correctReasoning ?? ""}
        />
      </Field>
      <Field
        label="Lesson for next time"
        htmlFor={id("lesson")}
        className="sm:col-span-2 lg:col-span-4"
      >
        <Textarea
          id={id("lesson")}
          name="lesson"
          maxLength={1000}
          className="min-h-16"
          defaultValue={e?.lesson ?? ""}
        />
      </Field>
    </div>
  );
}
