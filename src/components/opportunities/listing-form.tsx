import type { ReactNode } from "react";
import { STATES } from "@/lib/geo";
import {
  AUTHORITY_LABELS,
  AVAILABILITIES,
  AVAILABILITY_LABELS,
  CATEGORY_LABELS,
  CLASS_YEARS,
  CLASS_YEAR_LABELS,
  COMMITMENTS,
  COMMITMENT_LABELS,
  COMPENSATIONS,
  COMPENSATION_LABELS,
  DEADLINE_KINDS,
  DEADLINE_KIND_LABELS,
  EMPLOYER_TYPES,
  EMPLOYER_TYPE_LABELS,
  OPPORTUNITY_CATEGORIES,
  TERMS,
  TERM_LABELS,
  UNDERGRAD_ELIGIBLE,
  UNDERGRAD_LABELS,
  WORK_MODES,
  WORK_MODE_LABELS,
  RECURRENCES,
  RECURRENCE_LABELS,
} from "@/lib/opportunities/labels";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";

export type ListingDefaults = Partial<{
  organization: string | null;
  title: string | null;
  description: string | null;
  category: string;
  employerType: string;
  city: string | null;
  state: string | null;
  country: string;
  workMode: string;
  compensation: string;
  compensationText: string | null;
  terms: string[];
  commitment: string;
  eligibilityText: string | null;
  classYears: string[];
  undergradEligible: string;
  majorRequirements: string | null;
  experienceRequirements: string | null;
  deadlineKind: string;
  deadline: string | null;
  deadlineText: string | null;
  cycle?: string | null;
  recurrence?: string | null;
  applicationUrl: string | null;
  sourceUrl: string | null;
  sourceId: string | null;
  sourceAuthority: number | null;
  evidenceExcerpt: string | null;
  availability: string;
  practiceAreaIds: string[];
}>;

function Group({ legend, children }: Readonly<{ legend: string; children: ReactNode }>) {
  return (
    <fieldset className="border-border space-y-4 border-t pt-4">
      <legend className="t-eyebrow text-fg-muted pr-2">{legend}</legend>
      {children}
    </fieldset>
  );
}

function CheckGroup({
  name,
  legend,
  options,
  selected,
  labels,
}: Readonly<{
  name: string;
  legend: string;
  options: readonly string[];
  selected: string[];
  labels: Record<string, string>;
}>) {
  return (
    <fieldset>
      <legend className="text-fg mb-1.5 block text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {options.map((o) => (
          <Checkbox
            key={o}
            name={name}
            value={o}
            defaultChecked={selected.includes(o)}
            label={labels[o] ?? o}
          />
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Every listing field. Values come from the official page a reviewer read; anything the page
 * does not say stays "Not published" or empty.
 */
export function ListingFields({
  d,
  sources,
  areas,
}: Readonly<{
  d: ListingDefaults;
  sources: { id: string; organization: string; name: string; authorityLevel: number }[];
  areas: { id: string; name: string }[];
}>) {
  const v = (x: string | null | undefined) => x ?? "";
  return (
    <div className="space-y-6">
      <Group legend="What it is">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Organization" htmlFor="organization" required>
            <Input
              id="organization"
              name="organization"
              required
              maxLength={200}
              defaultValue={v(d.organization)}
            />
          </Field>
          <Field label="Title (as the organization names it)" htmlFor="title" required>
            <Input id="title" name="title" required maxLength={200} defaultValue={v(d.title)} />
          </Field>
          <Field label="Category" htmlFor="category" required>
            <Select id="category" name="category" required defaultValue={d.category ?? ""}>
              <option value="" disabled>
                Choose…
              </option>
              {OPPORTUNITY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Employer type" htmlFor="employerType" required>
            <Select
              id="employerType"
              name="employerType"
              required
              defaultValue={d.employerType ?? ""}
            >
              <option value="" disabled>
                Choose…
              </option>
              {EMPLOYER_TYPES.map((c) => (
                <option key={c} value={c}>
                  {EMPLOYER_TYPE_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label="Description"
          htmlFor="description"
          required
          hint="Plain-language summary in your own words, from the official page. No quotes longer than the evidence excerpt."
        >
          <Textarea
            id="description"
            name="description"
            required
            maxLength={6000}
            rows={5}
            defaultValue={v(d.description)}
          />
        </Field>
        <Field
          label="Areas of law (optional)"
          htmlFor="practiceAreaIds"
          hint="Hold Ctrl/Cmd to choose several (up to 10)."
        >
          <Select
            id="practiceAreaIds"
            name="practiceAreaIds"
            multiple
            className="h-36"
            defaultValue={d.practiceAreaIds ?? []}
          >
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
      </Group>

      <Group legend="Where and when">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="City" htmlFor="city">
            <Input id="city" name="city" maxLength={100} defaultValue={v(d.city)} />
          </Field>
          <Field label="State" htmlFor="state">
            <Select id="state" name="state" defaultValue={d.state ?? ""}>
              <option value="">Not published / not U.S.</option>
              {Object.entries(STATES).map(([code, s]) => (
                <option key={code} value={code}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Country (two letters)" htmlFor="country">
            <Input id="country" name="country" maxLength={2} defaultValue={d.country ?? "US"} />
          </Field>
          <Field label="Work mode" htmlFor="workMode">
            <Select id="workMode" name="workMode" defaultValue={d.workMode ?? "unknown"}>
              {WORK_MODES.map((m) => (
                <option key={m} value={m}>
                  {WORK_MODE_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Commitment" htmlFor="commitment">
            <Select id="commitment" name="commitment" defaultValue={d.commitment ?? "unknown"}>
              {COMMITMENTS.map((m) => (
                <option key={m} value={m}>
                  {COMMITMENT_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <CheckGroup
          name="terms"
          legend="Terms offered"
          options={TERMS}
          selected={d.terms ?? []}
          labels={TERM_LABELS}
        />
      </Group>

      <Group legend="Eligibility">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Undergraduate eligibility" htmlFor="undergradEligible">
            <Select
              id="undergradEligible"
              name="undergradEligible"
              defaultValue={d.undergradEligible ?? "unclear"}
            >
              {UNDERGRAD_ELIGIBLE.map((m) => (
                <option key={m} value={m}>
                  {UNDERGRAD_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <CheckGroup
          name="classYears"
          legend="Class years the page names"
          options={CLASS_YEARS}
          selected={d.classYears ?? []}
          labels={CLASS_YEAR_LABELS}
        />
        <Field label="Eligibility (from the page)" htmlFor="eligibilityText">
          <Textarea
            id="eligibilityText"
            name="eligibilityText"
            maxLength={3000}
            defaultValue={v(d.eligibilityText)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Major requirements (leave empty if none stated)"
            htmlFor="majorRequirements"
          >
            <Textarea
              id="majorRequirements"
              name="majorRequirements"
              maxLength={1000}
              defaultValue={v(d.majorRequirements)}
            />
          </Field>
          <Field
            label="Experience requirements (leave empty if none stated)"
            htmlFor="experienceRequirements"
          >
            <Textarea
              id="experienceRequirements"
              name="experienceRequirements"
              maxLength={1000}
              defaultValue={v(d.experienceRequirements)}
            />
          </Field>
        </div>
      </Group>

      <Group legend="Compensation and deadline">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Compensation" htmlFor="compensation" hint="Only what the page publishes.">
            <Select
              id="compensation"
              name="compensation"
              defaultValue={d.compensation ?? "not_published"}
            >
              {COMPENSATIONS.map((m) => (
                <option key={m} value={m}>
                  {COMPENSATION_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Compensation details (as published)" htmlFor="compensationText">
            <Input
              id="compensationText"
              name="compensationText"
              maxLength={500}
              defaultValue={v(d.compensationText)}
            />
          </Field>
          <Field label="Deadline type" htmlFor="deadlineKind">
            <Select
              id="deadlineKind"
              name="deadlineKind"
              defaultValue={d.deadlineKind ?? "not_published"}
            >
              {DEADLINE_KINDS.map((m) => (
                <option key={m} value={m}>
                  {DEADLINE_KIND_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Deadline date (fixed only)"
            htmlFor="deadline"
            hint="Date only, as published."
          >
            <Input id="deadline" name="deadline" type="date" defaultValue={v(d.deadline)} />
          </Field>
        </div>
        <Field label="Deadline wording (as published, optional)" htmlFor="deadlineText">
          <Input
            id="deadlineText"
            name="deadlineText"
            maxLength={300}
            defaultValue={v(d.deadlineText)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Application cycle (as published, optional)"
            htmlFor="cycle"
            hint="For example “Summer 2027”. The same program in another cycle is a separate listing."
          >
            <Input id="cycle" name="cycle" maxLength={60} defaultValue={v(d.cycle ?? null)} />
          </Field>
          <Field
            label="Program schedule"
            htmlFor="recurrence"
            hint="A recurring program is never shown as accepting unless its current cycle is verified open."
          >
            <Select id="recurrence" name="recurrence" defaultValue={d.recurrence ?? "unknown"}>
              {RECURRENCES.map((m) => (
                <option key={m} value={m}>
                  {RECURRENCE_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label="Availability"
          htmlFor="availability"
          hint="“Accepting applications” requires a verification and is shown only while it is recent."
        >
          <Select id="availability" name="availability" defaultValue={d.availability ?? "unknown"}>
            {AVAILABILITIES.map((m) => (
              <option key={m} value={m}>
                {AVAILABILITY_LABELS[m]}
              </option>
            ))}
          </Select>
        </Field>
      </Group>

      <Group legend="Provenance">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Official application URL" htmlFor="applicationUrl" hint="http(s) only.">
            <Input
              id="applicationUrl"
              name="applicationUrl"
              type="url"
              maxLength={1000}
              defaultValue={v(d.applicationUrl)}
            />
          </Field>
          <Field label="Source URL (the page you read)" htmlFor="sourceUrl" required>
            <Input
              id="sourceUrl"
              name="sourceUrl"
              type="url"
              required
              maxLength={1000}
              defaultValue={v(d.sourceUrl)}
            />
          </Field>
          <Field label="Registry source" htmlFor="sourceId" hint="Sets the re-verification window.">
            <Select id="sourceId" name="sourceId" defaultValue={d.sourceId ?? ""}>
              <option value="">None</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.organization} — {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Source authority" htmlFor="sourceAuthority" required>
            <Select
              id="sourceAuthority"
              name="sourceAuthority"
              required
              defaultValue={d.sourceAuthority ? String(d.sourceAuthority) : ""}
            >
              <option value="" disabled>
                Choose…
              </option>
              {Object.entries(AUTHORITY_LABELS).map(([k, l]) => (
                <option key={k} value={k}>
                  {k} — {l}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label="Evidence excerpt"
          htmlFor="evidenceExcerpt"
          hint="A short verbatim sentence from the official page that supports the listing. Re-verification checks it is still there."
        >
          <Textarea
            id="evidenceExcerpt"
            name="evidenceExcerpt"
            maxLength={2000}
            defaultValue={v(d.evidenceExcerpt)}
          />
        </Field>
      </Group>
    </div>
  );
}

/** "I read the official application page on <date>" confirmation. */
export function ConfirmReadFields({
  today,
  required = false,
}: Readonly<{
  today: string;
  required?: boolean;
}>) {
  return (
    <fieldset className="border-warning/40 bg-warning-soft space-y-3 rounded-md border p-4">
      <legend className="px-1 text-sm font-semibold">Verification</legend>
      <Checkbox
        name="confirmRead"
        required={required}
        label="I read the official application page and checked every field above against it."
      />
      <Field label="Date I read the page" htmlFor="readOn">
        <Input
          id="readOn"
          name="readOn"
          type="date"
          defaultValue={today}
          max={today}
          className="max-w-48"
        />
      </Field>
    </fieldset>
  );
}
