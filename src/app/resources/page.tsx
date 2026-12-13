import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getSessionUser } from "@/lib/session";
import {
  activeFilterCount,
  categoryHref,
  filtersToQuery,
  parseResourceFilters,
  resourcesHref,
  type ResourceFilters,
} from "@/lib/resources/filters";
import {
  AUDIENCE_LABELS,
  CATEGORY_DESCRIPTIONS,
  CATEGORY_LABELS,
  ORGANIZATION_TYPES,
  ORGANIZATION_TYPE_LABELS,
  RESOURCE_CATEGORIES,
  RESOURCE_TYPES,
  RESOURCE_TYPE_LABELS,
  type ResourceCategory,
} from "@/lib/resources/labels";
import { saveResource, unsaveResource } from "@/server/actions/resources";
import { backWith } from "@/server/forms";
import {
  activeResourceTotal,
  categoryCounts,
  listResources,
  savedResourceIds,
  type PublicResource,
} from "@/server/resources";
import { Band, PageMasthead } from "@/components/editorial/layout";
import { FilterGroup } from "@/components/editorial/data";
import { Select } from "@/components/ui/form";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { FilterShell, LiveForm } from "@/components/schools/live-form";
import { ResourceRow, type ResourceSaveState } from "@/components/resources/resource-row";
import {
  AppliedFilters,
  ExploreLayout,
  MastheadSearch,
  ResultsHeader,
} from "@/components/explore/explore";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({
  searchParams,
}: Readonly<{ searchParams: SP }>): Promise<Metadata> {
  const f = parseResourceFilters(await searchParams);
  const title = f.category ? `${CATEGORY_LABELS[f.category]} resources` : "Resource Library";
  return {
    title,
    description:
      "Links to official and authoritative pages for prelaw students and advisors: LSAC, the ABA, NCBE, federal student aid and more, each checked and described in plain words.",
  };
}

/** Only addresses on this page are accepted as the place to come back to. */
function safeBack(back: string): string {
  return back.startsWith("/resources") && !back.startsWith("//") ? back : "/resources";
}

async function saveFromLibrary(resourceId: string, back: string) {
  "use server";
  backWith(safeBack(back), await saveResource(resourceId), "Saved to your resources.");
}

async function unsaveFromLibrary(resourceId: string, back: string) {
  "use server";
  backWith(safeBack(back), await unsaveResource(resourceId), "Removed from your saved resources.");
}

function saveStateFor(
  r: PublicResource,
  signedIn: boolean,
  saved: Set<string>,
  here: string,
): ResourceSaveState {
  if (!signedIn)
    return { kind: "anonymous", signInHref: `/sign-in?next=${encodeURIComponent(here)}` };
  if (saved.has(r.id)) return { kind: "saved", remove: unsaveFromLibrary.bind(null, r.id, here) };
  return { kind: "unsaved", save: saveFromLibrary.bind(null, r.id, here) };
}

function chipsFor(f: ResourceFilters) {
  const out: { label: string; href: string }[] = [];
  const add = (cond: unknown, label: string, next: Partial<ResourceFilters>) => {
    if (cond) out.push({ label, href: resourcesHref(f, next) });
  };
  add(f.q, `Keywords: “${f.q}”`, { q: null });
  add(f.category, f.category ? CATEGORY_LABELS[f.category] : "", { category: null });
  add(f.audience, f.audience ? `For ${AUDIENCE_LABELS[f.audience].toLowerCase()}` : "", {
    audience: null,
  });
  add(f.org, f.org ? ORGANIZATION_TYPE_LABELS[f.org] : "", { org: null });
  add(f.type, f.type ? RESOURCE_TYPE_LABELS[f.type] : "", { type: null });
  return out;
}

/** Up to this many resources per category section on the unfiltered page. */
const SECTION_SIZE = 4;

/** Group by primary category (the first one), keeping editorial order inside each group. */
function byPrimaryCategory(rows: PublicResource[]) {
  const groups = new Map<ResourceCategory, PublicResource[]>();
  for (const c of RESOURCE_CATEGORIES) groups.set(c, []);
  for (const r of rows) groups.get(r.categories[0] as ResourceCategory)?.push(r);
  // A category with no primary resources still shows its cross-listed ones.
  for (const c of RESOURCE_CATEGORIES)
    if (!groups.get(c)!.length)
      groups.set(
        c,
        rows.filter((r) => r.categories.includes(c)),
      );
  return groups;
}

export default async function ResourcesPage({ searchParams }: Readonly<{ searchParams: SP }>) {
  const sp = await searchParams;
  const f = parseResourceFilters(sp);
  const filtered = activeFilterCount(f) > 0;
  const [rows, counts, total, user] = await Promise.all([
    listResources(f),
    categoryCounts(),
    activeResourceTotal(),
    getSessionUser(),
  ]);
  const saved =
    user && rows.length
      ? await savedResourceIds(
          user.id,
          rows.map((r) => r.id),
        )
      : new Set<string>();
  const here = resourcesHref(f);
  const saveFor = (r: PublicResource) => saveStateFor(r, !!user, saved, here);
  const carried: Record<string, string | undefined> = Object.fromEntries(
    new URLSearchParams(filtersToQuery({ ...f, q: null })),
  );

  return (
    <div className="pb-24">
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Resource Library" }]}
        eyebrow="Research"
        title="Resource Library"
        lead="Official and authoritative pages for the road to law school, from the LSAT and applications to paying for school and bar admission. Every link goes to the organization's own site, and every description is ours."
        actions={
          user ? (
            <Link href="/saved-resources" className="text-on-field font-semibold underline">
              Your saved resources
            </Link>
          ) : null
        }
        aside={
          <MastheadSearch
            action="/resources"
            id="q"
            label="Search the library"
            defaultValue={f.q ?? ""}
            maxLength={100}
            placeholder="fee waiver, MPRE, résumé…"
            hidden={carried}
          />
        }
      />

      <ExploreLayout sticky={false} filters={<ResourceFiltersPanel f={f} filtered={filtered} />}>
        <section aria-labelledby="results-h" className="min-w-0">
          <FlashMessage sp={sp} />
          {filtered ? (
            <>
              <ResultsHeader
                title={resultsTitle(rows.length, f)}
                meta={
                  rows.length
                    ? "In editorial order. The order is not a ranking of organizations."
                    : undefined
                }
              />
              <AppliedFilters chips={chipsFor(f)} clearHref="/resources" />
              {f.category ? (
                <p className="text-fg-muted mt-4 max-w-3xl">{CATEGORY_DESCRIPTIONS[f.category]}</p>
              ) : null}
              {rows.length ? (
                <ul className="divide-border divide-y">
                  {rows.map((r) => (
                    <ResourceRow key={r.id} r={r} save={saveFor(r)} />
                  ))}
                </ul>
              ) : (
                <NoMatches total={total} f={f} />
              )}
            </>
          ) : (
            <LibraryByCategory rows={rows} counts={counts} total={total} saveFor={saveFor} />
          )}
          <AboutTheLibrary />
        </section>
      </ExploreLayout>

      <Band tone="fog" labelledBy="topics-h" className="mt-16">
        <h2 id="topics-h" className="t-h2">
          Browse by topic
        </h2>
        <p className="text-fg-muted mt-2 max-w-3xl">
          A resource can belong to more than one topic, so the counts add up to more than the number
          of resources.
        </p>
        <div className="border-border bg-surface mt-6 overflow-hidden rounded-lg border">
          <dl className="divide-border grid divide-y sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
            {RESOURCE_CATEGORIES.map((c) => (
              <div key={c} className="border-border px-5 py-4 sm:border-b">
                <dt className="font-bold">
                  {counts[c] > 0 ? (
                    <Link className="link" href={categoryHref(c)}>
                      {CATEGORY_LABELS[c]}
                    </Link>
                  ) : (
                    CATEGORY_LABELS[c]
                  )}{" "}
                  <span className="t-meta font-normal">{countLabel(counts[c])}</span>
                </dt>
                <dd className="text-fg-muted mt-0.5 text-sm">{CATEGORY_DESCRIPTIONS[c]}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Band>
    </div>
  );
}

function countLabel(n: number): string {
  if (n <= 0) return "No resources yet";
  return `${n} resource${n === 1 ? "" : "s"}`;
}

function resultsTitle(n: number, f: ResourceFilters): string {
  const what = f.category ? `${CATEGORY_LABELS[f.category]}: ` : "";
  if (n === 0) return `${what}no matching resources`;
  return `${what}${n} resource${n === 1 ? "" : "s"}${f.q || f.audience || f.org || f.type ? " match" : ""}`;
}

function NoMatches({ total, f }: Readonly<{ total: number; f: ResourceFilters }>) {
  if (total === 0)
    return (
      <EmptyState className="mt-6" title="The library is being prepared">
        No resources have been published yet. Resources appear here after their links have been
        checked.
      </EmptyState>
    );
  const onlyCategory = f.category
    ? resourcesHref({ ...f, q: null, audience: null, org: null, type: null })
    : null;
  return (
    <EmptyState
      className="mt-6"
      title="No resources match"
      action={
        <span className="flex flex-wrap gap-4 text-sm">
          {onlyCategory && onlyCategory !== resourcesHref(f) ? (
            <Link className="link" href={onlyCategory}>
              Show all {CATEGORY_LABELS[f.category!]} resources
            </Link>
          ) : null}
          <Link className="link" href="/resources">
            Clear all filters
          </Link>
        </span>
      }
    >
      Try fewer or shorter keywords, or remove a filter. Every keyword must appear in a
      resource&rsquo;s title, organization or description, or name one of its topics.
    </EmptyState>
  );
}

function LibraryByCategory({
  rows,
  counts,
  total,
  saveFor,
}: Readonly<{
  rows: PublicResource[];
  counts: Record<ResourceCategory, number>;
  total: number;
  saveFor: (r: PublicResource) => ResourceSaveState;
}>) {
  if (total === 0) return <NoMatches total={0} f={parseResourceFilters({})} />;
  const groups = byPrimaryCategory(rows);
  return (
    <>
      <ResultsHeader
        title={`${total} resources in ${RESOURCE_CATEGORIES.length} topics`}
        meta="A few resources from each topic. Open a topic to see all of them."
      />
      <nav aria-label="Topics on this page" className="mt-4">
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
          {RESOURCE_CATEGORIES.map((c) => (
            <li key={c}>
              <a className="link" href={`#topic-${c}`}>
                {CATEGORY_LABELS[c]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {RESOURCE_CATEGORIES.map((c) => {
        const list = groups.get(c)!.slice(0, SECTION_SIZE);
        return (
          <section
            key={c}
            aria-labelledby={`topic-${c}`}
            className="border-rule mt-10 border-t pt-6"
          >
            <h2 id={`topic-${c}`} className="t-h3 scroll-mt-28">
              {CATEGORY_LABELS[c]}
            </h2>
            <p className="text-fg-muted mt-1 max-w-3xl text-[0.9375rem]">
              {CATEGORY_DESCRIPTIONS[c]}
            </p>
            {list.length ? (
              <ul className="divide-border divide-y">
                {list.map((r) => (
                  <ResourceRow key={r.id} r={r} save={saveFor(r)} headingLevel={3} />
                ))}
              </ul>
            ) : (
              <p className="t-meta mt-3">No resources in this topic yet.</p>
            )}
            {counts[c] > list.length ? (
              <p className="mt-1">
                <Link className="link text-sm font-semibold" href={categoryHref(c)}>
                  All {counts[c]} {CATEGORY_LABELS[c]} resources
                </Link>
              </p>
            ) : null}
          </section>
        );
      })}
    </>
  );
}

function AboutTheLibrary() {
  return (
    <div className="t-meta border-border-strong mt-10 max-w-3xl space-y-2 border-l-2 pl-3">
      <p>
        Every resource links to the organization that publishes it: test owners, the ABA Section of
        Legal Education, bar admission authorities, federal agencies, nonprofits, professional
        associations and university pre-law offices. PreLaw Advisor is not affiliated with any of
        them, lists no commercial test-prep companies or rankings, and does not copy their content.
      </p>
      <p>
        Links are checked automatically and flagged for review when a page moves or disappears. Some
        sites, including the American Bar Association and studentaid.gov, do not allow automated
        checks; those resources say they are not machine-verified. Always rely on the
        organization&rsquo;s own page for dates, fees and rules.
      </p>
    </div>
  );
}

function SmallField({
  label,
  htmlFor,
  children,
}: Readonly<{ label: string; htmlFor: string; children: ReactNode }>) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-fg-muted mb-1 block text-xs">
        {label}
      </label>
      {children}
    </div>
  );
}

function ResourceFiltersPanel({
  f,
  filtered,
}: Readonly<{ f: ResourceFilters; filtered: boolean }>) {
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
        action="/resources"
        aria-label="Filter resources"
        className="px-4 pb-4 text-sm lg:px-0"
      >
        {f.q ? <input type="hidden" name="q" value={f.q} /> : null}
        <div className="grid gap-y-7">
          <FilterGroup legend="Topic and reader">
            <SmallField label="Topic" htmlFor="category">
              <Select id="category" name="category" defaultValue={f.category ?? ""}>
                <option value="">Any topic</option>
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </SmallField>
            <SmallField label="Written for" htmlFor="audience">
              <Select id="audience" name="audience" defaultValue={f.audience ?? ""}>
                <option value="">Anyone</option>
                <option value="students">Students</option>
                <option value="advisors">Advisors</option>
              </Select>
            </SmallField>
          </FilterGroup>
          <FilterGroup legend="Source">
            <SmallField label="Organization type" htmlFor="org">
              <Select id="org" name="org" defaultValue={f.org ?? ""}>
                <option value="">Any organization</option>
                {ORGANIZATION_TYPES.map((o) => (
                  <option key={o} value={o}>
                    {ORGANIZATION_TYPE_LABELS[o]}
                  </option>
                ))}
              </Select>
            </SmallField>
            <SmallField label="Kind of resource" htmlFor="type">
              <Select id="type" name="type" defaultValue={f.type ?? ""}>
                <option value="">Any kind</option>
                {RESOURCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {RESOURCE_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </SmallField>
          </FilterGroup>
          <noscript>
            <button type="submit" className="pill-dark h-10 rounded-full px-5 font-bold">
              Apply filters
            </button>
          </noscript>
          {filtered ? (
            <Link href="/resources" className="link text-sm font-semibold">
              Clear all filters
            </Link>
          ) : null}
        </div>
      </LiveForm>
    </FilterShell>
  );
}
