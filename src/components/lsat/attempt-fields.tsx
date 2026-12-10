import type { AttemptRow } from "@/server/lsat";
import {
  ATTEMPT_KIND_LABELS,
  ATTEMPT_KINDS,
  ATTEMPT_STATUS_LABELS,
  ATTEMPT_STATUSES,
  TEST_FORMAT_LABELS,
  TEST_FORMATS,
} from "@/lib/lsat/taxonomy";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

const triValue = (b: boolean | null | undefined) => {
  if (b === true) return "yes";
  if (b === false) return "no";
  return "";
};

/**
 * The fields of an LSAT attempt, shared by the add form and the edit form. Every score is
 * typed in by the student; nothing is imported from LSAC.
 */
export function AttemptFields({
  a,
  prefix = "a",
  today,
}: Readonly<{
  a?: AttemptRow | null;
  prefix?: string;
  today: string;
}>) {
  const id = (k: string) => `${prefix}-${k}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Kind of attempt" htmlFor={id("kind")} required>
        <Select
          id={id("kind")}
          name="attemptKind"
          defaultValue={a?.attemptKind ?? "practice"}
          required
        >
          {ATTEMPT_KINDS.map((k) => (
            <option key={k} value={k}>
              {ATTEMPT_KIND_LABELS[k]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Test date" htmlFor={id("date")} required>
        <Input
          id={id("date")}
          name="testDate"
          type="date"
          required
          defaultValue={a?.testDate ?? today}
        />
      </Field>
      <Field label="Status" htmlFor={id("status")} required>
        <Select
          id={id("status")}
          name="attemptStatus"
          defaultValue={a?.attemptStatus ?? "completed"}
          required
        >
          {ATTEMPT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ATTEMPT_STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Scaled score (120–180)"
        htmlFor={id("score")}
        hint="Completed attempts only. Leave blank for an official test awaiting its score."
      >
        <Input
          id={id("score")}
          name="lsatScore"
          type="number"
          inputMode="numeric"
          min={120}
          max={180}
          step={1}
          defaultValue={a?.lsatScore ?? ""}
        />
      </Field>
      <Field
        label="Test format"
        htmlFor={id("format")}
        className="sm:col-span-2"
        hint="Analytical Reasoning was last given in June 2024. Official tests are checked against their date."
      >
        <Select id={id("format")} name="testFormat" defaultValue={a?.testFormat ?? "current"}>
          {TEST_FORMATS.map((f) => (
            <option key={f} value={f}>
              {TEST_FORMAT_LABELS[f]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Test name" htmlFor={id("name")} hint="For example, the practice test's number.">
        <Input id={id("name")} name="testName" maxLength={120} defaultValue={a?.testName ?? ""} />
      </Field>
      <Field label="Source or provider" htmlFor={id("provider")} hint="Where the test came from.">
        <Input
          id={id("provider")}
          name="provider"
          maxLength={120}
          defaultValue={a?.provider ?? ""}
        />
      </Field>
      <Field label="Timed?" htmlFor={id("timed")}>
        <Select id={id("timed")} name="timed" defaultValue={triValue(a?.timed)}>
          <option value="">Not recorded</option>
          <option value="yes">Timed</option>
          <option value="no">Untimed</option>
        </Select>
      </Field>
      <Field label="Argumentative Writing done?" htmlFor={id("writing")}>
        <Select
          id={id("writing")}
          name="writingCompleted"
          defaultValue={triValue(a?.writingCompleted)}
        >
          <option value="">Not recorded</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </Select>
      </Field>
      <Field
        label="Checked against (official only)"
        htmlFor={id("vsrc")}
        hint="For example, “My LSAC score report”."
      >
        <Input
          id={id("vsrc")}
          name="verificationSource"
          maxLength={200}
          defaultValue={a?.verificationSource ?? ""}
        />
      </Field>
      <Field label="Checked on (official only)" htmlFor={id("von")}>
        <Input id={id("von")} name="verifiedOn" type="date" defaultValue={a?.verifiedOn ?? ""} />
      </Field>
      <Field label="Notes" htmlFor={id("notes")} className="sm:col-span-2 lg:col-span-4">
        <Textarea
          id={id("notes")}
          name="notes"
          maxLength={4000}
          className="min-h-16"
          defaultValue={a?.notes ?? ""}
          placeholder="Conditions, how you felt, what to change next time. No question text."
        />
      </Field>
    </div>
  );
}
