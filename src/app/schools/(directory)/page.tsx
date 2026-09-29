import type { Metadata } from "next";
import Link from "next/link";
import { inArray } from "drizzle-orm";
import { Search } from "lucide-react";
import { savedSchools } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { REGIONS, stateName } from "@/lib/geo";
import { parseSearchQuery, type DirectoryFilters } from "@/lib/search-parse";
import { getSessionUser } from "@/lib/session";
import {
  directoryFacets,
  filtersFromParams,
  filtersToParams,
  PAGE_SIZE,
  searchDirectory,
  SORTS,
  type DirectoryRow,
} from "@/server/directory";
import { evidenceForSchools, type AreaEvidence } from "@/server/taxonomy";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { Missing } from "@/components/data/value";
import { SaveButton } from "@/components/schools/save-button";
import { CompareToggle, CompareTray } from "@/components/schools/compare-store";
import { accreditationText } from "@/components/schools/accreditation-badge";
import { PageMasthead } from "@/components/editorial/layout";
import { DataFreshness, FilterGroup } from "@/components/editorial/data";
import { EvidenceList } from "@/components/editorial/programs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Law school directory",
  description:
    "Search and filter every ABA-approved law school by location, program format, area of law, published admissions statistics, cost and outcomes.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;
type Facets = Awaited<ReturnType<typeof directoryFacets>>;

function money(v: string | null) {
  return v === null
    ? null
    : Number(v).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      });
}

const FILTER_KEYS: (keyof DirectoryFilters)[] = [
  "states",
  "region",
  "status",
  "type",
  "partTime",
  "fullTime",
  "distance",
  "greReported",
  "earlyDecision",
  "lsatMin",
  "lsatMax",
  "gpaMin",
  "gpaMax",
  "tuitionMin",
  "tuitionMax",
  "grantsPctMin",
  "classMin",
  "classMax",
  "barPassMin",
  "employmentPctMin",
  "area",
  "programKind",
  "pairing",
  "program",
];

export default async function SchoolsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const parsed = filtersFromParams(sp);
  let { filters } = parsed;
  const { sort, page } = parsed;

  // Natural-language query → inspectable filters (only when the user typed free text).
  let chips: ReturnType<typeof parseSearchQuery>["chips"] = [];
  if (filters.q) {
    const nl = parseSearchQuery(filters.q);
    if (nl.chips.length) {
      chips = nl.chips;
      filters = { ...filters, ...nl.filters, q: nl.filters.q };
      if (!nl.filters.q) delete filters.q;
    }
  }

  const [{ rows, total }, facets, user] = await Promise.all([
    searchDirectory(filters, sort, page),
    directoryFacets(),
    getSessionUser(),
  ]);
  const [savedIds, evidence] = await Promise.all([
    user && rows.length
      ? withUserScope(user.id, (tx) =>
          tx
            .select({ id: savedSchools.lawSchoolId })
            .from(savedSchools)
            .where(
              inArray(
                savedSchools.lawSchoolId,
                rows.map((r) => r.id),
              ),
            ),
        ).then((r) => new Set(r.map((x) => x.id)))
      : Promise.resolve(new Set<string>()),
    filters.area
      ? evidenceForSchools(
          rows.map((r) => r.id),
          filters.area,
        )
      : Promise.resolve(new Map<string, AreaEvidence[]>()),
  ]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (extra: Record<string, string | undefined>) =>
    filtersToParams(filters, { sort: sort === "name" ? undefined : sort, ...extra });
  const originalQ = (Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "";
  const activeCount = FILTER_KEYS.filter((k) => {
    const v = filters[k];
    return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== false && v !== "";
  }).length;
  const areaName = filters.area
    ? (facets.areaNames.find((a) => a.slug === filters.area)?.name ?? null)
    : null;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);

  return (
    <div className="pb-20">
      <PageMasthead
        tone="fog"
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Law schools" }]}
        eyebrow="Explore"
        title="Law school directory"
        lead={`All ${facets.total} active J.D. programs on the ABA Council’s list of approved and provisionally approved schools. Figures are the latest verified values from official ABA disclosures.`}
        aside={
          <form method="get" action="/schools" role="search">
            <label htmlFor="q" className="t-eyebrow text-fg-muted block">
              Search schools, places, programs and areas of law
            </label>
            <div className="mt-2 flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="text-fg-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                  aria-hidden
                />
                <input
                  id="q"
                  name="q"
                  defaultValue={originalQ}
                  placeholder="California part time, privacy law, JD MBA…"
                  className="border-fg bg-bg text-fg placeholder:text-fg-muted/80 h-11 w-full border pr-3 pl-9 text-[0.9375rem]"
                />
              </div>
              {sort !== "name" ? <input type="hidden" name="sort" value={sort} /> : null}
              <button className="bg-primary text-on-primary hover:bg-primary-strong h-11 px-5 text-[0.9375rem] font-semibold">
                Search
              </button>
            </div>
          </form>
        }
      />

      <div className="page-x">
        <FilterPanel
          filters={filters}
          sort={sort}
          facets={facets}
          activeCount={activeCount}
          hasQuery={!!originalQ}
        />

        {chips.length ? (
          <div className="border-slate bg-slate-soft mt-6 border-l-4 px-5 py-4 text-[0.9375rem]">
            <p className="font-semibold">We read your search as these filters:</p>
            <ul className="mt-2 flex flex-wrap gap-x-2 gap-y-1">
              {chips.map((c, i) => (
                <li key={c.key + c.label} className="flex items-center gap-2">
                  {i > 0 ? (
                    <span aria-hidden className="text-border-strong">
                      ·
                    </span>
                  ) : null}
                  {c.label}
                </li>
              ))}
              {filters.q ? <li>· Text: “{filters.q}”</li> : null}
            </ul>
            <p className="t-meta mt-2">
              Filters are applied to published data only; nothing here is generated or estimated.
            </p>
          </div>
        ) : null}

        <section aria-labelledby="results-heading" className="mt-10 min-w-0">
          <div className="border-rule flex flex-wrap items-end justify-between gap-4 border-b pb-4">
            <div>
              <h2 id="results-heading" className="t-h2">
                {total.toLocaleString("en-US")} {total === 1 ? "school" : "schools"}
              </h2>
              {total > 0 ? (
                <p className="t-meta num mt-1">
                  Showing {from}–{to}
                  {areaName ? ` with verified programs in ${areaName}` : ""}
                </p>
              ) : null}
            </div>
            <form method="get" action="/schools" className="flex items-end gap-2">
              {Object.entries(
                Object.fromEntries(new URLSearchParams(filtersToParams(filters))),
              ).map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
              <div>
                <label htmlFor="sort" className="t-eyebrow text-fg-muted mb-1.5 block">
                  Order by
                </label>
                <Select id="sort" name="sort" defaultValue={sort} className="h-10 w-auto">
                  {Object.entries(SORTS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              </div>
              <button className="border-fg hover:bg-fg hover:text-bg h-10 border px-4 text-sm font-semibold">
                Apply
              </button>
            </form>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              className="mt-8"
              title="No schools match these filters"
              action={
                <Link href="/schools" className="link text-sm font-semibold">
                  Clear all filters
                </Link>
              }
            >
              Filters only match schools whose published data meets every condition. Try widening a
              range or removing a filter.
              {filters.area
                ? " An area-of-law filter matches only schools with programs that have been verified, so a school can teach the subject and still not appear."
                : ""}
            </EmptyState>
          ) : (
            <>
              <ResultsTable rows={rows} savedIds={savedIds} signedIn={!!user} evidence={evidence} />
              <ResultsCards rows={rows} savedIds={savedIds} signedIn={!!user} evidence={evidence} />
              <nav
                aria-label="Pagination"
                className="border-border mt-8 flex items-center justify-between gap-3 border-t pt-5 text-[0.9375rem]"
              >
                {page > 1 ? (
                  <Link
                    className="link font-semibold"
                    href={`/schools?${qs({ page: String(page - 1) })}`}
                    rel="prev"
                  >
                    ← Previous
                  </Link>
                ) : (
                  <span />
                )}
                <span className="text-fg-muted num">
                  Page {page} of {pages}
                </span>
                {page < pages ? (
                  <Link
                    className="link font-semibold"
                    href={`/schools?${qs({ page: String(page + 1) })}`}
                    rel="next"
                  >
                    Next →
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            </>
          )}
          <DataFreshness className="mt-8 max-w-3xl">
            LSAT and GPA figures are the published medians of each school&rsquo;s most recent
            entering class, with the 25th and 75th percentiles beneath. Each dataset states its own
            year. They describe a past class and are not an admissions prediction. Results are in
            the order you choose; the directory does not rank schools.
          </DataFreshness>
        </section>
      </div>
      <CompareTray />
    </div>
  );
}

function FilterPanel({
  filters,
  sort,
  facets,
  activeCount,
  hasQuery,
}: {
  filters: DirectoryFilters;
  sort: string;
  facets: Facets;
  activeCount: number;
  hasQuery: boolean;
}) {
  return (
    <details
      className="group border-border overflow-hidden rounded-xl border-2"
      open={activeCount > 0 && !hasQuery}
    >
      <summary className="bg-band flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-3.5 [&::-webkit-details-marker]:hidden">
        <span className="flex items-baseline gap-3">
          <span className="text-lg font-bold">Filters</span>
          <span className="text-fg-muted text-[0.8125rem]">
            {activeCount > 0 ? `${activeCount} applied` : "Location, format, area of law, figures"}
          </span>
        </span>
        <span aria-hidden className="text-xl leading-none group-open:hidden">
          +
        </span>
        <span aria-hidden className="hidden text-xl leading-none group-open:inline">
          −
        </span>
      </summary>
      <form method="get" action="/schools" className="bg-bg px-5 pt-6 pb-5 text-sm">
        {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
        {sort !== "name" ? <input type="hidden" name="sort" value={sort} /> : null}
        <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          <FilterGroup legend="By location">
            <div>
              <label htmlFor="f-region" className="text-fg-muted mb-1 block text-xs">
                Region
              </label>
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
              <label htmlFor="f-state" className="text-fg-muted mb-1 block text-xs">
                State
              </label>
              <Select id="f-state" name="state" defaultValue={filters.states?.[0] ?? ""}>
                <option value="">Any state</option>
                {facets.states.map((s) => (
                  <option key={s.state} value={s.state}>
                    {stateName(s.state) ?? s.state} ({s.count})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="f-type" className="text-fg-muted mb-1 block text-xs">
                Institution
              </label>
              <Select id="f-type" name="type" defaultValue={filters.type ?? ""}>
                <option value="">Public or private</option>
                <option value="public">Public ({facets.public})</option>
                <option value="private">Private ({facets.private})</option>
              </Select>
            </div>
            <div>
              <label htmlFor="f-status" className="text-fg-muted mb-1 block text-xs">
                ABA status
              </label>
              <Select id="f-status" name="status" defaultValue={filters.status ?? ""}>
                <option value="">Any status</option>
                <option value="aba_approved">Fully approved</option>
                <option value="aba_provisional">
                  Provisionally approved ({facets.provisional})
                </option>
                <option value="aba_probation">On probation</option>
                <option value="aba_teach_out">Teach-out plan</option>
              </Select>
            </div>
          </FilterGroup>

          <FilterGroup legend="By program">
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
            <Checkbox
              name="earlyDecision"
              value="1"
              defaultChecked={!!filters.earlyDecision}
              label={`Early Decision, verified for ${facets.cycle} (${facets.edVerified})`}
            />
            <div>
              <label htmlFor="f-kind" className="text-fg-muted mb-1 block text-xs">
                Has a verified program of this type
              </label>
              <Select id="f-kind" name="programKind" defaultValue={filters.programKind ?? ""}>
                <option value="">Any program type</option>
                {facets.kinds.map((k) => (
                  <option key={k.key} value={k.key}>
                    {k.plural_name} ({k.schools})
                  </option>
                ))}
              </Select>
            </div>
            {filters.pairing ? (
              <Checkbox
                name="pairing"
                value={filters.pairing}
                defaultChecked
                label={`Joint degree: ${filters.pairing}`}
              />
            ) : null}
          </FilterGroup>

          <FilterGroup legend="By area of law">
            <div>
              <label htmlFor="f-area" className="text-fg-muted mb-1 block text-xs">
                Schools with verified programs in
              </label>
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
            <p className="t-meta">
              Matches a school only when its own site names a clinic, certificate, concentration,
              center or field placement in the area. Each result shows the program that matched.{" "}
              <Link href="/areas-of-law" className="link">
                About areas of law
              </Link>
            </p>
          </FilterGroup>

          <FilterGroup legend="By published figures">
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
              legend="Resident tuition ($ per year)"
              minName="tuitionMin"
              maxName="tuitionMax"
              min={filters.tuitionMin}
              max={filters.tuitionMax}
              step="1000"
              placeholder={["0", "80000"]}
            />
            <Range
              legend="First-year class size"
              minName="classMin"
              maxName="classMax"
              min={filters.classMin}
              max={filters.classMax}
              step="1"
              placeholder={["50", "600"]}
            />
            <div className="grid grid-cols-3 items-end gap-2">
              <Minimum
                id="f-bar"
                name="barPassMin"
                label="Bar pass ≥ %"
                value={filters.barPassMin}
              />
              <Minimum
                id="f-emp"
                name="employmentPctMin"
                label="Bar-required jobs ≥ %"
                value={filters.employmentPctMin}
              />
              <Minimum
                id="f-grants"
                name="grantsPctMin"
                label="With grants ≥ %"
                value={filters.grantsPctMin}
              />
            </div>
          </FilterGroup>
        </div>
        <div className="border-border mt-7 flex flex-wrap items-center gap-4 border-t pt-5">
          <button className="bg-primary text-on-primary hover:bg-primary-strong h-11 px-6 text-[0.9375rem] font-semibold">
            Apply filters
          </button>
          <Link href="/schools" className="link text-[0.9375rem] font-semibold">
            Reset all
          </Link>
        </div>
      </form>
    </details>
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
}: {
  legend: string;
  minName: string;
  maxName: string;
  min?: number;
  max?: number;
  step: string;
  placeholder: [string, string];
}) {
  return (
    <fieldset>
      <legend className="text-fg-muted mb-1 text-xs">{legend}</legend>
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
          className="h-9"
        />
        <span className="text-fg-muted" aria-hidden>
          –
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
          className="h-9"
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
}: {
  id: string;
  name: string;
  label: string;
  value?: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-fg-muted mb-1 block text-xs leading-tight">
        {label}
      </label>
      <Input
        id={id}
        name={name}
        type="number"
        min={0}
        max={100}
        step="1"
        defaultValue={value ?? ""}
        className="h-9"
      />
    </div>
  );
}

/** A median with its 25th and 75th percentiles beneath, or an explicit "Not published". */
function Median({
  a,
  b,
  c,
  fmt,
}: {
  a: number | string | null;
  b: number | string | null;
  c: number | string | null;
  fmt: (n: number) => string;
}) {
  if (b === null) return <Missing reason="not_published" />;
  return (
    <span className="num">
      <span className="text-fg text-[1.0625rem]">{fmt(Number(b))}</span>
      {a !== null && c !== null ? (
        <span className="t-meta block">
          {fmt(Number(a))}–{fmt(Number(c))}
        </span>
      ) : null}
    </span>
  );
}

function facts(r: DirectoryRow): string {
  const status = r.accreditation_status === "aba_approved" ? null : r.accreditation_status;
  return [
    [r.city, r.state].filter(Boolean).join(", ") || "Location not published",
    r.institution_type ? (r.institution_type === "public" ? "Public" : "Private") : null,
    r.offers_part_time ? "Part-time program" : null,
    r.offers_distance_jd ? "Distance J.D." : null,
    status ? accreditationText(status) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Tuition({ r }: { r: DirectoryRow }) {
  if (r.ft_resident_tuition)
    return (
      <>
        <span className="text-[1.0625rem]">{money(r.ft_resident_tuition)}</span>
        {r.ft_nonresident_tuition && r.ft_nonresident_tuition !== r.ft_resident_tuition ? (
          <span className="t-meta block">Nonresident {money(r.ft_nonresident_tuition)}</span>
        ) : null}
      </>
    );
  if (r.ft_resident_per_credit)
    return <span className="text-[1.0625rem]">{money(r.ft_resident_per_credit)} / credit</span>;
  return <Missing reason="not_published" />;
}

type ResultProps = {
  rows: DirectoryRow[];
  savedIds: Set<string>;
  signedIn: boolean;
  evidence: Map<string, AreaEvidence[]>;
};

function ResultsTable({ rows, savedIds, signedIn, evidence }: ResultProps) {
  const sample = rows.find((r) => r.stats_year) ?? rows[0];
  return (
    <div className="hidden md:relative md:block md:overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">
          Law schools with latest published admissions, cost and bar-passage figures
        </caption>
        <thead className="text-left">
          <tr className="border-border-strong border-b">
            <th scope="col" className="t-eyebrow text-fg-muted py-3 pr-4 font-semibold">
              School
            </th>
            <th scope="col" className="t-eyebrow text-fg-muted px-3 py-3 font-semibold">
              Median LSAT
            </th>
            <th scope="col" className="t-eyebrow text-fg-muted px-3 py-3 font-semibold">
              Median GPA
            </th>
            <th scope="col" className="t-eyebrow text-fg-muted px-3 py-3 font-semibold">
              Resident tuition
            </th>
            <th scope="col" className="t-eyebrow text-fg-muted px-3 py-3 font-semibold">
              First-time bar
            </th>
            <th scope="col" className="py-3 pl-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const ev = evidence.get(r.id);
            return (
              <tr key={r.id} className="border-border border-b align-top">
                <th scope="row" className="py-5 pr-4 text-left font-normal">
                  <Link
                    href={`/schools/${r.slug}`}
                    className="hover:text-primary font-serif text-[1.1875rem] leading-snug"
                  >
                    {r.name}
                  </Link>
                  <p className="t-meta mt-1">{facts(r)}</p>
                  {ev?.length ? (
                    <div className="border-border-strong mt-3 border-l-2 pl-3">
                      <p className="t-eyebrow text-fg-muted mb-1.5">Why this school matches</p>
                      <EvidenceList evidence={ev.slice(0, 4)} compact />
                      {ev.length > 4 ? (
                        <Link href={`/schools/${r.slug}?tab=programs`} className="link t-meta">
                          {ev.length - 4} more
                        </Link>
                      ) : null}
                    </div>
                  ) : null}
                </th>
                <td className="px-3 py-5">
                  <Median a={r.lsat_25} b={r.lsat_50} c={r.lsat_75} fmt={(n) => String(n)} />
                </td>
                <td className="px-3 py-5">
                  <Median a={r.gpa_25} b={r.gpa_50} c={r.gpa_75} fmt={(n) => n.toFixed(2)} />
                </td>
                <td className="num px-3 py-5">
                  <Tuition r={r} />
                </td>
                <td className="num px-3 py-5">
                  {r.first_time_pass_pct !== null ? (
                    <span className="text-[1.0625rem]">
                      {Number(r.first_time_pass_pct).toFixed(1)}%
                    </span>
                  ) : (
                    <Missing reason="not_published" />
                  )}
                </td>
                <td className="py-5 pl-3">
                  <div className="flex justify-end gap-1.5">
                    <SaveButton
                      slug={r.slug}
                      schoolName={r.name}
                      initialSaved={savedIds.has(r.id)}
                      signedIn={signedIn}
                      compact
                    />
                    <CompareToggle slug={r.slug} name={r.name} compact />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {sample ? (
        <p className="t-meta num mt-3">
          {[
            sample.stats_year ? `Admissions: fall ${sample.stats_year} entering class` : null,
            sample.tuition_year ? `Tuition: ${sample.tuition_year}` : null,
            sample.bar_class ? `Bar passage: ${sample.bar_class} graduates` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          . A school&rsquo;s own profile states the year of each of its figures.
        </p>
      ) : null}
    </div>
  );
}

function ResultsCards({ rows, savedIds, signedIn, evidence }: ResultProps) {
  return (
    <ul className="md:hidden">
      {rows.map((r) => {
        const ev = evidence.get(r.id);
        return (
          <li key={r.id} className="border-border border-b py-5">
            <Link
              href={`/schools/${r.slug}`}
              className="text-fg hover:text-primary font-serif text-[1.25rem] leading-snug"
            >
              {r.name}
            </Link>
            <p className="t-meta mt-1">{facts(r)}</p>
            {ev?.length ? (
              <div className="border-border-strong mt-3 border-l-2 pl-3">
                <p className="t-eyebrow text-fg-muted mb-1.5">Why this school matches</p>
                <EvidenceList evidence={ev.slice(0, 3)} compact />
              </div>
            ) : null}
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-fg-muted text-xs">Median LSAT</dt>
                <dd>
                  <Median a={r.lsat_25} b={r.lsat_50} c={r.lsat_75} fmt={(n) => String(n)} />
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted text-xs">Median GPA</dt>
                <dd>
                  <Median a={r.gpa_25} b={r.gpa_50} c={r.gpa_75} fmt={(n) => n.toFixed(2)} />
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted text-xs">Resident tuition</dt>
                <dd className="num">
                  <Tuition r={r} />
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted text-xs">First-time bar</dt>
                <dd className="num text-[1.0625rem]">
                  {r.first_time_pass_pct !== null ? (
                    `${Number(r.first_time_pass_pct).toFixed(1)}%`
                  ) : (
                    <Missing reason="not_published" />
                  )}
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex gap-2">
              <SaveButton
                slug={r.slug}
                schoolName={r.name}
                initialSaved={savedIds.has(r.id)}
                signedIn={signedIn}
                compact
              />
              <CompareToggle slug={r.slug} name={r.name} compact />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
