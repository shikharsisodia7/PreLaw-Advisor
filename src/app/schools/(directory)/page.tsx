import type { Metadata } from "next";
import Link from "next/link";
import { inArray } from "drizzle-orm";
import { SlidersHorizontal, Search } from "lucide-react";
import { savedSchools } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { REGIONS, STATES, stateName } from "@/lib/geo";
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
import { Badge } from "@/components/ui/badge";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { Missing } from "@/components/data/value";
import { SaveButton } from "@/components/schools/save-button";
import { CompareToggle, CompareTray } from "@/components/schools/compare-store";
import { AccreditationBadge } from "@/components/schools/accreditation-badge";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Law school directory",
  description:
    "Search and filter every ABA-approved law school by location, program format, published admissions statistics, cost and outcomes.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

function money(v: string | null) {
  return v === null
    ? null
    : Number(v).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      });
}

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
  const savedIds =
    user && rows.length
      ? new Set(
          (
            await withUserScope(user.id, (tx) =>
              tx
                .select({ id: savedSchools.lawSchoolId })
                .from(savedSchools)
                .where(
                  inArray(
                    savedSchools.lawSchoolId,
                    rows.map((r) => r.id),
                  ),
                ),
            )
          ).map((r) => r.id),
        )
      : new Set<string>();
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (extra: Record<string, string | undefined>) =>
    filtersToParams(filters, { sort: sort === "name" ? undefined : sort, ...extra });
  const originalQ = (Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <header className="mb-6">
        <h1 className="text-3xl font-semibold sm:text-4xl">Law school directory</h1>
        <p className="text-fg-muted mt-2 max-w-3xl">
          All {facets.total} active ABA Council-approved and provisionally approved J.D. schools.
          Figures are the latest verified values from official ABA disclosures; each school page
          shows the year and source for every number.
        </p>
      </header>

      <form
        method="get"
        action="/schools"
        role="search"
        className="mb-4 flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor="q" className="sr-only">
          Search schools
        </label>
        <div className="relative flex-1">
          <Search
            className="text-fg-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            id="q"
            name="q"
            defaultValue={originalQ}
            placeholder='Try "California part-time law schools" or "median LSAT under 165"'
            className="h-11 pl-9"
          />
        </div>
        {sort !== "name" ? <input type="hidden" name="sort" value={sort} /> : null}
        <button className="bg-primary text-on-primary hover:bg-primary-strong h-11 rounded-lg px-5 text-sm font-medium">
          Search
        </button>
      </form>

      {chips.length ? (
        <div className="border-info/25 bg-info-soft mb-4 rounded-lg border px-4 py-3 text-sm">
          <p className="text-info font-medium">We read your search as these filters:</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <li key={c.key + c.label}>
                <Badge tone="info">{c.label}</Badge>
              </li>
            ))}
            {filters.q ? (
              <li>
                <Badge tone="neutral">Text: “{filters.q}”</Badge>
              </li>
            ) : null}
          </ul>
          <p className="text-fg-muted mt-2 text-xs">
            Filters are applied to published data only; nothing here is generated or estimated.
          </p>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[17rem_1fr]">
        <FilterPanel filters={filters} sort={sort} facets={facets} />

        <section aria-labelledby="results-heading" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id="results-heading" className="text-lg font-semibold">
              {total.toLocaleString("en-US")} {total === 1 ? "school" : "schools"}
            </h2>
            <form method="get" action="/schools" className="flex items-center gap-2">
              {Object.entries(
                Object.fromEntries(new URLSearchParams(filtersToParams(filters))),
              ).map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
              <label htmlFor="sort" className="text-fg-muted text-sm">
                Sort
              </label>
              <Select id="sort" name="sort" defaultValue={sort} className="h-9 w-auto">
                {Object.entries(SORTS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
              <button className="border-border-strong bg-surface hover:bg-surface-muted h-9 rounded-lg border px-3 text-sm font-medium">
                Apply
              </button>
            </form>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              title="No schools match these filters"
              action={
                <Link href="/schools" className="text-primary text-sm font-medium hover:underline">
                  Clear all filters
                </Link>
              }
            >
              Filters only match schools whose published data meets every condition. Try widening a
              range or removing a filter.
            </EmptyState>
          ) : (
            <>
              <ResultsTable rows={rows} savedIds={savedIds} signedIn={!!user} />
              <ResultsCards rows={rows} savedIds={savedIds} signedIn={!!user} />
              <nav
                aria-label="Pagination"
                className="mt-6 flex items-center justify-between gap-2 text-sm"
              >
                {page > 1 ? (
                  <Link
                    className="border-border-strong hover:bg-surface-muted rounded-lg border px-3 py-2"
                    href={`/schools?${qs({ page: String(page - 1) })}`}
                  >
                    ← Previous
                  </Link>
                ) : (
                  <span />
                )}
                <span className="text-fg-muted">
                  Page {page} of {pages}
                </span>
                {page < pages ? (
                  <Link
                    className="border-border-strong hover:bg-surface-muted rounded-lg border px-3 py-2"
                    href={`/schools?${qs({ page: String(page + 1) })}`}
                  >
                    Next →
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            </>
          )}
          <p className="text-fg-muted mt-6 text-xs">
            LSAT and GPA figures are the published 25th/50th/75th percentiles of each school&rsquo;s
            most recent entering class. They describe a past class and are not an admissions
            prediction.
          </p>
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
}: {
  filters: DirectoryFilters;
  sort: string;
  facets: Awaited<ReturnType<typeof directoryFacets>>;
}) {
  const body = (
    <form method="get" action="/schools" className="space-y-5 text-sm">
      {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
      {sort !== "name" ? <input type="hidden" name="sort" value={sort} /> : null}
      <fieldset className="space-y-2">
        <legend className="mb-1 font-semibold">Location</legend>
        <label htmlFor="f-region" className="sr-only">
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
        <label htmlFor="f-state" className="sr-only">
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
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="mb-1 font-semibold">Program &amp; school</legend>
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
        <label htmlFor="f-type" className="sr-only">
          Institution type
        </label>
        <Select id="f-type" name="type" defaultValue={filters.type ?? ""}>
          <option value="">Public or private</option>
          <option value="public">Public ({facets.public})</option>
          <option value="private">Private ({facets.private})</option>
        </Select>
        <label htmlFor="f-status" className="sr-only">
          Accreditation status
        </label>
        <Select id="f-status" name="status" defaultValue={filters.status ?? ""}>
          <option value="">Any ABA status</option>
          <option value="aba_approved">Fully approved</option>
          <option value="aba_provisional">Provisionally approved ({facets.provisional})</option>
          <option value="aba_probation">On probation</option>
          <option value="aba_teach_out">Teach-out plan</option>
        </Select>
      </fieldset>
      <RangeFieldset
        legend="Median LSAT"
        minName="lsatMin"
        maxName="lsatMax"
        min={filters.lsatMin}
        max={filters.lsatMax}
        step="1"
        placeholder={["140", "180"]}
      />
      <RangeFieldset
        legend="Median undergraduate GPA"
        minName="gpaMin"
        maxName="gpaMax"
        min={filters.gpaMin}
        max={filters.gpaMax}
        step="0.01"
        placeholder={["3.00", "4.00"]}
      />
      <RangeFieldset
        legend="Resident tuition ($/yr)"
        minName="tuitionMin"
        maxName="tuitionMax"
        min={filters.tuitionMin}
        max={filters.tuitionMax}
        step="1000"
        placeholder={["0", "80000"]}
      />
      <RangeFieldset
        legend="First-year class size"
        minName="classMin"
        maxName="classMax"
        min={filters.classMin}
        max={filters.classMax}
        step="1"
        placeholder={["50", "600"]}
      />
      <fieldset className="space-y-2">
        <legend className="mb-1 font-semibold">Outcomes &amp; aid (minimums)</legend>
        <NumberInput
          id="f-bar"
          name="barPassMin"
          label="First-time bar passage ≥ %"
          value={filters.barPassMin}
        />
        <NumberInput
          id="f-emp"
          name="employmentPctMin"
          label="FT/LT bar-passage-required jobs ≥ % of grads"
          value={filters.employmentPctMin}
        />
        <NumberInput
          id="f-grants"
          name="grantsPctMin"
          label="Students receiving grants ≥ %"
          value={filters.grantsPctMin}
        />
      </fieldset>
      <div className="flex gap-2">
        <button className="bg-primary text-on-primary hover:bg-primary-strong h-10 flex-1 rounded-lg text-sm font-medium">
          Apply filters
        </button>
        <Link
          href="/schools"
          className="border-border-strong hover:bg-surface-muted inline-flex h-10 items-center rounded-lg border px-3 text-sm font-medium"
        >
          Reset
        </Link>
      </div>
    </form>
  );
  return (
    <aside aria-label="Filters">
      <details className="border-border bg-surface rounded-xl border p-4 lg:hidden">
        <summary className="flex cursor-pointer items-center gap-2 font-semibold">
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Filters
        </summary>
        <div className="mt-4">{body}</div>
      </details>
      <div className="border-border bg-surface sticky top-20 hidden max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-xl border p-4 lg:block">
        {body}
      </div>
    </aside>
  );
}

function RangeFieldset({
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
      <legend className="mb-1.5 font-semibold">{legend}</legend>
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

function NumberInput({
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
      <label htmlFor={id} className="text-fg-muted mb-1 block text-xs">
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

function trio(
  a: number | string | null,
  b: number | string | null,
  c: number | string | null,
  fmt: (n: number) => string,
) {
  if (b === null) return <Missing reason="not_published" />;
  return (
    <span className="num">
      <span className="text-fg-muted">{a !== null ? fmt(Number(a)) : "—"}</span>{" "}
      <strong className="text-fg font-semibold">{fmt(Number(b))}</strong>{" "}
      <span className="text-fg-muted">{c !== null ? fmt(Number(c)) : "—"}</span>
    </span>
  );
}

function ResultsTable({
  rows,
  savedIds,
  signedIn,
}: {
  rows: DirectoryRow[];
  savedIds: Set<string>;
  signedIn: boolean;
}) {
  return (
    <div className="border-border bg-surface hidden overflow-hidden rounded-xl border md:block">
      <table className="w-full text-sm">
        <caption className="sr-only">
          Law schools with latest published admissions, cost and bar-passage figures
        </caption>
        <thead className="bg-surface-muted text-fg-muted text-left text-xs">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">
              School
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              LSAT 25 / 50 / 75
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              GPA 25 / 50 / 75
            </th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">
              Resident tuition
            </th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">
              1st-time bar
            </th>
            <th scope="col" className="px-3 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-border divide-y">
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-surface-muted/50 align-top">
              <th scope="row" className="px-4 py-3 text-left font-normal">
                <Link
                  href={`/schools/${r.slug}`}
                  className="text-fg hover:text-primary font-semibold hover:underline"
                >
                  {r.name}
                </Link>
                <div className="text-fg-muted mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                  <span>
                    {[r.city, r.state].filter(Boolean).join(", ") || "Location not published"}
                  </span>
                  {r.institution_type ? (
                    <span>· {r.institution_type === "public" ? "Public" : "Private"}</span>
                  ) : null}
                  {r.offers_part_time ? <Badge tone="neutral">Part-time</Badge> : null}
                  <AccreditationBadge status={r.accreditation_status} hideApproved />
                </div>
              </th>
              <td className="px-3 py-3">
                {trio(r.lsat_25, r.lsat_50, r.lsat_75, (n) => String(n))}
                {r.stats_year ? (
                  <div className="text-fg-muted text-[11px]">Fall {r.stats_year} class</div>
                ) : null}
              </td>
              <td className="px-3 py-3">
                {trio(r.gpa_25, r.gpa_50, r.gpa_75, (n) => n.toFixed(2))}
              </td>
              <td className="num px-3 py-3 text-right">
                {r.ft_resident_tuition ? (
                  money(r.ft_resident_tuition)
                ) : r.ft_resident_per_credit ? (
                  <>{money(r.ft_resident_per_credit)} / credit</>
                ) : (
                  <Missing reason="not_published" />
                )}
                {r.ft_nonresident_tuition && r.ft_nonresident_tuition !== r.ft_resident_tuition ? (
                  <div className="text-fg-muted text-[11px]">
                    Nonresident {money(r.ft_nonresident_tuition)}
                  </div>
                ) : null}
                {r.tuition_year ? (
                  <div className="text-fg-muted text-[11px]">{r.tuition_year}</div>
                ) : null}
              </td>
              <td className="num px-3 py-3 text-right">
                {r.first_time_pass_pct !== null ? (
                  `${Number(r.first_time_pass_pct).toFixed(1)}%`
                ) : (
                  <Missing reason="not_published" />
                )}
                {r.bar_class ? (
                  <div className="text-fg-muted text-[11px]">Class of {r.bar_class}</div>
                ) : null}
              </td>
              <td className="px-3 py-3">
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
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResultsCards({
  rows,
  savedIds,
  signedIn,
}: {
  rows: DirectoryRow[];
  savedIds: Set<string>;
  signedIn: boolean;
}) {
  return (
    <ul className="grid gap-3 md:hidden">
      {rows.map((r) => (
        <li key={r.id} className="border-border bg-surface rounded-xl border p-4">
          <Link
            href={`/schools/${r.slug}`}
            className="text-fg hover:text-primary font-serif text-lg font-semibold"
          >
            {r.name}
          </Link>
          <p className="text-fg-muted text-xs">
            {[r.city, r.state].filter(Boolean).join(", ") || "Location not published"}
            {r.institution_type
              ? ` · ${r.institution_type === "public" ? "Public" : "Private"}`
              : ""}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <div>
              <dt className="text-fg-muted text-xs">LSAT 25/50/75</dt>
              <dd>{trio(r.lsat_25, r.lsat_50, r.lsat_75, (n) => String(n))}</dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs">GPA 25/50/75</dt>
              <dd>{trio(r.gpa_25, r.gpa_50, r.gpa_75, (n) => n.toFixed(2))}</dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs">Resident tuition</dt>
              <dd className="num">
                {r.ft_resident_tuition ? (
                  money(r.ft_resident_tuition)
                ) : r.ft_resident_per_credit ? (
                  <>{money(r.ft_resident_per_credit)} / credit</>
                ) : (
                  <Missing reason="not_published" />
                )}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs">First-time bar</dt>
              <dd className="num">
                {r.first_time_pass_pct !== null ? (
                  `${Number(r.first_time_pass_pct).toFixed(1)}%`
                ) : (
                  <Missing reason="not_published" />
                )}
              </dd>
            </div>
          </dl>
          <div className="mt-3 flex gap-2">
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
      ))}
    </ul>
  );
}

export { STATES };
