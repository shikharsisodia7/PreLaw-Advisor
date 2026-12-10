import Link from "next/link";
import { CAREER_SETTINGS, careerSettingLabel } from "@/lib/taxonomy/career-settings";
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
import { filtersToQuery, hasActiveFilters, type CareerFilters } from "@/lib/careers/search";
import { Select } from "@/components/ui/form";
import { FilterGroup } from "@/components/editorial/data";
import { FilterShell, LiveForm } from "@/components/schools/live-form";

type Option = { value: string; label: string };

function FilterSelect({
  id,
  label,
  value,
  options,
  anyLabel,
}: Readonly<{
  id: string;
  label: string;
  value?: string;
  options: Option[];
  anyLabel: string;
}>) {
  return (
    <div>
      <label htmlFor={`f-${id}`} className="text-fg-muted mb-1 block text-xs">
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

/** Number of filters applied (the text query is counted separately). */
export function careerFilterCount(f: CareerFilters): number {
  return [f.family, f.pathway, f.jd, f.license, f.education, f.setting, f.area].filter(Boolean)
    .length;
}

/**
 * Grouped GET filter column for /careers. Selects apply at once with JavaScript; without it the
 * "Show careers" button submits the same form.
 */
export function CareerFilterForm({
  filters,
  areas,
  keep,
}: Readonly<{
  filters: CareerFilters;
  areas: { slug: string; name: string }[];
  /** Order and view to carry over. */
  keep?: Record<string, string | undefined>;
}>) {
  const active = careerFilterCount(filters);
  return (
    <FilterShell
      defaultOpenNarrow={active > 0}
      summary={
        <span className="flex items-baseline gap-3">
          <span className="t-h3">Filters</span>
          <span className="text-fg-muted text-[0.8125rem]">
            {active > 0 ? `${active} applied` : "Narrow the list"}
          </span>
        </span>
      }
    >
      <LiveForm
        method="get"
        action="/careers"
        aria-label="Filter careers"
        className="px-4 pb-4 text-sm lg:px-0"
      >
        {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
        {Object.entries(keep ?? {}).map(([k, v]) =>
          v ? <input key={k} type="hidden" name={k} value={v} /> : null,
        )}
        <div className="grid gap-y-7">
          <FilterGroup legend="Requirements">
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
          </FilterGroup>
          <FilterGroup legend="Kind of work">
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
          </FilterGroup>
          <FilterGroup legend="Where and what">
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
            <p className="t-meta">
              A setting is where someone works; an area of law is what the work is about.
            </p>
          </FilterGroup>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <noscript>
            <button type="submit" className="pill-dark h-10 rounded-full px-5 text-sm font-bold">
              Show careers
            </button>
          </noscript>
          {filters.q || hasActiveFilters(filters) ? (
            <Link href="/careers" className="link text-sm font-semibold">
              Clear all
            </Link>
          ) : null}
        </div>
      </LiveForm>
    </FilterShell>
  );
}

/** Removable chips for the filters in effect, each linking to the list without it. */
export function careerFilterChips(
  f: CareerFilters,
  areas: { slug: string; name: string }[],
  keep: Record<string, string | undefined>,
): { label: string; href: string }[] {
  const chips: { label: string; href: string }[] = [];
  const without = (k: keyof CareerFilters) => {
    const q = filtersToQuery({ ...f, [k]: undefined, ...keep });
    return `/careers${q}`;
  };
  if (f.q) chips.push({ label: `Text: “${f.q}”`, href: without("q") });
  if (f.jd) chips.push({ label: REQUIRES_JD_LABELS[f.jd], href: without("jd") });
  if (f.license)
    chips.push({ label: REQUIRES_LICENSE_LABELS[f.license], href: without("license") });
  if (f.education)
    chips.push({
      label: `Education up to: ${EDUCATION_LABELS[f.education]}`,
      href: without("education"),
    });
  if (f.family) chips.push({ label: FAMILY_LABELS[f.family].label, href: without("family") });
  if (f.pathway) chips.push({ label: PATHWAY_LABELS[f.pathway], href: without("pathway") });
  if (f.setting)
    chips.push({ label: `Setting: ${careerSettingLabel(f.setting)}`, href: without("setting") });
  if (f.area)
    chips.push({
      label: `Area: ${areas.find((a) => a.slug === f.area)?.name ?? f.area}`,
      href: without("area"),
    });
  return chips;
}
