import { requestDataJob } from "@/server/actions/jobs";
import { Field, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";

export const JOB_LABELS: Record<string, string> = {
  aba509: "ABA Standard 509 (admissions, costs, demographics)",
  employment: "ABA employment outcomes",
  bar: "ABA bar passage",
  admissions: "Current-cycle admissions (school site, goes to review)",
  programs: "Programs and clinics (school site, goes to review)",
  "area-links": "Program-to-area-of-law candidates",
  verify: "Data health checks (all schools)",
  coverage: "Coverage report (all schools)",
};

/** Queue a data job. With `school`, the job is limited to that school where the job allows it. */
export function JobRequestForm({
  school,
  returnTo,
}: Readonly<{ school?: string; returnTo: string }>) {
  return (
    <form action={requestDataJob} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="returnTo" value={returnTo} />
      <Field label="Job" htmlFor={`job-${school ?? "all"}`} className="lg:col-span-2">
        <Select id={`job-${school ?? "all"}`} name="job" defaultValue="aba509">
          {Object.entries(JOB_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      {school ? (
        <input type="hidden" name="school" value={school} />
      ) : (
        <Field label="School slug (optional)" htmlFor="job-school">
          <Input id="job-school" name="school" pattern="[a-z0-9-]*" maxLength={120} />
        </Field>
      )}
      <Field label="Report year (ABA jobs)" htmlFor={`job-year-${school ?? "all"}`}>
        <Input
          id={`job-year-${school ?? "all"}`}
          name="year"
          inputMode="numeric"
          pattern="\d{4}"
          placeholder="latest"
        />
      </Field>
      <Field label="Reason" htmlFor={`job-reason-${school ?? "all"}`} className="lg:col-span-3">
        <Input
          id={`job-reason-${school ?? "all"}`}
          name="reason"
          maxLength={500}
          placeholder="e.g. issue report #12, ABA corrected its file"
        />
      </Field>
      <div className="flex items-end gap-4">
        <label className="flex h-11 items-center gap-2 text-sm whitespace-nowrap">
          <input type="checkbox" name="forceRefresh" className="h-4 w-4 accent-[var(--primary)]" />{" "}
          Re-fetch pages
        </label>
        <SubmitButton pendingText="Queuing…">Queue job</SubmitButton>
      </div>
    </form>
  );
}
