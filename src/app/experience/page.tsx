import type { Metadata } from "next";
import Link from "next/link";
import { STATES } from "@/lib/geo";
import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import { getSessionUser } from "@/lib/session";
import {
  activeFilterCount,
  filtersToQuery,
  parseOpportunityFilters,
} from "@/lib/opportunities/filters";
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
import {
  listActivePracticeAreas,
  listPublishedOpportunities,
  publishedFacets,
} from "@/server/opportunities";
import { Band, PageMasthead } from "@/components/editorial/layout";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ListingRow } from "@/components/opportunities/listing-row";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Experience Finder",
  description:
    "Legal internships, court and government programs, and other prelaw experiences for undergraduates. Every listing is checked by a person against the organization's official page.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ExperiencePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f = parseOpportunityFilters(sp);
  const today = todayIn(DEFAULT_TIME_ZONE);
  const [result, facets, areas, user] = await Promise.all([
    listPublishedOpportunities(f, today),
    publishedFacets(today),
    listActivePracticeAreas(),
    getSessionUser(),
  ]);
  const filtered = activeFilterCount(f) > 0;
  // Listings matching the other filters that are hidden because they are closed or expired.
  const hiddenClosed = result.hiddenClosed;
  const withClosedHref = `/experience?${filtersToQuery({ ...f, includeClosed: true, page: 1 })}`;
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const suggestHref = user ? "/experience/suggest" : "/sign-in?next=%2Fexperience%2Fsuggest";

  return (
    <div className="pb-24">
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Experience Finder" }]}
        eyebrow="Prepare"
        title="Experience Finder"
        lead="Internships, court and government programs, and other legal experiences open to undergraduates. A listing appears here only after a person has read the organization's own application page and checked the details."
      />

      <div className="page-x grid gap-10 pt-10 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside aria-labelledby="filters-h">
          <h2 id="filters-h" className="t-h3">
            Search and filter
          </h2>
          <form method="get" action="/experience" role="search" className="mt-4 space-y-4">
            <Field label="Keywords" htmlFor="q">
              <Input
                id="q"
                name="q"
                maxLength={100}
                defaultValue={f.q ?? ""}
                placeholder="court, policy, defender…"
              />
            </Field>
            <Field label="Category" htmlFor="category">
              <Select id="category" name="category" defaultValue={f.category ?? ""}>
                <option value="">Any category</option>
                {OPPORTUNITY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Area of law" htmlFor="area">
              <Select id="area" name="area" defaultValue={f.area ?? ""}>
                <option value="">Any area</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.slug}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Employer type" htmlFor="employer">
              <Select id="employer" name="employer" defaultValue={f.employer ?? ""}>
                <option value="">Any employer</option>
                {EMPLOYER_TYPES.map((e) => (
                  <option key={e} value={e}>
                    {EMPLOYER_TYPE_LABELS[e]}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="State" htmlFor="state">
                <Select id="state" name="state" defaultValue={f.state ?? ""}>
                  <option value="">Any</option>
                  {Object.entries(STATES).map(([code, s]) => (
                    <option key={code} value={code}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="City" htmlFor="city">
                <Input id="city" name="city" maxLength={80} defaultValue={f.city ?? ""} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Format" htmlFor="mode">
                <Select id="mode" name="mode" defaultValue={f.mode ?? ""}>
                  <option value="">Any</option>
                  <option value="in_person">In person</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                </Select>
              </Field>
              <Field label="Pay" htmlFor="pay">
                <Select id="pay" name="pay" defaultValue={f.pay ?? ""}>
                  <option value="">Any</option>
                  <option value="paid">Paid or stipend</option>
                  <option value="unpaid">Unpaid or credit only</option>
                </Select>
              </Field>
              <Field label="Term" htmlFor="term">
                <Select id="term" name="term" defaultValue={f.term ?? ""}>
                  <option value="">Any</option>
                  {TERMS.map((t) => (
                    <option key={t} value={t}>
                      {TERM_LABELS[t]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Hours" htmlFor="commitment">
                <Select id="commitment" name="commitment" defaultValue={f.commitment ?? ""}>
                  <option value="">Any</option>
                  <option value="full_time">Full time</option>
                  <option value="part_time">Part time</option>
                </Select>
              </Field>
            </div>
            <Field label="Class year" htmlFor="year">
              <Select id="year" name="year" defaultValue={f.year ?? ""}>
                <option value="">Any year</option>
                {CLASS_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {CLASS_YEAR_LABELS[y]}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Major requirement" htmlFor="majorReq">
                <Select id="majorReq" name="majorReq" defaultValue={f.majorReq ?? ""}>
                  <option value="">Either</option>
                  <option value="none">None listed</option>
                  <option value="has">Has one</option>
                </Select>
              </Field>
              <Field label="Experience required" htmlFor="expReq">
                <Select id="expReq" name="expReq" defaultValue={f.expReq ?? ""}>
                  <option value="">Either</option>
                  <option value="none">None listed</option>
                  <option value="has">Has one</option>
                </Select>
              </Field>
            </div>
            <Field label="Deadline on or before" htmlFor="before">
              <Input id="before" name="before" type="date" defaultValue={f.before ?? ""} />
            </Field>
            <div className="space-y-2">
              <Checkbox
                name="undergrad"
                value="1"
                defaultChecked={f.undergrad}
                label="Open to undergraduates"
              />
              <Checkbox
                name="accepting"
                value="1"
                defaultChecked={f.accepting}
                label="Accepting applications (recently verified)"
              />
              <Checkbox
                name="closed"
                value="1"
                defaultChecked={f.includeClosed}
                label="Include closed listings (closed or deadline passed)"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="pill-dark h-10 rounded-md px-5 text-sm font-bold">
                Apply filters
              </button>
              {filtered ? (
                <Link href="/experience" className="link self-center text-sm">
                  Clear filters
                </Link>
              ) : null}
            </div>
          </form>
        </aside>

        <section aria-labelledby="results-h" className="min-w-0">
          <div className="border-rule flex flex-wrap items-end justify-between gap-3 border-b pb-2.5">
            <h2 id="results-h" className="t-h3">
              {facets.total === 0
                ? "Listings"
                : `${result.total.toLocaleString("en-US")} listing${result.total === 1 ? "" : "s"}${filtered ? " match" : ""}`}
            </h2>
            <Link href={suggestHref} className="link text-sm">
              Suggest an opportunity
            </Link>
          </div>
          {hiddenClosed > 0 && result.rows.length > 0 ? (
            <p className="t-meta mt-3">
              {hiddenClosed.toLocaleString("en-US")} closed or expired listing
              {hiddenClosed === 1 ? " is" : "s are"} hidden.{" "}
              <Link className="link" href={withClosedHref}>
                Include closed listings
              </Link>
            </p>
          ) : null}

          {facets.total === 0 ? (
            <EmptyState
              className="mt-6"
              title="No verified listings yet"
              action={
                <ButtonLink href={suggestHref} variant="secondary" size="sm">
                  {user ? "Suggest an opportunity" : "Sign in to suggest an opportunity"}
                </ButtonLink>
              }
            >
              <p>
                Listings appear here only after a person has read the organization&rsquo;s official
                application page and verified the details: eligibility, deadline and where to apply.
                Nothing is copied in automatically.
              </p>
              <p className="mt-2">
                Know of a program for undergraduates? Signed-in students can send us the official
                link, and a reviewer will check it.
              </p>
            </EmptyState>
          ) : result.rows.length === 0 && !filtered && facets.openTotal === 0 ? (
            <EmptyState
              className="mt-6"
              title="No open listings right now"
              action={
                <Link className="link text-sm" href={withClosedHref}>
                  Include closed listings
                </Link>
              }
            >
              Every published listing is closed or past its application deadline. Closed listings
              are hidden by default; you can still view them, and the organization&rsquo;s own page
              may announce a future cycle.
            </EmptyState>
          ) : result.rows.length === 0 ? (
            <EmptyState
              className="mt-6"
              title="No listings match these filters"
              action={
                <Link className="link text-sm" href="/experience">
                  Clear all filters
                </Link>
              }
            >
              Try removing a filter. &ldquo;Accepting applications&rdquo; shows only listings a
              reviewer confirmed recently, so it is often the narrowest filter.
              {hiddenClosed > 0 ? (
                <>
                  {" "}
                  Closed and expired listings are hidden;{" "}
                  <Link className="link" href={withClosedHref}>
                    include closed listings
                  </Link>{" "}
                  to search them too.
                </>
              ) : null}
            </EmptyState>
          ) : (
            <>
              <ul className="divide-border divide-y">
                {result.rows.map((l) => (
                  <ListingRow key={l.id} l={l} today={today} />
                ))}
              </ul>
              {pages > 1 ? (
                <nav aria-label="Pages" className="mt-6 flex flex-wrap items-center gap-4 text-sm">
                  {f.page > 1 ? (
                    <Link
                      className="link"
                      href={`/experience?${filtersToQuery(f, { page: f.page - 1 })}`}
                    >
                      ← Previous
                    </Link>
                  ) : null}
                  <span className="t-meta">
                    Page {f.page} of {pages}
                  </span>
                  {f.page < pages ? (
                    <Link
                      className="link"
                      href={`/experience?${filtersToQuery(f, { page: f.page + 1 })}`}
                    >
                      Next →
                    </Link>
                  ) : null}
                </nav>
              ) : null}
            </>
          )}
          <p className="t-meta mt-6 max-w-2xl">
            Availability changes often. &ldquo;Accepting applications&rdquo; is shown only when a
            reviewer confirmed it on the official page within that source&rsquo;s check window;
            otherwise you will see the date it was last verified. Listings that are closed or whose
            application deadline has passed are hidden unless you include them. Always confirm on
            the organization&rsquo;s own page before applying.
          </p>
        </section>
      </div>

      <Band tone="warm" labelledBy="browse-h" className="mt-16">
        <h2 id="browse-h" className="t-h2">
          Browse by kind of experience
        </h2>
        <p className="text-fg-muted mt-2 max-w-3xl">
          What each category means on this site. Counts are verified, published listings that are
          still open (not closed and not past their deadline).
        </p>
        <dl className="mt-6 grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {OPPORTUNITY_CATEGORIES.filter((c) => c !== "other").map((c) => {
            const n = facets.byCategory[c] ?? 0;
            return (
              <div key={c}>
                <dt className="font-bold">
                  {n > 0 ? (
                    <Link className="link" href={`/experience?category=${c}`}>
                      {CATEGORY_LABELS[c]}
                    </Link>
                  ) : (
                    CATEGORY_LABELS[c]
                  )}{" "}
                  <span className="t-meta font-normal">
                    {n > 0 ? `${n} open listing${n === 1 ? "" : "s"}` : "No open listings"}
                  </span>
                </dt>
                <dd className="text-fg-muted mt-0.5 text-sm">{CATEGORY_DESCRIPTIONS[c]}</dd>
              </div>
            );
          })}
        </dl>
      </Band>
    </div>
  );
}
