import Link from "next/link";
import { X } from "lucide-react";
import { REGIONS, stateName } from "@/lib/geo";
import { formatDateOnly } from "@/lib/deadlines";
import { SHARE_GROUP_LABELS, SHARE_GROUPS } from "@/lib/demographic-groups";
import type { directoryFacets, ExploreFilters, ReportCoverage } from "@/server/directory";
import { filtersToParams } from "@/server/directory";
import { Checkbox } from "@/components/ui/form";
import { accreditationText } from "@/components/schools/accreditation-badge";
import { FilterShell, LiveForm } from "@/components/schools/live-form";
import {
  CompactInput as Input,
  CompactSelect as Select,
  FilterLabel,
  FilterSection,
} from "@/components/schools/filter-section";

export type Facets = Awaited<ReturnType<typeof directoryFacets>>;
type Key = keyof ExploreFilters;

/**
 * Filter groups, each a list of filters; a filter is one or more URL keys (a range is two keys
 * but one filter). Used for the "N applied" counts.
 */
export const FILTER_GROUPS = {
  location: [["states"], ["region"]],
  institution: [["type"], ["status"]],
  format: [["partTime"], ["fullTime"], ["distance"], ["greReported"]],
  application: [["earlyDecision"], ["rolling"], ["deadlineFrom"], ["acceptsTest"], ["feeMax"]],
  admissions: [
    ["lsatMin", "lsatMax"],
    ["gpaMin", "gpaMax"],
    ["acceptanceMin", "acceptanceMax"],
  ],
  enrollment: [
    ["classMin", "classMax"],
    ["jdMin", "jdMax"],
    ["transfersInMin", "transfersInMax"],
    ["demoPctMin", "demoPctMax"],
    ["facultyMin", "facultyMax"],
  ],
  cost: [["tuitionMin", "tuitionMax"], ["grantsPctMin"]],
  outcomes: [["employmentPctMin"], ["barPassMin"]],
  programs: [["area"], ["programKind"], ["pairing"], ["program"]],
} satisfies Record<string, Key[][]>;

function isSet(f: ExploreFilters, k: Key) {
  const v = f[k];
  return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== false && v !== "";
}

export function appliedIn(f: ExploreFilters, group: keyof typeof FILTER_GROUPS) {
  return (FILTER_GROUPS[group] as Key[][]).filter((keys) => keys.some((k) => isSet(f, k))).length;
}

export function appliedCount(f: ExploreFilters) {
  return (Object.keys(FILTER_GROUPS) as (keyof typeof FILTER_GROUPS)[]).reduce(
    (n, g) => n + appliedIn(f, g),
    0,
  );
}

export function FilterPanel({
  filters,
  sort,
  view,
  facets,
  hasQuery,
}: Readonly<{
  filters: ExploreFilters;
  sort: string;
  view: "list" | "map";
  facets: Facets;
  hasQuery: boolean;
}>) {
  const active = appliedCount(filters);
  const clearHref = view === "map" ? "/schools?view=map" : "/schools";
  return (
    <FilterShell
      defaultOpenNarrow={active > 0 && !hasQuery}
      summary={
        <span className="flex w-full items-baseline justify-between gap-3">
          <span className="t-h3">Filters</span>
          <span className="text-fg-muted text-[0.8125rem] font-semibold lg:hidden">
            {active > 0 ? `${active} applied` : "Narrow the list"}
          </span>
        </span>
      }
    >
      {/* Keyed by the applied state: uncontrolled inputs keep their old values across a
          client-side navigation (a chip removed, a link followed) unless the form remounts. */}
      <LiveForm
        key={filtersToParams(filters, { sort, view })}
        method="get"
        action="/schools"
        className="px-4 pb-4 text-sm lg:px-0"
      >
        {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
        {filters.literal ? <input type="hidden" name="nl" value="0" /> : null}
        {sort !== "name" ? <input type="hidden" name="sort" value={sort} /> : null}
        {view === "map" ? <input type="hidden" name="view" value="map" /> : null}

        <div className="border-rule flex items-center justify-between gap-3 border-b-2 pb-3">
          <p className="text-fg-muted text-[0.8125rem]">{activeFiltersText(active)}</p>
          {active > 0 ? (
            <Link href={clearHref} className="link text-[0.8125rem] font-bold">
              Clear filters
            </Link>
          ) : null}
        </div>

        <FilterSection title="Location" open applied={appliedIn(filters, "location")}>
          <div>
            <FilterLabel htmlFor="f-region">Region</FilterLabel>
            <Select id="f-region" name="region" defaultValue={filters.region ?? ""}>
              <option value="">Any region</option>
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FilterLabel htmlFor="f-state">State or territory</FilterLabel>
            <Select id="f-state" name="state" defaultValue={filters.states?.[0] ?? ""}>
              <option value="">Any state</option>
              {facets.states.map((s) => (
                <option key={s.state} value={s.state}>
                  {stateName(s.state) ?? s.state} ({s.count})
                </option>
              ))}
            </Select>
          </div>
        </FilterSection>

        <FilterSection title="Institution" open applied={appliedIn(filters, "institution")}>
          <div>
            <FilterLabel htmlFor="f-type">Public or private</FilterLabel>
            <Select id="f-type" name="type" defaultValue={filters.type ?? ""}>
              <option value="">Either</option>
              <option value="public">Public ({facets.public})</option>
              <option value="private">Private ({facets.private})</option>
            </Select>
          </div>
          <div>
            <FilterLabel htmlFor="f-status">ABA status</FilterLabel>
            <Select id="f-status" name="status" defaultValue={filters.status ?? ""}>
              <option value="">Any status</option>
              <option value="aba_approved">Fully approved</option>
              <option value="aba_provisional">Provisionally approved ({facets.provisional})</option>
              <option value="aba_probation">On probation</option>
              <option value="aba_teach_out">Teach-out plan</option>
            </Select>
          </div>
        </FilterSection>

        <FilterSection
          title="J.D. format and admission"
          open
          applied={appliedIn(filters, "format")}
        >
          <div className="grid gap-2.5">
            <Checkbox
              name="partTime"
              value="1"
              defaultChecked={!!filters.partTime}
              label={`ABA-approved part-time program (${facets.partTime})`}
            />
            <Checkbox
              name="distance"
              value="1"
              defaultChecked={!!filters.distance}
              label={`Distance-education J.D. (${facets.distance})`}
            />
            <Checkbox
              name="greReported"
              value="1"
              defaultChecked={!!filters.greReported}
              label={`Enrolled GRE-admitted students (${facets.gre})`}
            />
            {filters.fullTime ? (
              <Checkbox name="fullTime" value="1" defaultChecked label="Full-time program" />
            ) : null}
          </div>
        </FilterSection>

        <FilterSection
          title="Deadlines, tests and fees"
          applied={appliedIn(filters, "application")}
        >
          <div className="grid gap-2.5">
            <Checkbox
              name="earlyDecision"
              value="1"
              defaultChecked={!!filters.earlyDecision}
              label={`Early Decision, verified for ${facets.cycle} (${facets.edVerified})`}
            />
            <Checkbox
              name="rolling"
              value="1"
              defaultChecked={!!filters.rolling}
              label={`Rolling admission, no fixed deadline, verified for ${facets.cycle} (${facets.rolling})`}
            />
          </div>
          <div>
            <FilterLabel htmlFor="f-deadline">Regular or final deadline on or after</FilterLabel>
            <Input
              id="f-deadline"
              name="deadlineFrom"
              type="date"
              defaultValue={filters.deadlineFrom ?? ""}
              className="min-w-0"
            />
          </div>
          <div>
            <FilterLabel htmlFor="f-test">Accepts this test instead of the LSAT</FilterLabel>
            <Select id="f-test" name="acceptsTest" defaultValue={filters.acceptsTest ?? ""}>
              <option value="">Any test policy</option>
              <option value="gre">GRE ({facets.greAccepted})</option>
              <option value="jd_next">JD-Next ({facets.jdNextAccepted})</option>
            </Select>
          </div>
          <div>
            <FilterLabel htmlFor="f-fee">Application fee, at most ($)</FilterLabel>
            <Input
              id="f-fee"
              name="feeMax"
              type="number"
              min={0}
              max={1000}
              step="1"
              defaultValue={filters.feeMax ?? ""}
              placeholder="Any"
              className="w-28"
            />
          </div>
          <p className="t-meta">
            Deadlines and test policies are verified from each school&rsquo;s own site for{" "}
            {facets.cycle}. The application fee is the one reported to the ABA ({facets.feeReported}{" "}
            schools); 0 means no fee.
          </p>
        </FilterSection>

        <FilterSection title="Admissions figures" applied={appliedIn(filters, "admissions")}>
          <Range
            legend="Median LSAT"
            minName="lsatMin"
            maxName="lsatMax"
            min={filters.lsatMin}
            max={filters.lsatMax}
            step="1"
            placeholder={["140", "180"]}
          />
          <Range
            legend="Median GPA"
            minName="gpaMin"
            maxName="gpaMax"
            min={filters.gpaMin}
            max={filters.gpaMax}
            step="0.01"
            placeholder={["3.00", "4.00"]}
          />
          <Range
            legend="Acceptance rate (%)"
            minName="acceptanceMin"
            maxName="acceptanceMax"
            min={filters.acceptanceMin}
            max={filters.acceptanceMax}
            step="1"
            placeholder={["0", "100"]}
          />
          <p className="t-meta">Published medians of the latest entering class.</p>
        </FilterSection>

        <FilterSection title="Students and faculty" applied={appliedIn(filters, "enrollment")}>
          <Range
            legend="First-year class"
            minName="classMin"
            maxName="classMax"
            min={filters.classMin}
            max={filters.classMax}
            step="1"
            placeholder={["50", "600"]}
          />
          <Range
            legend="Total J.D. enrollment"
            minName="jdMin"
            maxName="jdMax"
            min={filters.jdMin}
            max={filters.jdMax}
            step="1"
            placeholder={["150", "1800"]}
          />
          <Range
            legend="Transfers in"
            minName="transfersInMin"
            maxName="transfersInMax"
            min={filters.transfersInMin}
            max={filters.transfersInMax}
            step="1"
            placeholder={["0", "100"]}
          />
          <div>
            <FilterLabel htmlFor="f-demoGroup">Group&rsquo;s share of J.D. students</FilterLabel>
            <Select
              id="f-demoGroup"
              name="demoGroup"
              defaultValue={filters.demoGroup ?? "people_of_color"}
            >
              {SHARE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {SHARE_GROUP_LABELS[g]}
                </option>
              ))}
            </Select>
          </div>
          <Range
            legend="Share of J.D. students (%)"
            minName="demoPctMin"
            maxName="demoPctMax"
            min={filters.demoPctMin}
            max={filters.demoPctMax}
            step="1"
            placeholder={["0", "100"]}
          />
          <Range
            legend="Full-time faculty"
            minName="facultyMin"
            maxName="facultyMax"
            min={filters.facultyMin}
            max={filters.facultyMax}
            step="1"
            placeholder={["20", "150"]}
          />
          <p className="t-meta" data-testid="student-body-years">
            {studentBodyYearsText(facets.studentBody)}
          </p>
          <p className="t-meta">
            Group names are the ABA&rsquo;s own; people of color is its printed subtotal. The share
            is PreLaw Advisor&rsquo;s arithmetic (group ÷ all J.D. students), as on each school
            page. It describes who is enrolled, not who is admitted.
          </p>
        </FilterSection>

        <FilterSection title="Cost and aid" applied={appliedIn(filters, "cost")}>
          <Range
            legend="Resident tuition ($ per year)"
            minName="tuitionMin"
            maxName="tuitionMax"
            min={filters.tuitionMin}
            max={filters.tuitionMax}
            step="1000"
            placeholder={["0", "80000"]}
          />
          <Minimum
            id="f-grants"
            name="grantsPctMin"
            label="Students receiving grants, at least (%)"
            value={filters.grantsPctMin}
          />
        </FilterSection>

        <FilterSection title="Employment and bar passage" applied={appliedIn(filters, "outcomes")}>
          <Minimum
            id="f-emp"
            name="employmentPctMin"
            label="Full-time, long-term bar-required jobs, at least (%)"
            value={filters.employmentPctMin}
          />
          <Minimum
            id="f-bar"
            name="barPassMin"
            label="First-time bar passage, at least (%)"
            value={filters.barPassMin}
          />
        </FilterSection>

        <FilterSection title="Programs and areas of law" applied={appliedIn(filters, "programs")}>
          <div>
            <FilterLabel htmlFor="f-area">Verified programs in an area of law</FilterLabel>
            <Select id="f-area" name="area" defaultValue={filters.area ?? ""}>
              <option value="">Any area</option>
              {facets.areaNames.map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.indent ? "— " : ""}
                  {a.name}
                  {a.schools ? ` (${a.schools})` : ""}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FilterLabel htmlFor="f-kind">Clinics, certificates and other programs</FilterLabel>
            <Select id="f-kind" name="programKind" defaultValue={filters.programKind ?? ""}>
              <option value="">Any program type</option>
              {facets.kinds.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.plural_name} ({k.schools})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FilterLabel htmlFor="f-pairing">Joint degree</FilterLabel>
            <Select id="f-pairing" name="pairing" defaultValue={filters.pairing ?? ""}>
              <option value="">Any or none</option>
              {filters.pairing && !facets.pairings.some((p) => p.pairing === filters.pairing) ? (
                <option value={filters.pairing}>{filters.pairing}</option>
              ) : null}
              {facets.pairings.map((p) => (
                <option key={p.pairing} value={p.pairing}>
                  {p.pairing} ({p.schools})
                </option>
              ))}
            </Select>
          </div>
          {filters.program ? <input type="hidden" name="program" value={filters.program} /> : null}
          <p className="t-meta">
            A school matches only when its own site names a clinic, certificate, concentration,
            center or field placement in the area, and each result shows the program that matched.
            Choose an area and a program type together to find, for example, an intellectual
            property clinic.{" "}
            <Link href="/areas-of-law" className="link">
              About areas of law
            </Link>
          </p>
        </FilterSection>

        <div className="mt-5 flex flex-wrap items-center gap-4">
          <button className="pill-dark hover:bg-primary-strong hover:border-primary-strong inline-flex h-10 items-center px-6 text-[0.9375rem] font-bold">
            Apply filters
          </button>
          <Link href={clearHref} className="link text-[0.9375rem] font-semibold">
            Clear filters
          </Link>
        </div>
      </LiveForm>
    </FilterShell>
  );
}

function Range({
  legend,
  minName,
  maxName,
  min,
  max,
  step,
  placeholder,
}: Readonly<{
  legend: string;
  minName: string;
  maxName: string;
  min?: number;
  max?: number;
  step: string;
  placeholder: [string, string];
}>) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-fg mb-1 text-[0.8125rem] font-semibold">{legend}</legend>
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor={`f-${minName}`}>{`${legend} minimum`}</label>
        <Input
          id={`f-${minName}`}
          name={minName}
          type="number"
          inputMode="decimal"
          step={step}
          defaultValue={min ?? ""}
          placeholder={`Min ${placeholder[0]}`}
          className="min-w-0"
        />
        <span className="text-fg-muted" aria-hidden>
          to
        </span>
        <label className="sr-only" htmlFor={`f-${maxName}`}>{`${legend} maximum`}</label>
        <Input
          id={`f-${maxName}`}
          name={maxName}
          type="number"
          inputMode="decimal"
          step={step}
          defaultValue={max ?? ""}
          placeholder={`Max ${placeholder[1]}`}
          className="min-w-0"
        />
      </div>
    </fieldset>
  );
}

function Minimum({
  id,
  name,
  label,
  value,
}: Readonly<{
  id: string;
  name: string;
  label: string;
  value?: number;
}>) {
  return (
    <div>
      <FilterLabel htmlFor={id}>{label}</FilterLabel>
      <Input
        id={id}
        name={name}
        type="number"
        min={0}
        max={100}
        step="1"
        defaultValue={value ?? ""}
        placeholder="Any"
        className="w-28"
      />
    </div>
  );
}

/** "2025" or "2023–2025": the latest report years a filter reads, across schools. */
export function reportYearsText(c: ReportCoverage): string | null {
  if (c.yearMax === null || c.schools === 0) return null;
  return c.yearMin === null || c.yearMin === c.yearMax
    ? String(c.yearMax)
    : `${c.yearMin}–${c.yearMax}`;
}

function coveragePart(name: string, c: ReportCoverage): string {
  const years = reportYearsText(c);
  if (!years) return `${name}, not yet loaded`;
  return `${name}, ${years} (${c.schools.toLocaleString("en-US")} ${c.schools === 1 ? "school" : "schools"})`;
}

/** Which ABA 509 report each student-body filter reads, and how many schools report it. */
export function studentBodyYearsText(c: Facets["studentBody"]): string {
  return `Each school’s latest ABA Standard 509 report: ${[
    coveragePart("transfers in", c.transfers),
    coveragePart("enrollment by group", c.demographics),
    coveragePart("full-time faculty", c.faculty),
  ].join(
    "; ",
  )}. A school with no value in its latest report is left out and counted, never read as zero.`;
}

type Chip = { label: string; drop: Key[] };

function activeFiltersText(active: number): string {
  if (active <= 0) return "Every school is shown";
  return `${active} ${active === 1 ? "filter" : "filters"} applied`;
}

/** Location, control, ABA status and program-format chips, in display order. */
function basicChips(f: ExploreFilters): Chip[] {
  return [...placeChips(f), ...formatChips(f)];
}

/** Location, control and ABA status chips. */
function placeChips(f: ExploreFilters): Chip[] {
  const chips: Chip[] = [];
  if (f.states?.length)
    chips.push({
      label: `State: ${f.states.map((x) => stateName(x) ?? x).join(", ")}`,
      drop: ["states"],
    });
  if (f.region) chips.push({ label: `Region: ${f.region}`, drop: ["region"] });
  if (f.type) chips.push({ label: f.type === "public" ? "Public" : "Private", drop: ["type"] });
  if (f.status)
    chips.push({ label: `ABA status: ${accreditationText(f.status)}`, drop: ["status"] });
  return chips;
}

/** Program format, admissions and application-fee chips. */
function formatChips(f: ExploreFilters): Chip[] {
  const chips: Chip[] = [];
  if (f.partTime) chips.push({ label: "Part-time program", drop: ["partTime"] });
  if (f.fullTime) chips.push({ label: "Full-time program", drop: ["fullTime"] });
  if (f.distance) chips.push({ label: "Distance J.D.", drop: ["distance"] });
  if (f.greReported) chips.push({ label: "Enrolled GRE-admitted students", drop: ["greReported"] });
  if (f.earlyDecision) chips.push({ label: "Early Decision", drop: ["earlyDecision"] });
  if (f.rolling) chips.push({ label: "Rolling admission", drop: ["rolling"] });
  if (f.deadlineFrom)
    chips.push({
      label: `Deadline on or after ${formatDateOnly(f.deadlineFrom, { short: true })}`,
      drop: ["deadlineFrom"],
    });
  if (f.acceptsTest)
    chips.push({
      label: `Accepts the ${f.acceptsTest === "gre" ? "GRE" : "JD-Next"}`,
      drop: ["acceptsTest"],
    });
  if (f.feeMax !== undefined)
    chips.push({
      label: f.feeMax === 0 ? "No application fee" : `Application fee ≤ $${f.feeMax}`,
      drop: ["feeMax"],
    });
  return chips;
}

function rangeLabel(name: string, lo: number | undefined, hi: number | undefined): string {
  if (lo !== undefined && hi !== undefined) return `${name} ${lo}–${hi}`;
  if (lo !== undefined) return `${name} ≥ ${lo}`;
  return `${name} ≤ ${hi}`;
}

/** Numeric range and minimum chips, in display order. */
function rangeChips(f: ExploreFilters): Chip[] {
  const chips: Chip[] = [];
  const range = (name: string, keys: [Key, Key], also: Key[] = []) => {
    const lo = f[keys[0]] as number | undefined;
    const hi = f[keys[1]] as number | undefined;
    if (lo === undefined && hi === undefined) return;
    chips.push({ label: rangeLabel(name, lo, hi), drop: [...keys, ...also] });
  };
  range("LSAT", ["lsatMin", "lsatMax"]);
  range("GPA", ["gpaMin", "gpaMax"]);
  range("Tuition $", ["tuitionMin", "tuitionMax"]);
  range("Acceptance %", ["acceptanceMin", "acceptanceMax"]);
  range("Class size", ["classMin", "classMax"]);
  range("J.D. enrollment", ["jdMin", "jdMax"]);
  range("Transfers in", ["transfersInMin", "transfersInMax"]);
  if (f.demoGroup)
    range(
      `${SHARE_GROUP_LABELS[f.demoGroup]} % of J.D. students`,
      ["demoPctMin", "demoPctMax"],
      ["demoGroup"],
    );
  range("Full-time faculty", ["facultyMin", "facultyMax"]);
  if (f.barPassMin !== undefined)
    chips.push({ label: `Bar pass ≥ ${f.barPassMin}%`, drop: ["barPassMin"] });
  if (f.employmentPctMin !== undefined)
    chips.push({ label: `Bar-required jobs ≥ ${f.employmentPctMin}%`, drop: ["employmentPctMin"] });
  if (f.grantsPctMin !== undefined)
    chips.push({ label: `With grants ≥ ${f.grantsPctMin}%`, drop: ["grantsPctMin"] });
  return chips;
}

/** Area of law and program chips, in display order. */
function programChips(f: ExploreFilters, facets: Facets): Chip[] {
  const chips: Chip[] = [];
  if (f.area)
    chips.push({
      label: `Area: ${facets.areaNames.find((a) => a.slug === f.area)?.name ?? f.area}`,
      drop: ["area"],
    });
  if (f.programKind)
    chips.push({
      label: `Program: ${facets.kinds.find((k) => k.key === f.programKind)?.plural_name ?? f.programKind}`,
      drop: ["programKind"],
    });
  if (f.pairing) chips.push({ label: `Joint degree: ${f.pairing}`, drop: ["pairing"] });
  if (f.program) chips.push({ label: `Program: ${f.program}`, drop: ["program"] });
  return chips;
}

/** The filters in force, each a link that removes it. */
export function ActiveChips({
  filters,
  sort,
  view,
  facets,
}: Readonly<{
  filters: ExploreFilters;
  sort: string;
  view: "list" | "map";
  facets: Facets;
}>) {
  const f = filters;
  const chips = [...basicChips(f), ...rangeChips(f), ...programChips(f, facets)];
  if (!chips.length) return null;
  const extra = {
    sort: sort === "name" ? undefined : sort,
    view: view === "map" ? "map" : undefined,
  };
  const without = (drop: Key[]) => {
    const next = { ...f };
    for (const k of drop) delete next[k];
    return `/schools?${filtersToParams(next, extra)}`;
  };
  return (
    <div
      className="mt-4 flex flex-wrap items-center gap-2"
      aria-label="Applied filters"
      role="group"
    >
      {chips.map((c) => (
        <Link
          key={c.label}
          href={without(c.drop)}
          className="border-primary/30 bg-primary-soft text-primary-strong hover:border-primary inline-flex items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-3 text-[0.8125rem] font-semibold"
        >
          {c.label}
          <X className="h-3.5 w-3.5" aria-hidden />
          <span className="sr-only">Remove filter</span>
        </Link>
      ))}
      <Link
        href={`/schools?${filtersToParams({}, extra)}`}
        className="link ml-1 text-[0.8125rem] font-semibold"
      >
        Clear all
      </Link>
    </div>
  );
}
