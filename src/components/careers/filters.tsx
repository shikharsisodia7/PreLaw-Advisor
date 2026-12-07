import Link from "next/link";
import { CAREER_SETTINGS } from "@/lib/taxonomy/career-settings";
import {
  CAREER_FAMILIES,
  EDUCATION_LABELS,
  EDUCATION_LEVELS,
  FAMILY_LABELS,
  PATHWAY_LABELS,
  PATHWAYS,
  REQUIRES_JD_LABELS,
  REQUIRES_JD_VALUES,
  REQUIRES_LICENSE_LABELS,
  REQUIRES_LICENSE_VALUES,
} from "@/lib/careers/labels";
import { hasActiveFilters, type CareerFilters } from "@/lib/careers/search";
import { Select } from "@/components/ui/form";

type Option = { value: string; label: string };

function FilterSelect({
  id,
  label,
  value,
  options,
  anyLabel,
}: {
  id: string;
  label: string;
  value?: string;
  options: Option[];
  anyLabel: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={`f-${id}`} className="text-fg block text-sm font-medium">
        {label}
      </label>
      <Select id={`f-${id}`} name={id} defaultValue={value ?? ""}>
        <option value="">{anyLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Server-rendered GET filter form for /careers. Works without JavaScript. */
export function CareerFilterForm({
  filters,
  areas,
}: {
  filters: CareerFilters;
  areas: { slug: string; name: string }[];
}) {
  return (
    <form method="get" action="/careers" aria-label="Filter careers" className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="f-q" className="text-fg block text-sm font-medium">
          Search titles and descriptions
        </label>
        <input
          id="f-q"
          name="q"
          type="search"
          maxLength={80}
          defaultValue={filters.q}
          placeholder="patent, compliance, defender…"
          className="border-border-strong bg-surface text-fg placeholder:text-fg-muted/80 block h-10 w-full rounded-md border px-3 text-sm"
        />
      </div>
      <FilterSelect
        id="family"
        label="Career family"
        value={filters.family}
        anyLabel="All families"
        options={CAREER_FAMILIES.map((f) => ({ value: f, label: FAMILY_LABELS[f].label }))}
      />
      <FilterSelect
        id="pathway"
        label="Pathway"
        value={filters.pathway}
        anyLabel="Any pathway"
        options={PATHWAYS.map((p) => ({ value: p, label: PATHWAY_LABELS[p] }))}
      />
      <FilterSelect
        id="jd"
        label="J.D."
        value={filters.jd}
        anyLabel="Any"
        options={REQUIRES_JD_VALUES.map((v) => ({ value: v, label: REQUIRES_JD_LABELS[v] }))}
      />
      <FilterSelect
        id="license"
        label="Law license"
        value={filters.license}
        anyLabel="Any"
        options={REQUIRES_LICENSE_VALUES.map((v) => ({
          value: v,
          label: REQUIRES_LICENSE_LABELS[v],
        }))}
      />
      <FilterSelect
        id="education"
        label="Typical minimum education, up to"
        value={filters.education}
        anyLabel="Any level"
        options={EDUCATION_LEVELS.map((e) => ({ value: e, label: EDUCATION_LABELS[e] }))}
      />
      <FilterSelect
        id="setting"
        label="Career setting"
        value={filters.setting}
        anyLabel="Any setting"
        options={CAREER_SETTINGS.filter((s) => s.key !== "undecided").map((s) => ({
          value: s.key,
          label: s.label,
        }))}
      />
      <FilterSelect
        id="area"
        label="Area of law"
        value={filters.area}
        anyLabel="Any area"
        options={areas.map((a) => ({ value: a.slug, label: a.name }))}
      />
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          className="bg-primary text-on-primary hover:bg-primary-strong h-10 rounded-md px-5 text-sm font-semibold"
        >
          Show careers
        </button>
        {filters.q || hasActiveFilters(filters) ? (
          <Link href="/careers" className="link text-sm">
            Clear all
          </Link>
        ) : null}
      </div>
    </form>
  );
}
