import type { Metadata } from "next";
import Link from "next/link";
import { inArray } from "drizzle-orm";
import { savedSchools } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { parseSearchQuery } from "@/lib/search-parse";
import { exclusionText } from "@/lib/exclusion-text";
import { getSessionUser } from "@/lib/session";
import { searchAllowed, TooManySearches } from "@/server/search-limit";
import {
  directoryFacets,
  directoryStateCounts,
  directoryUnknownExclusions,
  filtersFromParams,
  filtersToParams,
  PAGE_SIZE,
  searchDirectory,
  SORTS,
  type ExploreFilters,
  type SortKey,
  type UnknownExclusion,
} from "@/server/directory";
import { evidenceForSchools, type AreaEvidence } from "@/server/taxonomy";
import { EmptyState } from "@/components/ui/states";
import { CompareTray } from "@/components/schools/compare-store";
import { LiveForm } from "@/components/schools/live-form";
import { CompactSelect } from "@/components/schools/filter-section";
import { ExploreBand } from "@/components/schools/explore-band";
import { ActiveChips, FilterPanel } from "@/components/schools/directory-filters";
import {
  MapView,
  Pagination,
  ResultsCards,
  ResultsTable,
  ViewToggle,
} from "@/components/schools/directory-results";
import { DataFreshness } from "@/components/editorial/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Law school directory",
  description:
    "Search and filter every ABA-approved law school by location, program format, area of law, published admissions statistics, cost and outcomes.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

type ReadChips = ReturnType<typeof parseSearchQuery>["chips"];
type View = "list" | "map";
type Listed = Awaited<ReturnType<typeof searchDirectory>>["rows"];

/** Natural-language query → inspectable filters (only when the user typed free text). */
function readQuery(parsedFilters: ExploreFilters): { filters: ExploreFilters; chips: ReadChips } {
  let filters = parsedFilters;
  let chips: ReadChips = [];
  if (filters.q && !filters.literal) {
    const nl = parseSearchQuery(filters.q);
    if (nl.chips.length) {
      chips = nl.chips;
      filters = { ...filters, ...nl.filters, q: nl.filters.q };
      if (!nl.filters.q) delete filters.q;
    }
  }
  return { filters, chips };
}

/** The listed schools this user has saved. */
function savedIdsFor(userId: string | undefined, listed: Listed): Promise<Set<string>> {
  if (!userId || !listed.length) return Promise.resolve(new Set<string>());
  return withUserScope(userId, (tx) =>
    tx
      .select({ id: savedSchools.lawSchoolId })
      .from(savedSchools)
      .where(
        inArray(
          savedSchools.lawSchoolId,
          listed.map((r) => r.id),
        ),
      ),
  ).then((r) => new Set(r.map((x) => x.id)));
}

/** Verified program evidence for the listed schools in the chosen area. */
function evidenceFor(area: string | undefined, programKind: string | undefined, listed: Listed) {
  if (!area || !listed.length) return Promise.resolve(new Map<string, AreaEvidence[]>());
  return evidenceForSchools(
    listed.map((r) => r.id),
    area,
    programKind,
  );
}

function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function viewFrom(raw: string | string[] | undefined): View {
  return firstParam(raw) === "map" ? "map" : "list";
}

type Facets = Awaited<ReturnType<typeof directoryFacets>>;

function areaNameFor(area: string | undefined, facets: Facets): string | null {
  return area ? (facets.areaNames.find((a) => a.slug === area)?.name ?? null) : null;
}

function rangeFor(total: number, page: number): { from: number; to: number } {
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);
  return { from, to };
}

/** Results count, range line, sort control and list/map toggle. */
function ResultsHeading({
  total,
  view,
  page,
  areaName,
  filters,
  sort,
  listHref,
  mapHref,
}: Readonly<{
  total: number;
  view: View;
  page: number;
  areaName: string | null;
  filters: ExploreFilters;
  sort: SortKey;
  listHref: string;
  mapHref: string;
}>) {
  const { from, to } = rangeFor(total, page);
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 id="results-heading" className="t-h2">
          {total.toLocaleString("en-US")} {total === 1 ? "school" : "schools"}
        </h2>
        {total > 0 ? (
          <p className="t-meta num mt-1">
            {view === "map" ? "Shown on the map by state" : `Showing ${from}–${to}`}
            {areaName ? ` with verified programs in ${areaName}` : ""}
          </p>
        ) : null}
      </div>
      <div className="flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto">
        {view === "list" ? <SortForm filters={filters} sort={sort} /> : null}
        <ViewToggle view={view} listHref={listHref} mapHref={mapHref} />
      </div>
    </div>
  );
}

export default async function SchoolsPage({ searchParams }: Readonly<{ searchParams: SP }>) {
  const sp = await searchParams;
  const parsed = filtersFromParams(sp);
  const { page } = parsed;
  const view = viewFrom(sp.view);
  const { filters, chips } = readQuery(parsed.filters);
  // Text in the URL makes relevance the default order. When every word was read as a filter,
  // there is nothing left to match, so relevance falls back to name order.
  const defaultSort: SortKey = parsed.filters.q ? "relevance" : "name";
  const sort: SortKey = parsed.sort === "relevance" && !filters.q ? "name" : parsed.sort;

  if (filters.q && !(await searchAllowed("schools"))) return <TooManySearches />;

  const [{ rows, total }, facets, user, stateCounts, excluded] = await Promise.all([
    searchDirectory(filters, sort, view === "map" ? 1 : page),
    directoryFacets(),
    getSessionUser(),
    view === "map" ? directoryStateCounts(filters) : Promise.resolve([]),
    directoryUnknownExclusions(filters),
  ]);
  const listed = view === "list" ? rows : [];
  const [savedIds, evidence] = await Promise.all([
    savedIdsFor(user?.id, listed),
    evidenceFor(filters.area, filters.programKind, listed),
  ]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const sortParam = sort === defaultSort ? undefined : sort;
  const qs = (extra: Record<string, string | undefined>) =>
    filtersToParams(filters, { sort: sortParam, ...extra });
  const originalQ = firstParam(sp.q) ?? "";
  const areaName = areaNameFor(filters.area, facets);

  return (
    <div className="bg-band pb-24">
      <ExploreBand
        title="Law school directory"
        lead={`All ${facets.total} active J.D. programs on the ABA Council’s list of approved and provisionally approved schools. Figures are the latest verified values from official ABA disclosures.`}
        query={originalQ}
        hidden={{ sort: sortParam, view: view === "map" ? "map" : undefined }}
      />

      <div className="page-x grid grid-cols-1 gap-x-8 gap-y-6 pt-8 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <aside
          aria-label="Filters"
          className="lg:border-border lg:bg-surface min-w-0 lg:self-start lg:rounded-lg lg:border lg:px-5 lg:pt-5 lg:pb-2"
        >
          <FilterPanel
            filters={filters}
            sort={sort}
            view={view}
            facets={facets}
            hasQuery={!!originalQ}
          />
        </aside>
        <div className="min-w-0">
          {chips.length ? (
            <ReadAsFilters chips={chips} q={filters.q} literalHref={literalHref(originalQ)} />
          ) : null}

          <section aria-labelledby="results-heading" className="min-w-0">
            <ResultsHeading
              total={total}
              view={view}
              page={page}
              areaName={areaName}
              filters={filters}
              sort={sort}
              listHref={`/schools?${qs({})}`}
              mapHref={`/schools?${qs({ view: "map" })}`}
            />

            <ActiveChips filters={filters} sort={sortParam ?? "name"} view={view} facets={facets} />
            <UnknownExclusions excluded={excluded} />

            <DirectoryResults
              total={total}
              view={view}
              filters={filters}
              sortParam={sortParam}
              defaultSort={defaultSort}
              rows={rows}
              savedIds={savedIds}
              signedIn={!!user}
              evidence={evidence}
              sort={sort}
              page={page}
              pages={pages}
              stateCounts={stateCounts}
            />
          </section>
          <DataFreshness className="mt-6 max-w-3xl">
            LSAT and GPA figures are the published medians of each school&rsquo;s most recent
            entering class, with the 25th and 75th percentiles beneath. Each dataset states its own
            year. They describe a past class and are not an admissions prediction. Results are in
            the order you choose; the directory does not rank schools. Other law schools in the
            United States, including closed ones, are listed separately without profiles.
          </DataFreshness>
        </div>
      </div>
      <CompareTray />
    </div>
  );
}

/** The same text searched as words, without reading it into filters. */
function literalHref(q: string): string {
  return `/schools?${new URLSearchParams({ q, nl: "0" }).toString()}`;
}

/**
 * Schools a filter could not judge because nothing is reported for it. They are not shown,
 * and they did not fail the filter; the count says how many there are.
 */
function UnknownExclusions({ excluded }: Readonly<{ excluded: UnknownExclusion[] }>) {
  if (!excluded.length) return null;
  return (
    <div className="border-border bg-surface mt-4 rounded-lg border px-4 py-3 text-sm">
      <p className="font-semibold">Not shown because nothing is reported for a filter you set</p>
      <ul className="text-fg-muted mt-1 list-disc space-y-0.5 pl-5">
        {excluded.map((e) => (
          <li key={e.keys.join(",")} data-excluded={`${e.keys[0]}:${e.count}`}>
            {exclusionText(e)}
          </li>
        ))}
      </ul>
      <p className="t-meta mt-1">
        A school with no reported value has not failed the filter. Remove the filter to see these
        schools; their profiles say what is missing and why.
      </p>
    </div>
  );
}

function ReadAsFilters({
  chips,
  q,
  literalHref,
}: Readonly<{ chips: ReadChips; q: string | undefined; literalHref: string }>) {
  return (
    <div className="border-info/25 bg-info-soft mb-5 rounded-lg border px-5 py-4 text-[0.9375rem]">
      <p className="font-semibold">We read your search as these filters:</p>
      <ul className="mt-2 flex flex-wrap gap-x-2 gap-y-1">
        {chips.map((c, i) => (
          <li key={c.key + c.label} className="flex items-center gap-2">
            {i > 0 ? (
              <span aria-hidden className="text-fg-muted">
                ·
              </span>
            ) : null}
            {c.label}
          </li>
        ))}
        {q ? <li>· Text: “{q}”</li> : null}
      </ul>
      <p className="t-meta mt-2">
        Filters are applied to published data only; nothing here is generated or estimated.{" "}
        <Link href={literalHref} className="link">
          Search for these words in school names instead
        </Link>
      </p>
    </div>
  );
}

function SortForm({ filters, sort }: Readonly<{ filters: ExploreFilters; sort: SortKey }>) {
  return (
    <LiveForm
      key={filtersToParams(filters, { sort })}
      method="get"
      action="/schools"
      className="flex w-full min-w-0 items-center gap-2 sm:w-auto"
    >
      {Object.entries(Object.fromEntries(new URLSearchParams(filtersToParams(filters)))).map(
        ([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ),
      )}
      <label
        htmlFor="sort"
        className="text-fg-muted text-[0.8125rem] font-semibold whitespace-nowrap"
      >
        Sort by
      </label>
      <CompactSelect
        id="sort"
        name="sort"
        defaultValue={sort}
        className="w-auto max-w-full min-w-0 flex-1 sm:max-w-[17rem] sm:flex-none"
      >
        {Object.entries(SORTS)
          .filter(([k]) => k !== "relevance" || filters.q)
          .map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
      </CompactSelect>
      <noscript>
        <button className="pill-outline h-9 px-4 text-sm font-semibold">Apply</button>
      </noscript>
    </LiveForm>
  );
}

function DirectoryResults({
  total,
  view,
  filters,
  sortParam,
  defaultSort,
  rows,
  savedIds,
  signedIn,
  evidence,
  sort,
  page,
  pages,
  stateCounts,
}: Readonly<{
  total: number;
  view: View;
  filters: ExploreFilters;
  sortParam: SortKey | undefined;
  defaultSort: SortKey;
  rows: Listed;
  savedIds: Set<string>;
  signedIn: boolean;
  evidence: Map<string, AreaEvidence[]>;
  sort: SortKey;
  page: number;
  pages: number;
  stateCounts: Awaited<ReturnType<typeof directoryStateCounts>>;
}>) {
  const qs = (extra: Record<string, string | undefined>) =>
    filtersToParams(filters, { sort: sortParam, ...extra });
  if (total === 0)
    return (
      <EmptyState
        className="mt-6"
        title="No schools match these filters"
        action={
          <Link href="/schools" className="link text-sm font-semibold">
            Clear all filters
          </Link>
        }
      >
        Filters only match schools whose published data meets every condition. Try widening a range
        or removing a filter.
        {filters.area
          ? " An area-of-law filter matches only schools with programs that have been verified, so a school can teach the subject and still not appear."
          : ""}
      </EmptyState>
    );
  if (view === "map")
    return (
      <MapView
        counts={stateCounts}
        total={total}
        stateHref={(code) =>
          `/schools?${filtersToParams({ ...filters, states: [code] }, { sort: sortParam })}`
        }
      />
    );
  return (
    <>
      <ResultsTable
        rows={rows}
        savedIds={savedIds}
        signedIn={signedIn}
        evidence={evidence}
        sort={sort}
        href={(k) => `/schools?${qs({ sort: k === defaultSort ? undefined : k, page: undefined })}`}
      />
      <ResultsCards rows={rows} savedIds={savedIds} signedIn={signedIn} evidence={evidence} />
      <Pagination page={page} pages={pages} href={(p) => `/schools?${qs({ page: String(p) })}`} />
    </>
  );
}
