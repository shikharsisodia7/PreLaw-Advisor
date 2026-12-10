import type { TestFormat } from "@/db/schema/workspace";
import type { SectionRow } from "@/server/lsat";
import { DIFFICULTIES, DIFFICULTY_LABELS, SECTION_LABELS } from "@/lib/lsat/taxonomy";
import { allowedSectionTypes, MAX_SECTIONS } from "@/lib/lsat/validation";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

/**
 * Fields for one section result. The section-type list only offers Analytical Reasoning for an
 * attempt in the earlier (pre-August 2024) format; the server enforces the same rule.
 */
export function SectionFields({
  format,
  s,
  prefix,
  defaultPosition,
}: Readonly<{
  format: TestFormat;
  s?: SectionRow | null;
  prefix: string;
  defaultPosition?: number;
}>) {
  const id = (k: string) => `${prefix}-${k}`;
  const max = MAX_SECTIONS[format];
  const spent = s?.timeSpentSeconds ?? null;
  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Field label="Position" htmlFor={id("pos")} required>
        <Select
          id={id("pos")}
          name="position"
          defaultValue={String(s?.position ?? defaultPosition ?? 1)}
          required
        >
          {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              Section {n}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Section type" htmlFor={id("type")} required className="sm:col-span-2">
        <Select
          id={id("type")}
          name="sectionType"
          defaultValue={s?.sectionType ?? "logical_reasoning"}
          required
        >
          {allowedSectionTypes(format).map((t) => (
            <option key={t} value={t}>
              {SECTION_LABELS[t]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Questions" htmlFor={id("q")}>
        <Input
          id={id("q")}
          name="questionCount"
          type="number"
          inputMode="numeric"
          min={1}
          max={40}
          defaultValue={s?.questionCount ?? ""}
        />
      </Field>
      <Field label="Correct" htmlFor={id("c")}>
        <Input
          id={id("c")}
          name="correctCount"
          type="number"
          inputMode="numeric"
          min={0}
          max={40}
          defaultValue={s?.correctCount ?? ""}
        />
      </Field>
      <Field label="Unanswered" htmlFor={id("u")}>
        <Input
          id={id("u")}
          name="unansweredCount"
          type="number"
          inputMode="numeric"
          min={0}
          max={40}
          defaultValue={s?.unansweredCount ?? ""}
        />
      </Field>
      <fieldset className="sm:col-span-2">
        <legend className="text-fg mb-1.5 text-sm font-medium">Time spent</legend>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor={id("tm")}>
            Minutes spent
          </label>
          <Input
            id={id("tm")}
            name="timeSpentMinutes"
            type="number"
            inputMode="numeric"
            min={0}
            max={240}
            className="w-20"
            defaultValue={spent === null ? "" : Math.floor(spent / 60)}
          />
          <span className="text-fg-muted text-sm" aria-hidden>
            min
          </span>
          <label className="sr-only" htmlFor={id("ts")}>
            Seconds spent
          </label>
          <Input
            id={id("ts")}
            name="timeSpentSeconds"
            type="number"
            inputMode="numeric"
            min={0}
            max={59}
            className="w-20"
            defaultValue={spent === null ? "" : spent % 60}
          />
          <span className="text-fg-muted text-sm" aria-hidden>
            sec
          </span>
        </div>
      </fieldset>
      <Field label="Time limit (min)" htmlFor={id("tl")}>
        <Input
          id={id("tl")}
          name="timeLimitMinutes"
          type="number"
          inputMode="numeric"
          min={1}
          max={240}
          defaultValue={s?.timeLimitSeconds ? Math.round(s.timeLimitSeconds / 60) : ""}
        />
      </Field>
      <Field label="Finished?" htmlFor={id("done")}>
        <Select
          id={id("done")}
          name="completed"
          defaultValue={s?.completed === false ? "no" : "yes"}
        >
          <option value="yes">Finished</option>
          <option value="no">Not finished</option>
        </Select>
      </Field>
      <Field label="Difficulty" htmlFor={id("diff")} className="sm:col-span-2">
        <Select id={id("diff")} name="difficulty" defaultValue={s?.difficulty ?? ""}>
          <option value="">Not recorded</option>
          {DIFFICULTIES.map((d) => (
            <option key={d} value={d}>
              {DIFFICULTY_LABELS[d]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Notes" htmlFor={id("notes")} className="sm:col-span-3 lg:col-span-6">
        <Textarea
          id={id("notes")}
          name="notes"
          maxLength={2000}
          className="min-h-14"
          defaultValue={s?.notes ?? ""}
          placeholder="Your own observations. No question text."
        />
      </Field>
    </div>
  );
}
