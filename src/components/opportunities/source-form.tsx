import {
  AUTHORITY_LABELS,
  AUTOMATED_ACCESS,
  AUTOMATED_ACCESS_LABELS,
  SOURCE_TYPES,
  SOURCE_TYPE_LABELS,
} from "@/lib/opportunities/labels";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";

export type SourceDefaults = Partial<{
  organization: string;
  name: string;
  url: string;
  sourceType: string;
  authorityLevel: number;
  automatedAccess: string;
  termsNote: string | null;
  verificationFrequencyDays: number;
  active: boolean;
  notes: string | null;
}>;

/** Registry fields. Automated access must reflect a robots.txt and terms check by a person. */
export function SourceFields({
  d,
  prefix = "s",
}: Readonly<{ d: SourceDefaults; prefix?: string }>) {
  const id = (k: string) => `${prefix}-${k}`;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Organization" htmlFor={id("organization")} required>
          <Input
            id={id("organization")}
            name="organization"
            required
            maxLength={200}
            defaultValue={d.organization ?? ""}
          />
        </Field>
        <Field label="Page name" htmlFor={id("name")} required>
          <Input id={id("name")} name="name" required maxLength={200} defaultValue={d.name ?? ""} />
        </Field>
      </div>
      <Field label="Official page URL" htmlFor={id("url")} required>
        <Input
          id={id("url")}
          name="url"
          type="url"
          required
          maxLength={1000}
          defaultValue={d.url ?? ""}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Type" htmlFor={id("sourceType")} required>
          <Select
            id={id("sourceType")}
            name="sourceType"
            required
            defaultValue={d.sourceType ?? ""}
          >
            <option value="" disabled>
              Choose…
            </option>
            {SOURCE_TYPES.map((t) => (
              <option key={t} value={t}>
                {SOURCE_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Authority (1–8)" htmlFor={id("authorityLevel")} required>
          <Select
            id={id("authorityLevel")}
            name="authorityLevel"
            required
            defaultValue={d.authorityLevel ? String(d.authorityLevel) : ""}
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
        <Field label="Check every (days)" htmlFor={id("verificationFrequencyDays")} required>
          <Input
            id={id("verificationFrequencyDays")}
            name="verificationFrequencyDays"
            type="number"
            min={1}
            max={365}
            required
            defaultValue={d.verificationFrequencyDays ?? 30}
          />
        </Field>
      </div>
      <Field
        label="Automated access"
        htmlFor={id("automatedAccess")}
        hint="Choose “Allowed” only after checking robots.txt and the site's terms. LSAC pages are always manual-only."
      >
        <Select
          id={id("automatedAccess")}
          name="automatedAccess"
          defaultValue={d.automatedAccess ?? "unknown"}
        >
          {AUTOMATED_ACCESS.map((a) => (
            <option key={a} value={a}>
              {AUTOMATED_ACCESS_LABELS[a]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Terms / robots note" htmlFor={id("termsNote")}>
        <Textarea
          id={id("termsNote")}
          name="termsNote"
          maxLength={1000}
          rows={2}
          defaultValue={d.termsNote ?? ""}
        />
      </Field>
      <Field label="Notes" htmlFor={id("notes")}>
        <Textarea
          id={id("notes")}
          name="notes"
          maxLength={2000}
          rows={3}
          defaultValue={d.notes ?? ""}
        />
      </Field>
      <Checkbox
        name="active"
        defaultChecked={d.active ?? true}
        label="Active (included in discovery)"
      />
    </div>
  );
}
