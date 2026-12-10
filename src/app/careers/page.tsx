import type { Metadata } from "next";
import Link from "next/link";
import { careerAreaOptions, careerCounts, listCareers } from "@/server/careers";
import {
  filtersToQuery,
  groupByFamily,
  hasActiveFilters,
  MAX_COMPARE,
  parseCareerFilters,
  searchCareers,
  type CareerGroup,
  type CareerListItem,
} from "@/lib/careers/search";
import {
  EDUCATION_LABELS,
  familyLabel,
  PATHWAY_LABELS,
  REQUIRES_JD_LABELS,
  REQUIRES_LICENSE_LABELS,
} from "@/lib/careers/labels";
import { PageMasthead } from "@/components/editorial/layout";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, Th } from "@/components/ui/table";
import { ConceptExplainer } from "@/components/careers/explainer";
import { CareerFilterForm, careerFilterChips } from "@/components/careers/filters";
import { RequirementBadges } from "@/components/careers/requirements";
import {
  AppliedFilters,
  ExploreLayout,
  MastheadSearch,
  ResultsHeader,
  SortControl,
  ViewToggle,
} from "@/components/explore/explore";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Legal careers",
  description:
    "Roles in and around the law, with and without a J.D.: what each job involves, the education and licensing it needs, and verified official pay and outlook figures.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;
type Sort = "family" | "title" | "relevance";
type View = "list" | "table";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Closest wording first by default with a query; otherwise grouped by family. */
function pickSort(rawSort: string, hasQuery: boolean): Sort {
  if (rawSort === "title") return "title";
  return hasQuery && rawSort !== "family" ? "relevance" : "family";
}

function orderResults(matched: CareerListItem[], sort: Sort, hasQuery: boolean) {
  if (sort === "title") return [...matched].sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "family" && hasQuery) return groupByFamily(matched).flatMap((g) => g.items);
  return matched;
}

function resultsTitle(total: number, filtered: boolean, n: number): string {
  if (!total) return "Careers";
  if (filtered) return `${n} ${n === 1 ? "career matches" : "careers match"}`;
  return `All ${n} careers`;
}

function resultsMeta(n: number, sort: Sort): string | undefined {
  if (!n) return undefined;
  if (sort === "relevance")
    return "Ordered by how closely the title and description match your words.";
  if (sort === "title") return "Alphabetical by title. The order is not a ranking.";
  return "Grouped by career family. Order within a family is not a ranking.";
}

export default async function CareersPage({ searchParams }: Readonly<{ searchParams: SP }>) {
  const sp = await searchParams;
  const filters = parseCareerFilters(sp);
  const [all, areas, counts] = await Promise.all([
    listCareers(),
    careerAreaOptions(),
    careerCounts(),
  ]);
  const hasQuery = !!filters.q;
  // Order: with a query, closest wording first by default; otherwise grouped by family.
  const rawSort = one(sp.sort);
  const sort = pickSort(rawSort, hasQuery);
  const view: View = one(sp.view) === "table" ? "table" : "list";
  const defaultSort: Sort = hasQuery ? "relevance" : "family";
  const keep = {
    sort: sort === defaultSort ? undefined : sort,
    view: view === "list" ? undefined : view,
  };

  const matched = searchCareers(all, filters);
  const results = orderResults(matched, sort, hasQuery);
  const groups = sort === "family" ? groupByFamily(results) : null;
  const filtered = hasQuery || hasActiveFilters(filters);
  const chips = careerFilterChips(filters, areas, keep);
  const viewHref = (v: View) =>
    `/careers${filtersToQuery({ ...filters, ...keep, view: v === "list" ? undefined : v } as never)}`;

  const sortOptions = [
    ...(hasQuery ? [{ value: "relevance", label: "Closest match" }] : []),
    { value: "family", label: "Career family" },
    { value: "title", label: "Title (A–Z)" },
  ];

  return (
    <div className="pb-20">
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Legal careers" }]}
        eyebrow="Explore"
        title="Legal careers"
        lead={
          counts.total
            ? `${counts.total} roles in and around the law. ${counts.non_jd} of them do not require a J.D., and ${counts.no_license} do not require a law license. Each profile explains the work, the education and licensing it needs, and official pay and outlook figures where they exist.`
            : "Roles in and around the law, with and without a J.D."
        }
        actions={
          <>
            <ButtonLink href="/careers/pathways">J.D. and non-J.D. pathways</ButtonLink>
            <ButtonLink href="/careers/compare" variant="secondary">
              Compare careers
            </ButtonLink>
          </>
        }
        aside={
          <MastheadSearch
            action="/careers"
            id="career-q"
            label="Search titles and descriptions"
            defaultValue={filters.q}
            placeholder="patent, compliance, defender…"
            hidden={{
              family: filters.family,
              pathway: filters.pathway,
              jd: filters.jd,
              license: filters.license,
              education: filters.education,
              setting: filters.setting,
              area: filters.area,
              view: keep.view,
            }}
          />
        }
      />

      <ExploreLayout filters={<CareerFilterForm filters={filters} areas={areas} keep={keep} />}>
        <section aria-labelledby="results-h" className="min-w-0">
          <ResultsHeader
            title={resultsTitle(all.length, filtered, results.length)}
            meta={resultsMeta(results.length, sort)}
            controls={
              results.length ? (
                <>
                  <SortControl
                    action="/careers"
                    value={sort}
                    options={sortOptions}
                    hidden={{
                      q: filters.q,
                      family: filters.family,
                      pathway: filters.pathway,
                      jd: filters.jd,
                      license: filters.license,
                      education: filters.education,
                      setting: filters.setting,
                      area: filters.area,
                      view: keep.view,
                    }}
                  />
                  <ViewToggle
                    current={view}
                    listHref={viewHref("list")}
                    tableHref={viewHref("table")}
                  />
                  <span className="hidden sm:block">
                    <button
                      type="submit"
                      form="compare-form"
                      className={buttonClass("secondary", "sm", "h-9")}
                    >
                      Compare selected
                    </button>
                  </span>
                </>
              ) : null
            }
          />
          <AppliedFilters chips={chips} clearHref="/careers" />

          <CareerResults catalogSize={all.length} results={results} view={view} groups={groups} />

          <ConceptExplainer className="mt-12" />
        </section>
      </ExploreLayout>
    </div>
  );
}

type ResultsProps = { results: CareerListItem[]; view: View; groups: CareerGroup[] | null };

function CareerResults({
  catalogSize,
  results,
  view,
  groups,
}: Readonly<ResultsProps & { catalogSize: number }>) {
  if (!catalogSize)
    return (
      <EmptyState className="mt-6" title="The career catalog has not been published yet">
        An administrator needs to run <code>npm run data:careers</code> to load it.
      </EmptyState>
    );
  if (!results.length)
    return (
      <EmptyState
        className="mt-6"
        title="No careers match these filters"
        action={
          <Link href="/careers" className="link text-sm font-semibold">
            Clear all filters
          </Link>
        }
      >
        Try fewer filters or a broader word.
      </EmptyState>
    );
  return (
    <form
      id="compare-form"
      method="get"
      action="/careers/compare"
      aria-label="Choose careers to compare"
    >
      <p className="t-meta mt-3">
        Tick up to {MAX_COMPARE} careers, then choose Compare selected to see them side by side.
      </p>
      <CareerListing results={results} view={view} groups={groups} />
      <div className="border-border mt-6 flex flex-wrap items-center gap-3 border-t pt-5">
        <button type="submit" className={buttonClass("primary")}>
          Compare selected (up to {MAX_COMPARE})
        </button>
        <span className="t-meta">Opens a side-by-side table.</span>
      </div>
    </form>
  );
}

function CareerListing({ results, view, groups }: Readonly<ResultsProps>) {
  if (view === "table") return <CareerTable items={results} />;
  if (groups)
    return (
      <>
        {groups.map((g) => (
          <section key={g.family} aria-labelledby={`fam-${g.family}`} className="mt-8">
            <div className="bg-band rounded-md px-4 py-3">
              <h3 id={`fam-${g.family}`} className="text-[1.0625rem] font-bold">
                {g.label}{" "}
                <span className="text-fg-muted num text-sm font-normal">({g.items.length})</span>
              </h3>
              <p className="text-fg-muted mt-0.5 text-sm">{g.description}</p>
            </div>
            <ul>
              {g.items.map((c) => (
                <CareerRow key={c.slug} c={c} />
              ))}
            </ul>
          </section>
        ))}
      </>
    );
  return (
    <ul className="mt-4">
      {results.map((c) => (
        <CareerRow key={c.slug} c={c} showFamily />
      ))}
    </ul>
  );
}

function CompareBox({ c }: Readonly<{ c: CareerListItem }>) {
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <input type="checkbox" name="c" value={c.slug} className="accent-primary h-4 w-4" />
      {"Compare"}
      <span className="sr-only"> {c.title}</span>
    </label>
  );
}

function CareerRow({
  c,
  showFamily = false,
}: Readonly<{ c: CareerListItem; showFamily?: boolean }>) {
  return (
    <li className="border-border grid gap-x-6 gap-y-2 border-b py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <h4 className="text-[1.0625rem] leading-snug font-bold">
          <Link
            href={`/careers/${c.slug}`}
            className="hover:text-primary underline-offset-4 hover:underline"
          >
            {c.title}
          </Link>
        </h4>
        <p className="text-fg-muted mt-0.5 text-[0.9375rem]">{c.shortDescription}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <RequirementBadges requiresJd={c.requiresJd} requiresLicense={c.requiresLicense} />
          <span className="t-meta">
            {showFamily ? `${familyLabel(c.family)} · ` : ""}
            {PATHWAY_LABELS[c.pathway]} · Typical minimum education:{" "}
            {EDUCATION_LABELS[c.educationMinimum]}
          </span>
        </div>
      </div>
      <div className="sm:pt-1">
        <CompareBox c={c} />
      </div>
    </li>
  );
}

function CareerTable({ items }: Readonly<{ items: CareerListItem[] }>) {
  return (
    <DataTable
      className="mt-4"
      caption="Careers with their requirements. The order is the one you chose, not a ranking."
      captionHidden
    >
      <thead>
        <tr>
          <Th className="w-24">Compare</Th>
          <Th>Career</Th>
          <Th>Family</Th>
          <Th>J.D.</Th>
          <Th>Law license</Th>
          <Th>Typical minimum education</Th>
        </tr>
      </thead>
      <tbody>
        {items.map((c) => (
          <tr key={c.slug} className="hover:bg-surface-muted">
            <Td>
              <label className="inline-flex items-center">
                <input type="checkbox" name="c" value={c.slug} className="accent-primary h-4 w-4" />
                <span className="sr-only">Compare {c.title}</span>
              </label>
            </Td>
            <Td>
              <Link href={`/careers/${c.slug}`} className="link font-semibold">
                {c.title}
              </Link>
            </Td>
            <Td>{familyLabel(c.family)}</Td>
            <Td>{REQUIRES_JD_LABELS[c.requiresJd]}</Td>
            <Td>{REQUIRES_LICENSE_LABELS[c.requiresLicense]}</Td>
            <Td>{EDUCATION_LABELS[c.educationMinimum]}</Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
