import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { STATES } from "@/lib/geo";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import { getSessionUser } from "@/lib/session";
import { SPONSOR_TYPES } from "@/db/schema/scholarships";
import {
  AMOUNT_STEPS,
  SCHOLARSHIP_SORTS,
  SCHOLARSHIP_SORT_LABELS,
  STATUS_FILTERS,
  STATUS_FILTER_LABELS,
  WITHIN_DAYS,
  activeScholarshipFilterCount,
  parseScholarshipFilters,
  scholarshipFiltersToQuery,
  type ScholarshipFilters,
} from "@/lib/scholarships/filters";
import {
  SPONSOR_TYPE_LABELS,
  STAGE_FILTERS,
  STAGE_FILTER_LABELS,
  formatUsd,
} from "@/lib/scholarships/labels";
import { saveScholarship } from "@/server/actions/scholarships";
import { backWith } from "@/server/forms";
import {
  listPublicScholarships,
  savedScholarshipIds,
  scholarshipAreas,
  scholarshipFacets,
  scholarshipStates,
  type ScholarshipListRow,
} from "@/server/scholarships";
import { AidResourceList } from "@/components/data/scholarship-resources";
import { Band, PageMasthead } from "@/components/editorial/layout";
import { FilterGroup } from "@/components/editorial/data";
import { buttonClass } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { FilterShell, LiveForm } from "@/components/schools/live-form";
import {
  ScholarshipRow,
  ScholarshipTable,
  type ScholarshipSaveState,
} from "@/components/scholarships/scholarship-row";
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
  title: "Scholarship Finder",
  description:
    "Outside scholarships for prelaw and law students from bar associations, foundations and public-interest organizations. Each one is checked on the provider's own page, with the source and verified date.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;
type Area = { id: string; slug: string; name: string };

/** Save from the directory, then come back to the same results with a message. */
async function saveFromList(scholarshipId: string, back: string) {
  "use server";
  const safeBack = back.startsWith("/scholarships") ? back : "/scholarships";
  backWith(safeBack, await saveScholarship(scholarshipId), "Saved to your scholarships.");
}

function directoryHref(q: string, view: "table" | "list"): string {
  let v = "";
  if (view === "table") v = q ? "&view=table" : "view=table";
  return `/scholarships${q || v ? "?" : ""}${q}${v}`;
}

function viewFrom(raw: string | string[] | undefined): "table" | "list" {
  const first = Array.isArray(raw) ? raw[0] : raw;
  return first === "table" ? "table" : "list";
}

/** The place filter's chip label, such as "California only". */
function stateChipLabel(f: ScholarshipFilters): string {
  if (!f.state) return "";
  const name = STATES[f.state]?.name ?? f.state;
  return f.stateOnly ? `${name} only` : name;
}

/** Applied filters as chips; each links to the same results without that filter. */
function chipsFor(f: ScholarshipFilters, areas: Area[], view: "table" | "list") {
  const out: { label: string; href: string }[] = [];
  const href = (next: Partial<ScholarshipFilters>) =>
    directoryHref(scholarshipFiltersToQuery({ ...f, ...next, page: 1 }), view);
  const add = (cond: unknown, label: string, next: Partial<ScholarshipFilters>) => {
    if (cond) out.push({ label, href: href(next) });
  };
  add(f.q, `Keywords: “${f.q}”`, { q: null });
  add(f.stage, f.stage ? STAGE_FILTER_LABELS[f.stage] : "", { stage: null });
  add(f.state, stateChipLabel(f), { state: null, stateOnly: false });
  add(f.scope, f.scope === "national" ? "National only" : "Limited to a place", { scope: null });
  add(f.area, `Area: ${areas.find((a) => a.slug === f.area)?.name ?? f.area}`, { area: null });
  add(f.sponsor, f.sponsor ? SPONSOR_TYPE_LABELS[f.sponsor] : "", { sponsor: null });
  add(f.minAmount !== null, `At least ${formatUsd(f.minAmount ?? 0)}`, { minAmount: null });
  add(f.maxAmount !== null, `At most ${formatUsd(f.maxAmount ?? 0)}`, { maxAmount: null });
  add(f.renewable, f.renewable === "yes" ? "Renewable" : "Not renewable", { renewable: null });
  add(f.status, f.status ? STATUS_FILTER_LABELS[f.status] : "", { status: null });
  add(f.within, `Deadline within ${f.within} days`, { within: null });
  add(f.before, f.before ? `Deadline by ${formatDateOnly(f.before)}` : "", { before: null });
  return out;
}

function resultsTitle(total: number, filtered: boolean): string {
  const plural = total === 1 ? "" : "s";
  return `${total.toLocaleString("en-US")} scholarship${plural}${filtered ? " match" : ""}`;
}

function resultsMeta(total: number, page: number, pageSize: number): string | undefined {
  if (total <= 0) return undefined;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return `Showing ${from}–${to}. The order is the one you chose, never a ranking.`;
}

function saveStateFor(
  s: ScholarshipListRow,
  signedIn: boolean,
  saved: Set<string>,
  here: string,
): ScholarshipSaveState {
  if (!signedIn) {
    const page = `/scholarships/${s.slug}`;
    return { kind: "anonymous", signInHref: `/sign-in?next=${encodeURIComponent(page)}` };
  }
  if (saved.has(s.id)) return { kind: "saved" };
  return { kind: "unsaved", action: saveFromList.bind(null, s.id, here) };
}

export default async function ScholarshipsPage({ searchParams }: Readonly<{ searchParams: SP }>) {
  const sp = await searchParams;
  const f = parseScholarshipFilters(sp);
  const view = viewFrom(sp.view);
  const today = todayIn(DEFAULT_TIME_ZONE);
  const [result, facets, areas, states, user] = await Promise.all([
    listPublicScholarships(f, today),
    scholarshipFacets(today),
    scholarshipAreas(),
    scholarshipStates(),
    getSessionUser(),
  ]);
  const saved =
    user && result.rows.length
      ? await savedScholarshipIds(
          user.id,
          result.rows.map((r) => r.id),
        )
      : new Set<string>();
  const filtered = activeScholarshipFilterCount(f) > 0;
  const query = scholarshipFiltersToQuery(f);
  const here = directoryHref(query, view);
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const carried: Record<string, string | undefined> = Object.fromEntries(
    new URLSearchParams(scholarshipFiltersToQuery({ ...f, q: null, page: 1 })),
  );
  const viewParam = view === "table" ? "table" : undefined;
  const saveFor = (s: ScholarshipListRow) => saveStateFor(s, !!user, saved, here);
  const accepting = facets.byStatus.accepting ?? 0;

  return (
    <div className="pb-24">
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Scholarship Finder" }]}
        eyebrow="Pay for law school"
        title="Scholarship Finder"
        lead="Outside scholarships for prelaw and law students from bar associations, bar foundations, affinity and professional legal organizations, and public-interest groups. Each listing was read on the provider's own page; the source and the date it was verified are on every record."
        aside={
          <MastheadSearch
            action="/scholarships"
            id="q"
            label="Search scholarships by keyword"
            defaultValue={f.q ?? ""}
            maxLength={100}
            placeholder="public interest, Texas, IP…"
            hidden={{ ...carried, view: viewParam }}
          />
        }
      />

      <ExploreLayout
        sticky={false}
        filters={
          <ScholarshipFiltersForm
            f={f}
            areas={areas}
            states={states}
            viewParam={viewParam}
            filtered={filtered}
          />
        }
      >
        <section aria-labelledby="results-h" className="min-w-0">
          <FlashMessage sp={sp} />
          <ResultsHeader
            title={facets.total ? resultsTitle(result.total, filtered) : "Scholarships"}
            meta={resultsMeta(result.total, f.page, result.pageSize)}
            controls={
              result.rows.length ? (
                <>
                  <SortControl
                    action="/scholarships"
                    value={f.sort}
                    options={SCHOLARSHIP_SORTS.map((s) => ({
                      value: s,
                      label: SCHOLARSHIP_SORT_LABELS[s],
                    }))}
                    hidden={{
                      ...Object.fromEntries(
                        new URLSearchParams(
                          scholarshipFiltersToQuery({ ...f, sort: "deadline", page: 1 }),
                        ),
                      ),
                      view: viewParam,
                    }}
                  />
                  <ViewToggle
                    current={view}
                    listHref={directoryHref(query, "list")}
                    tableHref={directoryHref(query, "table")}
                  />
                </>
              ) : null
            }
          />
          <AppliedFilters chips={chipsFor(f, areas, view)} clearHref="/scholarships" />
          {facets.total ? (
            <p className="t-meta mt-3">
              {facets.total.toLocaleString("en-US")} verified scholarships in all;{" "}
              {accepting.toLocaleString("en-US")} accepting applications today. Discontinued
              scholarships are hidden unless you choose that status.
            </p>
          ) : null}

          <Results
            total={facets.total}
            rows={result.rows}
            filtered={filtered}
            view={view}
            saveFor={saveFor}
          />
          <Pager
            page={f.page}
            pages={pages}
            href={(p) => directoryHref(scholarshipFiltersToQuery(f, { page: p }), view)}
          />
          <p className="t-meta border-border-strong mt-8 max-w-2xl border-l-2 pl-3">
            Status is worked out from the provider&rsquo;s published dates each time you load the
            page: a deadline that has passed always shows &ldquo;Closed for this cycle&rdquo;.
            Amounts are shown only as the provider states them, and an amount filter leaves out
            scholarships that do not state one. Always confirm the details on the provider&rsquo;s
            own page before applying.
          </p>
        </section>
      </ExploreLayout>

      <Band tone="fog" labelledBy="aid-h" className="mt-16">
        <h2 id="aid-h" className="t-h2">
          Fee waivers and financial aid guidance
        </h2>
        <p className="text-fg-muted mt-2 mb-6 max-w-3xl">
          Outside scholarships are one part of paying for law school. These official resources cover
          federal aid, school grant disclosures and AccessLex&rsquo;s free guidance. Ask each law
          school about application fee waivers and its own scholarships.
        </p>
        <AidResourceList />
      </Band>
    </div>
  );
}

function Results({
  total,
  rows,
  filtered,
  view,
  saveFor,
}: Readonly<{
  total: number;
  rows: ScholarshipListRow[];
  filtered: boolean;
  view: "table" | "list";
  saveFor: (s: ScholarshipListRow) => ScholarshipSaveState;
}>) {
  if (total === 0)
    return (
      <EmptyState className="mt-6" title="No verified scholarships yet">
        A scholarship is listed only after a person has read the provider&rsquo;s own page and
        recorded the amount, eligibility and deadline with the words that support them. Nothing is
        copied in automatically. Use the resources below in the meantime.
      </EmptyState>
    );
  if (rows.length === 0)
    return (
      <EmptyState
        className="mt-6"
        title={filtered ? "No scholarships match these filters" : "No scholarships on this page"}
        action={
          <Link className="link text-sm" href="/scholarships">
            Clear all filters
          </Link>
        }
      >
        Try removing a filter. Amount filters leave out scholarships whose provider does not state
        an amount, and a deadline window leaves out those without a dated deadline.
      </EmptyState>
    );
  if (view === "table") return <ScholarshipTable rows={rows} saves={saveFor} />;
  return (
    <ul className="divide-border divide-y">
      {rows.map((s) => (
        <ScholarshipRow key={s.id} s={s} save={saveFor(s)} />
      ))}
    </ul>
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

function ScholarshipFiltersForm({
  f,
  areas,
  states,
  viewParam,
  filtered,
}: Readonly<{
  f: ScholarshipFilters;
  areas: Area[];
  states: string[];
  viewParam: string | undefined;
  filtered: boolean;
}>) {
  // Every state is offered (a state filter also shows national scholarships); states with
  // state-limited listings are named first.
  const stateCodes = Object.keys(STATES);
  return (
    <FilterShell
      defaultOpenNarrow={filtered && !f.q}
      summary={
        <span className="flex items-baseline gap-3">
          <span className="t-h3">Filters</span>
          <span className="text-fg-muted text-[0.8125rem]">
            {filtered ? `${activeScholarshipFilterCount(f)} applied` : "Narrow the list"}
          </span>
        </span>
      }
    >
      <LiveForm
        method="get"
        action="/scholarships"
        aria-label="Filter scholarships"
        className="px-4 pb-4 text-sm lg:px-0"
      >
        {f.q ? <input type="hidden" name="q" value={f.q} /> : null}
        {f.sort !== "deadline" ? <input type="hidden" name="sort" value={f.sort} /> : null}
        {viewParam ? <input type="hidden" name="view" value={viewParam} /> : null}
        <div className="grid gap-y-7">
          <FilterGroup legend="Who you are">
            <SmallField label="Stage" htmlFor="stage">
              <Select id="stage" name="stage" defaultValue={f.stage ?? ""}>
                <option value="">Any stage</option>
                {STAGE_FILTERS.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_FILTER_LABELS[s]}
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
          </FilterGroup>

          <FilterGroup legend="Where">
            <SmallField label="State" htmlFor="state">
              <Select id="state" name="state" defaultValue={f.state ?? ""}>
                <option value="">Any state</option>
                {states.length ? (
                  <optgroup label="States with state-limited scholarships">
                    {states.map((c) => (
                      <option key={`s-${c}`} value={c}>
                        {STATES[c]?.name ?? c}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                <optgroup label="All states (national scholarships)">
                  {stateCodes
                    .filter((c) => !states.includes(c))
                    .map((c) => (
                      <option key={c} value={c}>
                        {STATES[c]!.name}
                      </option>
                    ))}
                </optgroup>
              </Select>
            </SmallField>
            <Checkbox
              name="stateOnly"
              value="1"
              defaultChecked={f.stateOnly}
              label="Only scholarships limited to that state"
            />
            <SmallField label="Reach" htmlFor="scope">
              <Select id="scope" name="scope" defaultValue={f.scope ?? ""}>
                <option value="">National and local</option>
                <option value="national">National only</option>
                <option value="restricted">Limited to a state, region or city</option>
              </Select>
            </SmallField>
          </FilterGroup>

          <FilterGroup legend="Award">
            <div className="grid grid-cols-2 gap-3">
              <SmallField label="At least" htmlFor="min">
                <Select id="min" name="min" defaultValue={f.minAmount?.toString() ?? ""}>
                  <option value="">Any</option>
                  {AMOUNT_STEPS.map((a) => (
                    <option key={a} value={a}>
                      {formatUsd(a)}
                    </option>
                  ))}
                </Select>
              </SmallField>
              <SmallField label="At most" htmlFor="max">
                <Select id="max" name="max" defaultValue={f.maxAmount?.toString() ?? ""}>
                  <option value="">Any</option>
                  {AMOUNT_STEPS.map((a) => (
                    <option key={a} value={a}>
                      {formatUsd(a)}
                    </option>
                  ))}
                </Select>
              </SmallField>
            </div>
            <SmallField label="Renewable" htmlFor="renewable">
              <Select id="renewable" name="renewable" defaultValue={f.renewable ?? ""}>
                <option value="">Either (or not stated)</option>
                <option value="yes">Renewable</option>
                <option value="no">Not renewable</option>
              </Select>
            </SmallField>
            <SmallField label="Sponsor" htmlFor="sponsor">
              <Select id="sponsor" name="sponsor" defaultValue={f.sponsor ?? ""}>
                <option value="">Any sponsor</option>
                {SPONSOR_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {SPONSOR_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </SmallField>
          </FilterGroup>

          <FilterGroup legend="Status and deadline">
            <SmallField label="Status" htmlFor="status">
              <Select id="status" name="status" defaultValue={f.status ?? ""}>
                <option value="">Any except discontinued</option>
                {STATUS_FILTERS.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_FILTER_LABELS[s]}
                  </option>
                ))}
              </Select>
            </SmallField>
            <SmallField label="Deadline within" htmlFor="within">
              <Select id="within" name="within" defaultValue={f.within?.toString() ?? ""}>
                <option value="">Any time</option>
                {WITHIN_DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d} days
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
          </FilterGroup>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="submit" className={buttonClass("primary", "sm", "h-9")}>
            Apply filters
          </button>
          {filtered ? (
            <Link href="/scholarships" className="link text-sm font-semibold">
              Clear filters
            </Link>
          ) : null}
        </div>
      </LiveForm>
    </FilterShell>
  );
}
