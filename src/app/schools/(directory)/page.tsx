import type { Metadata } from "next";
import Link from "next/link";
import { inArray } from "drizzle-orm";
import { savedSchools } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { parseSearchQuery } from "@/lib/search-parse";
import { getSessionUser } from "@/lib/session";
import { searchAllowed, TooManySearches } from "@/server/search-limit";
import {
  directoryFacets,
  directoryStateCounts,
  filtersFromParams,
  filtersToParams,
  PAGE_SIZE,
  searchDirectory,
  SORTS,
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

export default async function SchoolsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const parsed = filtersFromParams(sp);
  let { filters } = parsed;
  const { sort, page } = parsed;
  const view: "list" | "map" =
    (Array.isArray(sp.view) ? sp.view[0] : sp.view) === "map" ? "map" : "list";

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

  if (filters.q && !(await searchAllowed("schools"))) return <TooManySearches />;

  const [{ rows, total }, facets, user, stateCounts] = await Promise.all([
    searchDirectory(filters, sort, view === "map" ? 1 : page),
    directoryFacets(),
    getSessionUser(),
    view === "map" ? directoryStateCounts(filters) : Promise.resolve([]),
  ]);
  const listed = view === "list" ? rows : [];
  const [savedIds, evidence] = await Promise.all([
    user && listed.length
      ? withUserScope(user.id, (tx) =>
          tx
            .select({ id: savedSchools.lawSchoolId })
            .from(savedSchools)
            .where(
              inArray(
                savedSchools.lawSchoolId,
                listed.map((r) => r.id),
              ),
            ),
        ).then((r) => new Set(r.map((x) => x.id)))
      : Promise.resolve(new Set<string>()),
    filters.area && listed.length
      ? evidenceForSchools(
          listed.map((r) => r.id),
          filters.area,
        )
      : Promise.resolve(new Map<string, AreaEvidence[]>()),
  ]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const sortParam = sort === "name" ? undefined : sort;
  const qs = (extra: Record<string, string | undefined>) =>
    filtersToParams(filters, { sort: sortParam, ...extra });
  const originalQ = (Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "";
  const areaName = filters.area
    ? (facets.areaNames.find((a) => a.slug === filters.area)?.name ?? null)
    : null;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);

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
                {filters.q ? <li>· Text: “{filters.q}”</li> : null}
              </ul>
              <p className="t-meta mt-2">
                Filters are applied to published data only; nothing here is generated or estimated.
              </p>
            </div>
          ) : null}

          <section aria-labelledby="results-heading" className="min-w-0">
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
                {view === "list" ? (
                  <LiveForm
                    method="get"
                    action="/schools"
                    className="flex w-full min-w-0 items-center gap-2 sm:w-auto"
                  >
                    {Object.entries(
                      Object.fromEntries(new URLSearchParams(filtersToParams(filters))),
                    ).map(([k, v]) => (
                      <input key={k} type="hidden" name={k} value={v} />
                    ))}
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
                      {Object.entries(SORTS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </CompactSelect>
                    <noscript>
                      <button className="pill-outline h-9 px-4 text-sm font-semibold">Apply</button>
                    </noscript>
                  </LiveForm>
                ) : null}
                <ViewToggle
                  view={view}
                  listHref={`/schools?${qs({})}`}
                  mapHref={`/schools?${qs({ view: "map" })}`}
                />
              </div>
            </div>

            <ActiveChips filters={filters} sort={sort} view={view} facets={facets} />

            {total === 0 ? (
              <EmptyState
                className="mt-6"
                title="No schools match these filters"
                action={
                  <Link href="/schools" className="link text-sm font-semibold">
                    Clear all filters
                  </Link>
                }
              >
                Filters only match schools whose published data meets every condition. Try widening
                a range or removing a filter.
                {filters.area
                  ? " An area-of-law filter matches only schools with programs that have been verified, so a school can teach the subject and still not appear."
                  : ""}
              </EmptyState>
            ) : view === "map" ? (
              <MapView
                counts={stateCounts}
                total={total}
                stateHref={(code) =>
                  `/schools?${filtersToParams({ ...filters, states: [code] }, { sort: sortParam })}`
                }
              />
            ) : (
              <>
                <ResultsTable
                  rows={rows}
                  savedIds={savedIds}
                  signedIn={!!user}
                  evidence={evidence}
                  sort={sort}
                  href={(k) =>
                    `/schools?${qs({ sort: k === "name" ? undefined : k, page: undefined })}`
                  }
                />
                <ResultsCards
                  rows={rows}
                  savedIds={savedIds}
                  signedIn={!!user}
                  evidence={evidence}
                />
                <Pagination
                  page={page}
                  pages={pages}
                  href={(p) => `/schools?${qs({ page: String(p) })}`}
                />
              </>
            )}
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
