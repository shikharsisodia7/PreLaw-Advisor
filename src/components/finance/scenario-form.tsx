import { DIRECT_UNSUB_GRAD_2026_27 } from "@/lib/finance/federal";
import { formatDateOnly } from "@/lib/deadlines";
import { MONEY_FIELDS } from "@/lib/finance/scenario";
import type { ApplicationOption, SchoolOption } from "@/server/finance";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { ApplyFederalRates } from "./apply-federal-rates";
import { ProvenanceBadge } from "./provenance";

export type ScenarioDefaults = {
  id?: string;
  name?: string;
  lawSchoolId?: string | null;
  applicationId?: string | null;
  years?: number;
  annualIncreasePct?: number | null;
  scholarshipConditional?: boolean;
  scholarshipConditions?: string | null;
  loanInterestRatePct?: number | null;
  loanOriginationFeePct?: number | null;
  repaymentYears?: number;
  prefillSource?: string | null;
  notes?: string | null;
} & Partial<Record<(typeof MONEY_FIELDS)[number]["name"], number | null>>;

const v = (x: number | null | undefined) => (x === null || x === undefined ? "" : String(x));

function SchoolSelect({
  id,
  name,
  schools,
  defaultValue,
  emptyLabel,
}: Readonly<{
  id: string;
  name: string;
  schools: SchoolOption[];
  defaultValue?: string | null;
  emptyLabel: string;
}>) {
  const mine = schools.filter((s) => s.group === "mine");
  const all = schools.filter((s) => s.group === "all");
  return (
    <Select id={id} name={name} defaultValue={defaultValue ?? ""}>
      <option value="">{emptyLabel}</option>
      {mine.length ? (
        <optgroup label="Your saved and application schools">
          {mine.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </optgroup>
      ) : null}
      {all.length ? (
        <optgroup label="All schools">
          {all.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </optgroup>
      ) : null}
    </Select>
  );
}

/** GET form that reloads the page with a school's published figures filled in. */
export function PrefillForm({
  path,
  schools,
  selected,
  residency,
  living,
  track,
}: Readonly<{
  path: string;
  schools: SchoolOption[];
  selected?: string | null;
  residency: string;
  living: string;
  track: string;
}>) {
  return (
    <form
      method="get"
      action={path}
      className="grid gap-3 sm:grid-cols-2 sm:items-end lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
    >
      <Field label="School" htmlFor="prefill">
        <SchoolSelect
          id="prefill"
          name="prefill"
          schools={schools}
          defaultValue={selected}
          emptyLabel="Choose a school"
        />
      </Field>
      <Field label="Track" htmlFor="track">
        <Select id="track" name="track" defaultValue={track}>
          <option value="full_time">Full-time</option>
          <option value="part_time">Part-time</option>
        </Select>
      </Field>
      <Field label="Tuition rate" htmlFor="res">
        <Select id="res" name="res" defaultValue={residency}>
          <option value="nonresident">Nonresident</option>
          <option value="resident">Resident</option>
        </Select>
      </Field>
      <Field label="Living estimate" htmlFor="living">
        <Select id="living" name="living" defaultValue={living}>
          <option value="off">Off campus</option>
          <option value="on">On campus</option>
          <option value="home">At home</option>
        </Select>
      </Field>
      <SubmitButton variant="secondary" pendingText="Loading…">
        Prefill
      </SubmitButton>
    </form>
  );
}

export function ScenarioForm({
  action,
  defaults,
  schools,
  applications,
  submitLabel,
}: Readonly<{
  action: (fd: FormData) => Promise<void>;
  defaults: ScenarioDefaults;
  schools: SchoolOption[];
  applications: ApplicationOption[];
  submitLabel: string;
}>) {
  const cost = MONEY_FIELDS.filter((f) => f.group === "cost");
  const aid = MONEY_FIELDS.filter((f) => f.group === "aid");
  const support = MONEY_FIELDS.filter((f) => f.group === "support");
  const fed = DIRECT_UNSUB_GRAD_2026_27;
  const money = (f: (typeof MONEY_FIELDS)[number]) => (
    <Field key={f.name} label={f.label} htmlFor={f.name}>
      <Input
        id={f.name}
        name={f.name}
        type="number"
        inputMode="numeric"
        min={0}
        max={f.max}
        step={1}
        defaultValue={v(defaults[f.name])}
        placeholder="0"
      />
    </Field>
  );
  return (
    <form action={action} className="space-y-8">
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <input type="hidden" name="prefillSource" value={defaults.prefillSource ?? ""} />

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="t-h3 mb-3 text-lg">Scenario</legend>
        <Field label="Name" htmlFor="name" required>
          <Input
            id="name"
            name="name"
            required
            maxLength={120}
            defaultValue={defaults.name ?? ""}
            placeholder="e.g. Fall 2027, living off campus"
          />
        </Field>
        <Field label="School (optional)" htmlFor="lawSchoolId">
          <SchoolSelect
            id="lawSchoolId"
            name="lawSchoolId"
            schools={schools}
            defaultValue={defaults.lawSchoolId}
            emptyLabel="No school"
          />
        </Field>
        <Field
          label="Linked application (optional)"
          htmlFor="applicationId"
          hint={applications.length ? undefined : "You have no applications yet."}
        >
          <Select
            id="applicationId"
            name="applicationId"
            defaultValue={defaults.applicationId ?? ""}
          >
            <option value="">None</option>
            {applications.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Years of study" htmlFor="years">
          <Select id="years" name="years" defaultValue={String(defaults.years ?? 3)}>
            {[1, 2, 3, 4, 5, 6].map((y) => (
              <option key={y} value={y}>
                {y} {y === 1 ? "year" : "years"}
              </option>
            ))}
          </Select>
        </Field>
        {defaults.prefillSource ? (
          <p className="t-meta sm:col-span-2">Prefilled from: {defaults.prefillSource}</p>
        ) : null}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="t-h3 mb-1 flex flex-wrap items-center gap-2 text-lg">
          Annual costs (first year)
          {defaults.prefillSource ? (
            <ProvenanceBadge kind="published">Prefilled from published figures</ProvenanceBadge>
          ) : null}
          <ProvenanceBadge kind="assumption" />
        </legend>
        <p className="t-meta sm:col-span-2 lg:col-span-4">
          Whole dollars per year. Leave a line blank if you do not know it yet; blank counts as $0.
        </p>
        {cost.map(money)}
        <Field
          label="Annual increase (%)"
          htmlFor="annualIncreasePct"
          hint="Your own assumption, applied to every cost line each year."
        >
          <Input
            id="annualIncreasePct"
            name="annualIncreasePct"
            type="number"
            min={0}
            max={20}
            step={0.01}
            defaultValue={v(defaults.annualIncreasePct)}
            placeholder="0"
          />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="t-h3 mb-1 flex flex-wrap items-center gap-2 text-lg">
          Scholarships and grants
          <ProvenanceBadge kind="assumption" />
        </legend>
        <p className="t-meta sm:col-span-2">
          Enter only offers you actually have. Nothing is assumed.
        </p>
        {aid.map(money)}
        <div className="sm:col-span-2">
          <Checkbox
            name="scholarshipConditional"
            defaultChecked={defaults.scholarshipConditional ?? false}
            label="The scholarship is conditional (it can be reduced or lost)"
          />
        </div>
        <Field
          label="Renewal conditions, in the award letter's words"
          htmlFor="scholarshipConditions"
          className="sm:col-span-2"
        >
          <Textarea
            id="scholarshipConditions"
            name="scholarshipConditions"
            maxLength={2000}
            defaultValue={defaults.scholarshipConditions ?? ""}
          />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="t-h3 mb-1 flex flex-wrap items-center gap-2 text-lg">
          Other resources
          <ProvenanceBadge kind="assumption" />
        </legend>
        {support.map(money)}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="t-h3 mb-1 flex flex-wrap items-center gap-2 text-lg">
          Loan assumptions
          <ProvenanceBadge kind="assumption" />
        </legend>
        <div className="border-border bg-surface-muted rounded-md border px-4 py-3 text-sm sm:col-span-3">
          <p>
            Suggestion: the 2026–27 federal Direct Unsubsidized Loan for graduate or professional
            students has a fixed rate of {fed.interestRatePct}% and a loan fee of{" "}
            {fed.originationFeePct}% (
            <a href={fed.sourceUrl} className="link" target="_blank" rel="noopener noreferrer">
              studentaid.gov
            </a>
            , read {formatDateOnly(fed.retrievedOn)}). Other loans have other terms.
          </p>
          <div className="mt-2">
            <ApplyFederalRates
              rateInputId="loanInterestRatePct"
              feeInputId="loanOriginationFeePct"
              rate={fed.interestRatePct}
              fee={fed.originationFeePct}
            />
          </div>
        </div>
        <Field
          label="Interest rate (%)"
          htmlFor="loanInterestRatePct"
          hint="Blank = repayment is not calculated."
        >
          <Input
            id="loanInterestRatePct"
            name="loanInterestRatePct"
            type="number"
            min={0}
            max={25}
            step={0.001}
            defaultValue={v(defaults.loanInterestRatePct)}
          />
        </Field>
        <Field label="Origination fee (%)" htmlFor="loanOriginationFeePct">
          <Input
            id="loanOriginationFeePct"
            name="loanOriginationFeePct"
            type="number"
            min={0}
            max={10}
            step={0.001}
            defaultValue={v(defaults.loanOriginationFeePct)}
          />
        </Field>
        <Field label="Repayment period (years)" htmlFor="repaymentYears">
          <Input
            id="repaymentYears"
            name="repaymentYears"
            type="number"
            min={1}
            max={30}
            step={1}
            defaultValue={String(defaults.repaymentYears ?? 10)}
          />
        </Field>
      </fieldset>

      <Field label="Notes" htmlFor="notes">
        <Textarea id="notes" name="notes" maxLength={4000} defaultValue={defaults.notes ?? ""} />
      </Field>

      <SubmitButton>{submitLabel}</SubmitButton>
    </form>
  );
}
