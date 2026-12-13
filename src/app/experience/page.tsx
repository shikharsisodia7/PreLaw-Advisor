import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { STATES } from "@/lib/geo";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import { getSessionUser } from "@/lib/session";
import {
  activeFilterCount,
  DUE_WINDOW_LABELS,
  DUE_WINDOWS,
  EXPERIENCE_TYPE_LABELS,
  EXPERIENCE_TYPES,
  filtersToQuery,
  OPPORTUNITY_SORT_LABELS,
  OPPORTUNITY_SORTS,
  PAY_FILTER_LABELS,
  PAY_FILTERS,
  parseOpportunityFilters,
  type OpportunityFilters,
} from "@/lib/opportunities/filters";
import {
  LISTING_STATUS_LABELS,
  LISTING_STATUSES,
  type ListingStatus,
} from "@/lib/opportunities/availability";
import {
  CATEGORY_DESCRIPTIONS,
  CATEGORY_LABELS,
  CLASS_YEARS,
  CLASS_YEAR_LABELS,
  EMPLOYER_TYPES,
  EMPLOYER_TYPE_LABELS,
  OPPORTUNITY_CATEGORIES,
  TERMS,
  TERM_LABELS,
} from "@/lib/opportunities/labels";
import { saveOpportunity } from "@/server/actions/opportunities";
import { backWith } from "@/server/forms";
import {
  listActivePracticeAreas,
  listPublishedOpportunities,
  publishedFacets,
  savedOpportunityIds,
} from "@/server/opportunities";
import { Band, PageMasthead } from "@/components/editorial/layout";
import { FilterGroup } from "@/components/editorial/data";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { FilterShell, LiveForm } from "@/components/schools/live-form";
import {
  ListingRow,
  ListingTable,
  type ListingSaveState,
  type ListingSummary,
} from "@/components/opportunities/listing-row";
import {
  AppliedFilters,
  ExploreLayout,
  MastheadSearch,
  Pager,
  ResultsHeader,
  SortControl,
  ViewToggle,
} from "@/components/explore/explore";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Experience Finder",
  description:
    "Legal internships, court and government programs, and other prelaw experiences for undergraduates. Every listing is checked by a person against the organization's official page.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

/** Save from the directory, then come back to the same results with a message. */
async function saveFromList(opportunityId: string, back: string) {
  "use server";
  const safeBack = back.startsWith("/experience") ? back : "/experience";
  backWith(safeBack, await saveOpportunity(opportunityId), "Saved to your opportunities.");
}

const MODE_LABELS = { in_person: "In person", remote: "Remote", hybrid: "Hybrid" } as const;

/** Applied filters as chips; each links to the same results without that filter. */
function chipsFor(
  f: OpportunityFilters,
  areas: { slug: string; name: string }[],
  view: string | undefined,
) {
  const out: { label: string; href: string }[] = [];
  const href = (next: Partial<OpportunityFilters>) => {
    const q = filtersToQuery({ ...f, ...next, page: 1 });
    const sep = q ? "&" : "";
    const v = view ? `${sep}view=${view}` : "";
    return `/experience${q || v ? "?" : ""}${q}${v}`;
  };
  const add = (cond: unknown, label: string, next: Partial<OpportunityFilters>) => {
    if (cond) out.push({ label, href: href(next) });
  };
  add(f.q, `Keywords: “${f.q}”`, { q: null });
  add(f.category, CATEGORY_LABELS[f.category!] ?? "", { category: null });
  add(f.area, `Area: ${areas.find((a) => a.slug === f.area)?.name ?? f.area}`, { area: null });
  add(f.employer, EMPLOYER_TYPE_LABELS[f.employer!] ?? "", { employer: null });
  add(f.type, f.type ? EXPERIENCE_TYPE_LABELS[f.type] : "", { type: null });
  add(f.state, f.state ? (STATES[f.state]?.name ?? f.state) : "", { state: null });
  add(f.remote, "Also remote listings", { remote: false });
  add(f.city, `City: ${f.city}`, { city: null });
  add(f.mode, f.mode ? MODE_LABELS[f.mode] : "", { mode: null });
  for (const p of f.pay)
    add(true, `Pay: ${PAY_FILTER_LABELS[p]}`, { pay: f.pay.filter((x) => x !== p) });
  add(f.term, f.term ? TERM_LABELS[f.term] : "", { term: null });
  add(f.commitment, f.commitment === "full_time" ? "Full time" : "Part time", {
    commitment: null,
  });
  add(f.year, f.year ? CLASS_YEAR_LABELS[f.year] : "", { year: null });
  add(f.majorReq, f.majorReq === "none" ? "No major requirement" : "Has a major requirement", {
    majorReq: null,
  });
  add(f.expReq, f.expReq === "none" ? "No experience required" : "Experience required", {
    expReq: null,
  });
  add(f.before, f.before ? `Deadline by ${formatDateOnly(f.before)}` : "", { before: null });
  add(f.due, f.due ? DUE_WINDOW_LABELS[f.due] : "", { due: null });
  add(f.undergrad, "Open to undergraduates", { undergrad: false });
  add(f.status, f.status ? `Status: ${LISTING_STATUS_LABELS[f.status]}` : "", {
    status: null,
    includeClosed: f.status === "closed" ? false : f.includeClosed,
  });
  add(f.includeClosed && f.status !== "closed", "Including closed listings", {
    includeClosed: false,
  });
  return out;
}

/** The directory address for a query, keeping the table view when it is on. */
function experienceHref(q: string, viewParam: string | undefined): string {
  const sep = q ? "&" : "";
  const viewPart = viewParam ? `${sep}view=table` : "";
  return `/experience${q || viewParam ? "?" : ""}${q}${viewPart}`;
}

function resultsTitle(facetsTotal: number, total: number, filtered: boolean): string {
  if (facetsTotal === 0) return "Listings";
  const plural = total === 1 ? "" : "s";
  return `${total.toLocaleString("en-US")} listing${plural}${filtered ? " match" : ""}`;
}

function openCountLabel(n: number): string {
  if (n <= 0) return "No open listings";
  return `${n} open listing${n === 1 ? "" : "s"}`;
}

function viewFrom(raw: string | string[] | undefined): "table" | "list" {
  const rawView = Array.isArray(raw) ? raw[0] : raw;
  return rawView === "table" ? "table" : "list";
}

/** The "Showing a–b" line under the results title, when there are results. */
function resultsMeta(total: number, page: number, pageSize: number): string | undefined {
  if (total <= 0) return undefined;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return `Showing ${from}–${to}. Open listings come first. The order is not a ranking.`;
}

/** How the save control on one listing should render for this visitor. */
function saveStateFor(
  l: ListingSummary,
  signedIn: boolean,
  saved: Set<string>,
  here: string,
): ListingSaveState {
  if (!signedIn) {
    const next = `/experience/${l.slug}`;
    return { kind: "anonymous", signInHref: `/sign-in?next=${encodeURIComponent(next)}` };
  }
  if (l.id && saved.has(l.id)) return { kind: "saved" };
  return { kind: "unsaved", action: saveFromList.bind(null, l.id!, here) };
}

export default async function ExperiencePage({ searchParams }: Readonly<{ searchParams: SP }>) {
  const sp = await searchParams;
  const f = parseOpportunityFilters(sp);
  const view = viewFrom(sp.view);
  const today = todayIn(DEFAULT_TIME_ZONE);
  const [result, facets, areas, user] = await Promise.all([
    listPublishedOpportunities(f, today),
    publishedFacets(today),
    listActivePracticeAreas(),
    getSessionUser(),
  ]);
  const saved =
    user && result.rows.length
      ? await savedOpportunityIds(
          user.id,
          result.rows.map((r) => r.id),
        )
      : new Set<string>();
  const filtered = activeFilterCount(f) > 0;
  // Listings matching the other filters that are hidden because they are closed or expired.
  const hiddenClosed = result.hiddenClosed;
  const withClosedHref = `/experience?${filtersToQuery({ ...f, includeClosed: true, page: 1 })}`;
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const suggestHref = user ? "/experience/suggest" : "/sign-in?next=%2Fexperience%2Fsuggest";
  const viewParam = view === "table" ? "table" : undefined;
  const withView = (q: string) => experienceHref(q, viewParam);
  const here = withView(filtersToQuery(f));
  const chips = chipsFor(f, areas, viewParam);

  const saveFor = (l: ListingSummary): ListingSaveState => saveStateFor(l, !!user, saved, here);

  // Every filter except the keywords, carried by the band search.
  const carried: Record<string, string | undefined> = Object.fromEntries(
    new URLSearchParams(filtersToQuery({ ...f, q: null, page: 1 })),
  );
  const query = filtersToQuery(f);
  const suggestLabel = user ? "Suggest an opportunity" : "Sign in to suggest an opportunity";

  return (
    <div className="pb-24">
      <PageMasthead
        tone="sand"
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Experience Finder" }]}
        eyebrow="Prepare"
        title="Experience Finder"
        lead="Internships, court and government programs, and other legal experiences open to undergraduates. A listing appears here only after a person has read the organization's own application page and checked the details."
        actions={
          <ButtonLink href={suggestHref} variant="secondary">
            {suggestLabel}
          </ButtonLink>
        }
        aside={
          <MastheadSearch
            action="/experience"
            id="q"
            label="Search listings by keyword"
            defaultValue={f.q ?? ""}
            maxLength={100}
            placeholder="court, policy, defender…"
            hidden={{ ...carried, view: viewParam }}
          />
        }
      />

      <ExploreLayout
        sticky={false}
        filters={
          <ExperienceFilters f={f} areas={areas} viewParam={viewParam} filtered={filtered} />
        }
      >
        <section aria-labelledby="results-h" className="min-w-0">
          <FlashMessage sp={sp} />
          <ResultsHeader
            title={resultsTitle(facets.total, result.total, filtered)}
            meta={resultsMeta(result.total, f.page, result.pageSize)}
            controls={
              result.rows.length ? (
                <>
                  <SortControl
                    action="/experience"
                    value={f.sort ?? "deadline"}
                    options={OPPORTUNITY_SORTS.map((s) => ({
                      value: s,
                      label: OPPORTUNITY_SORT_LABELS[s],
                    }))}
                    hidden={{
                      ...Object.fromEntries(
                        new URLSearchParams(filtersToQuery({ ...f, sort: "deadline", page: 1 })),
                      ),
                      view: viewParam,
                    }}
                  />
                  <ViewToggle
                    current={view}
                    listHref={query ? `/experience?${query}` : "/experience"}
                    tableHref={`/experience?${query}${query ? "&" : ""}view=table`}
                  />
                </>
              ) : null
            }
          />
          <AppliedFilters chips={chips} clearHref="/experience" />
          {facets.total > 0 ? (
            <StatusSummary
              counts={facets.byStatus}
              current={f.status}
              href={(status) =>
                withView(
                  filtersToQuery({ ...f, status, includeClosed: status === "closed", page: 1 }),
                )
              }
            />
          ) : null}
          {hiddenClosed > 0 && result.rows.length > 0 ? (
            <HiddenClosedLine hiddenClosed={hiddenClosed} withClosedHref={withClosedHref} />
          ) : null}

          <ExperienceResults
            facetsTotal={facets.total}
            openTotal={facets.openTotal}
            rows={result.rows}
            filtered={filtered}
            hiddenClosed={hiddenClosed}
            withClosedHref={withClosedHref}
            suggestHref={suggestHref}
            suggestLabel={suggestLabel}
            view={view}
            today={today}
            saveFor={saveFor}
          />
          <Pager
            page={f.page}
            pages={pages}
            href={(p) => withView(filtersToQuery(f, { page: p }))}
          />
          <p className="t-meta border-border-strong mt-8 max-w-2xl border-l-2 pl-3">
            Availability changes often. &ldquo;Accepting applications&rdquo; is shown only when a
            reviewer confirmed an open application period on the official page within that
            source&rsquo;s check window; otherwise you will see the date it was last verified.
            Recurring programs between cycles are shown as upcoming or recurring, never as
            accepting. One-time listings that are closed or past their deadline are hidden unless
            you include them. Always confirm on the organization&rsquo;s own page before applying.
          </p>
        </section>
      </ExploreLayout>

      <Band tone="fog" labelledBy="browse-h" className="mt-16">
        <h2 id="browse-h" className="t-h2">
          Browse by kind of experience
        </h2>
        <p className="text-fg-muted mt-2 max-w-3xl">
          What each category means on this site. Counts are verified, published listings that are
          still open (not closed and not past their deadline).
        </p>
        <div className="border-border bg-surface mt-6 overflow-hidden rounded-lg border">
          <dl className="divide-border grid divide-y sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
            {OPPORTUNITY_CATEGORIES.filter((c) => c !== "other").map((c) => (
              <CategoryEntry key={c} c={c} n={facets.byCategory[c] ?? 0} />
            ))}
          </dl>
        </div>
      </Band>
    </div>
  );
}

type CategoryKey = (typeof OPPORTUNITY_CATEGORIES)[number];

function CategoryEntry({ c, n }: Readonly<{ c: CategoryKey; n: number }>) {
  return (
    <div className="border-border px-5 py-4 sm:border-b">
      <dt className="font-bold">
        {n > 0 ? (
          <Link className="link" href={`/experience?category=${c}`}>
            {CATEGORY_LABELS[c]}
          </Link>
        ) : (
          CATEGORY_LABELS[c]
        )}{" "}
        <span className="t-meta font-normal">{openCountLabel(n)}</span>
      </dt>
      <dd className="text-fg-muted mt-0.5 text-sm">{CATEGORY_DESCRIPTIONS[c]}</dd>
    </div>
  );
}

/**
 * How many published listings have each status, as links that filter to it. The counts cover
 * every published listing (not the current filters) so the honest picture is always visible.
 */
function StatusSummary({
  counts,
  current,
  href,
}: Readonly<{
  counts: Record<ListingStatus, number>;
  current: ListingStatus | null;
  href: (s: ListingStatus) => string;
}>) {
  return (
    <nav aria-label="Listings by status" className="mt-3">
      <ul className="t-meta flex flex-wrap gap-x-4 gap-y-1">
        {LISTING_STATUSES.map((st) => (
          <li key={st}>
            {current === st ? (
              <span aria-current="true" className="text-fg font-semibold">
                {LISTING_STATUS_LABELS[st]}: {counts[st].toLocaleString("en-US")}
              </span>
            ) : (
              <Link className="link inline-flex min-h-6 items-center" href={href(st)}>
                {LISTING_STATUS_LABELS[st]}: {counts[st].toLocaleString("en-US")}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

function HiddenClosedLine({
  hiddenClosed,
  withClosedHref,
}: Readonly<{ hiddenClosed: number; withClosedHref: string }>) {
  return (
    <p className="t-meta mt-3">
      {hiddenClosed.toLocaleString("en-US")} closed or expired listing
      {hiddenClosed === 1 ? " is" : "s are"} hidden.{" "}
      <Link className="link" href={withClosedHref}>
        Include closed listings
      </Link>
    </p>
  );
}

function ClosedHiddenNote({ withClosedHref }: Readonly<{ withClosedHref: string }>) {
  return (
    <>
      {" "}
      Closed and expired listings are hidden;{" "}
      <Link className="link" href={withClosedHref}>
        include closed listings
      </Link>{" "}
      to search them too.
    </>
  );
}

function ExperienceResults({
  facetsTotal,
  openTotal,
  rows,
  filtered,
  hiddenClosed,
  withClosedHref,
  suggestHref,
  suggestLabel,
  view,
  today,
  saveFor,
}: Readonly<{
  facetsTotal: number;
  openTotal: number;
  rows: ListingSummary[];
  filtered: boolean;
  hiddenClosed: number;
  withClosedHref: string;
  suggestHref: string;
  suggestLabel: string;
  view: "table" | "list";
  today: string;
  saveFor: (l: ListingSummary) => ListingSaveState;
}>) {
  if (facetsTotal === 0)
    return (
      <EmptyState
        className="mt-6"
        title="No verified listings yet"
        action={
          <ButtonLink href={suggestHref} variant="secondary" size="sm">
            {suggestLabel}
          </ButtonLink>
        }
      >
        <p>
          Listings appear here only after a person has read the organization&rsquo;s official
          application page and verified the details: eligibility, deadline and where to apply.
          Nothing is copied in automatically.
        </p>
        <p className="mt-2">
          Know of a program for undergraduates? Signed-in students can send us the official link,
          and a reviewer will check it.
        </p>
      </EmptyState>
    );
  if (rows.length === 0 && !filtered && openTotal === 0)
    return (
      <EmptyState
        className="mt-6"
        title="No open listings right now"
        action={
          <Link className="link text-sm" href={withClosedHref}>
            Include closed listings
          </Link>
        }
      >
        Every published listing is closed or past its application deadline. Closed listings are
        hidden by default; you can still view them, and the organization&rsquo;s own page may
        announce a future cycle.
      </EmptyState>
    );
  if (rows.length === 0)
    return (
      <EmptyState
        className="mt-6"
        title="No listings match these filters"
        action={
          <Link className="link text-sm" href="/experience">
            Clear all filters
          </Link>
        }
      >
        Try removing a filter. The &ldquo;Accepting applications&rdquo; status shows only listings a
        reviewer confirmed open recently, so it is often the narrowest filter.
        {hiddenClosed > 0 ? <ClosedHiddenNote withClosedHref={withClosedHref} /> : null}
      </EmptyState>
    );
  if (view === "table") return <ListingTable rows={rows} today={today} saves={saveFor} />;
  return (
    <ul className="divide-border divide-y">
      {rows.map((l) => (
        <ListingRow key={l.id} l={l} today={today} save={saveFor(l)} />
      ))}
    </ul>
  );
}

function ExperienceFilters({
  f,
  areas,
  viewParam,
  filtered,
}: Readonly<{
  f: OpportunityFilters;
  areas: { id: string; slug: string; name: string }[];
  viewParam: string | undefined;
  filtered: boolean;
}>) {
  return (
    <FilterShell
      defaultOpenNarrow={filtered && !f.q}
      summary={
        <span className="flex items-baseline gap-3">
          <span className="t-h3">Filters</span>
          <span className="text-fg-muted text-[0.8125rem]">
            {filtered ? `${activeFilterCount(f)} applied` : "Narrow the list"}
          </span>
        </span>
      }
    >
      <LiveForm
        method="get"
        action="/experience"
        aria-label="Filter listings"
        className="px-4 pb-4 text-sm lg:px-0"
      >
        {f.q ? <input type="hidden" name="q" value={f.q} /> : null}
        {f.sort && f.sort !== "deadline" ? (
          <input type="hidden" name="sort" value={f.sort} />
        ) : null}
        {viewParam ? <input type="hidden" name="view" value={viewParam} /> : null}
        <div className="grid gap-y-7">
          <FilterGroup legend="Status">
            <SmallField label="Application status" htmlFor="status">
              <Select id="status" name="status" defaultValue={f.status ?? ""}>
                <option value="">Any status except closed</option>
                {LISTING_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {LISTING_STATUS_LABELS[st]}
                  </option>
                ))}
              </Select>
            </SmallField>
            <Checkbox
              name="closed"
              value="1"
              defaultChecked={f.includeClosed}
              label="Include closed listings (closed or deadline passed)"
            />
            <p className="text-fg-muted text-xs">
              &ldquo;Accepting&rdquo; means a reviewer confirmed an open application period on the
              official page recently. Recurring programs between cycles are listed as upcoming or
              recurring.
            </p>
          </FilterGroup>

          <FilterGroup legend="Kind of experience">
            <SmallField label="Experience type" htmlFor="type">
              <Select id="type" name="type" defaultValue={f.type ?? ""}>
                <option value="">Any type</option>
                {EXPERIENCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {EXPERIENCE_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </SmallField>
            <SmallField label="Category" htmlFor="category">
              <Select id="category" name="category" defaultValue={f.category ?? ""}>
                <option value="">Any category</option>
                {OPPORTUNITY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </SmallField>
            <SmallField label="Area of law" htmlFor="area">
              <Select id="area" name="area" defaultValue={f.area ?? ""}>
                <option value="">Any area</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.slug}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </SmallField>
            <SmallField label="Employer type" htmlFor="employer">
              <Select id="employer" name="employer" defaultValue={f.employer ?? ""}>
                <option value="">Any employer</option>
                {EMPLOYER_TYPES.map((e) => (
                  <option key={e} value={e}>
                    {EMPLOYER_TYPE_LABELS[e]}
                  </option>
                ))}
              </Select>
            </SmallField>
          </FilterGroup>

          <FilterGroup legend="Location and format">
            <SmallField label="State" htmlFor="state">
              <Select id="state" name="state" defaultValue={f.state ?? ""}>
                <option value="">Any state</option>
                {Object.entries(STATES).map(([code, s]) => (
                  <option key={code} value={code}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </SmallField>
            <Checkbox
              name="remote"
              value="1"
              defaultChecked={f.remote}
              label="With a state: also show remote listings"
            />
            <SmallField label="City" htmlFor="city">
              <Input
                id="city"
                name="city"
                maxLength={80}
                defaultValue={f.city ?? ""}
                className="h-10"
              />
            </SmallField>
            <SmallField label="Format" htmlFor="mode">
              <Select id="mode" name="mode" defaultValue={f.mode ?? ""}>
                <option value="">Any format</option>
                <option value="in_person">In person</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
              </Select>
            </SmallField>
          </FilterGroup>

          <FilterGroup legend="Timing">
            <SmallField label="Deadline window" htmlFor="due">
              <Select id="due" name="due" defaultValue={f.due ?? ""}>
                <option value="">Any deadline</option>
                {DUE_WINDOWS.map((d) => (
                  <option key={d} value={d}>
                    {DUE_WINDOW_LABELS[d]}
                  </option>
                ))}
              </Select>
            </SmallField>
            <SmallField label="Deadline on or before" htmlFor="before">
              <Input
                id="before"
                name="before"
                type="date"
                defaultValue={f.before ?? ""}
                className="h-10"
              />
            </SmallField>
            <SmallField label="Term" htmlFor="term">
              <Select id="term" name="term" defaultValue={f.term ?? ""}>
                <option value="">Any term</option>
                {TERMS.map((t) => (
                  <option key={t} value={t}>
                    {TERM_LABELS[t]}
                  </option>
                ))}
              </Select>
            </SmallField>
            <SmallField label="Hours" htmlFor="commitment">
              <Select id="commitment" name="commitment" defaultValue={f.commitment ?? ""}>
                <option value="">Any hours</option>
                <option value="full_time">Full time</option>
                <option value="part_time">Part time</option>
              </Select>
            </SmallField>
          </FilterGroup>

          <FilterGroup legend="Pay">
            <div className="grid gap-2">
              {PAY_FILTERS.map((p) => (
                <Checkbox
                  key={p}
                  name="pay"
                  value={p}
                  defaultChecked={f.pay.includes(p)}
                  label={PAY_FILTER_LABELS[p]}
                />
              ))}
            </div>
            <p className="text-fg-muted text-xs">
              &ldquo;Pay not stated&rdquo; means the official page does not say. It is not the same
              as unpaid.
            </p>
          </FilterGroup>

          <FilterGroup legend="Eligibility">
            <SmallField label="Class year" htmlFor="year">
              <Select id="year" name="year" defaultValue={f.year ?? ""}>
                <option value="">Any year</option>
                {CLASS_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {CLASS_YEAR_LABELS[y]}
                  </option>
                ))}
              </Select>
            </SmallField>
            <Checkbox
              name="undergrad"
              value="1"
              defaultChecked={f.undergrad}
              label="Open to enrolled undergraduates"
            />
            <SmallField label="Major requirement" htmlFor="majorReq">
              <Select id="majorReq" name="majorReq" defaultValue={f.majorReq ?? ""}>
                <option value="">Either</option>
                <option value="none">None listed</option>
                <option value="has">Has one</option>
              </Select>
            </SmallField>
            <SmallField label="Experience required" htmlFor="expReq">
              <Select id="expReq" name="expReq" defaultValue={f.expReq ?? ""}>
                <option value="">Either</option>
                <option value="none">None listed</option>
                <option value="has">Has one</option>
              </Select>
            </SmallField>
          </FilterGroup>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="submit" className={buttonClass("primary", "sm", "h-9")}>
            Apply filters
          </button>
          {filtered ? (
            <Link href="/experience" className="link text-sm font-semibold">
              Clear filters
            </Link>
          ) : null}
        </div>
      </LiveForm>
    </FilterShell>
  );
}

function SmallField({
  label,
  htmlFor,
  children,
}: Readonly<{
  label: string;
  htmlFor: string;
  children: ReactNode;
}>) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-fg-muted mb-1 block text-xs">
        {label}
      </label>
      {children}
    </div>
  );
}
