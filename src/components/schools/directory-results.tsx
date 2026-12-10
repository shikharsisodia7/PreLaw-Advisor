import Link from "next/link";
import { stateName } from "@/lib/geo";
import type { DirectoryRow } from "@/server/directory";
import type { AreaEvidence } from "@/server/taxonomy";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Missing } from "@/components/data/value";
import { MiniBar, MiniRange } from "@/components/data/mini-range";
import { UsTileMap } from "@/components/data/us-tile-map";
import { EvidenceList } from "@/components/editorial/programs";
import { SaveButton } from "@/components/schools/save-button";
import { CompareToggle } from "@/components/schools/compare-store";
import { AccreditationBadge } from "@/components/schools/accreditation-badge";

function money(v: string | null) {
  return v === null
    ? null
    : Number(v).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      });
}

/** List or map: two pill links, so the choice is in the URL and works without JavaScript. */
export function ViewToggle({
  view,
  listHref,
  mapHref,
}: Readonly<{
  view: "list" | "map";
  listHref: string;
  mapHref: string;
}>) {
  const item =
    "inline-flex h-8 items-center rounded-full px-4 text-[0.8125rem] font-bold transition-colors";
  return (
    <nav
      aria-label="Results view"
      className="border-border-strong bg-surface inline-flex rounded-full border p-0.5"
    >
      <Link
        href={listHref}
        aria-current={view === "list" ? "page" : undefined}
        className={cn(
          item,
          view === "list" ? "bg-primary text-on-primary" : "text-fg hover:bg-surface-muted",
        )}
      >
        List
      </Link>
      <Link
        href={mapHref}
        aria-current={view === "map" ? "page" : undefined}
        className={cn(
          item,
          view === "map" ? "bg-primary text-on-primary" : "text-fg hover:bg-surface-muted",
        )}
      >
        Map
      </Link>
    </nav>
  );
}

type Cell = number | string | null;

/** A median with its 25th and 75th percentiles beneath, or an explicit "Not reported". */
function Median({
  a,
  b,
  c,
  fmt,
}: Readonly<{
  a: Cell;
  b: Cell;
  c: Cell;
  fmt: (n: number) => string;
}>) {
  if (b === null) return <Missing />;
  return (
    <span className="num">
      <span className="text-fg text-[1.0625rem] font-semibold">{fmt(Number(b))}</span>
      {a !== null && c !== null ? (
        <span className="t-meta block">
          {fmt(Number(a))}–{fmt(Number(c))}
        </span>
      ) : null}
    </span>
  );
}

function Pct({ v }: { v: string | null }) {
  return v !== null ? (
    <span className="text-[1.0625rem] font-semibold">{Number(v).toFixed(1)}%</span>
  ) : (
    <Missing />
  );
}

function location(r: DirectoryRow) {
  return [r.city, r.state].filter(Boolean).join(", ") || "Location not reported";
}

function institutionSuffix(type: DirectoryRow["institution_type"]): string {
  if (!type) return "";
  return ` · ${type === "public" ? "Public" : "Private"}`;
}

/** Location and institution type, then badges for anything that sets the school apart. */
function RowFacts({ r }: Readonly<{ r: DirectoryRow }>) {
  const tags = [
    r.offers_part_time ? "Part-time J.D." : null,
    r.offers_distance_jd ? "Distance J.D." : null,
  ].filter((t): t is string => !!t);
  return (
    <>
      <p className="t-meta mt-0.5">
        {location(r)}
        {institutionSuffix(r.institution_type)}
      </p>
      {tags.length || r.accreditation_status !== "aba_approved" ? (
        <p className="mt-1.5 flex flex-wrap gap-1.5">
          <AccreditationBadge status={r.accreditation_status} hideApproved />
          {tags.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
        </p>
      ) : null}
    </>
  );
}

function Tuition({ r }: Readonly<{ r: DirectoryRow }>) {
  if (r.ft_resident_tuition)
    return (
      <>
        <span className="text-[1.0625rem] font-semibold">{money(r.ft_resident_tuition)}</span>
        {r.ft_nonresident_tuition && r.ft_nonresident_tuition !== r.ft_resident_tuition ? (
          <span className="t-meta block">Nonresident {money(r.ft_nonresident_tuition)}</span>
        ) : null}
      </>
    );
  if (r.ft_resident_per_credit)
    return (
      <span className="text-[1.0625rem] font-semibold">
        {money(r.ft_resident_per_credit)} <span className="t-meta">/ credit</span>
      </span>
    );
  return <Missing />;
}

function Evidence({ r, ev, max }: Readonly<{ r: DirectoryRow; ev?: AreaEvidence[]; max: number }>) {
  if (!ev?.length) return null;
  return (
    <div className="border-primary/40 mt-3 border-l-2 pl-3">
      <p className="t-eyebrow text-fg-muted mb-1.5">Why this school matches</p>
      <EvidenceList evidence={ev.slice(0, max)} compact />
      {ev.length > max ? (
        <Link href={`/schools/${r.slug}?tab=programs`} className="link t-meta">
          {ev.length - max} more
        </Link>
      ) : null}
    </div>
  );
}

type ResultProps = {
  rows: DirectoryRow[];
  savedIds: Set<string>;
  signedIn: boolean;
  evidence: Map<string, AreaEvidence[]>;
};

type SortDirection = "descending" | "ascending";

const SORT_ARROWS: Record<SortDirection, string> = { descending: "↓", ascending: "↑" };

/** Which way this column is sorted, if the current sort is one of its keys. */
function sortState(sort: string, down: string, up: string | undefined): SortDirection | undefined {
  if (sort === down) return "descending";
  if (up && sort === up) return "ascending";
  return undefined;
}

/** The sort a click selects: descending first, then ascending (when offered), then off. */
function nextSort(sort: string, down: string, up: string | undefined): string {
  if (sort !== down) return down;
  return up || "name";
}

/** A column heading that sorts by that column, and says which way it is sorted. */
function SortHead({
  label,
  down,
  up,
  sort,
  href,
  className,
}: Readonly<{
  label: string;
  down: string;
  up?: string;
  sort: string;
  href: (k: string) => string;
  className?: string;
}>) {
  const active = sortState(sort, down, up);
  const next = nextSort(sort, down, up);
  return (
    <th scope="col" aria-sort={active ?? "none"} className={className}>
      <Link
        href={href(next)}
        className={cn("hover:text-fg inline-flex items-center gap-1", active && "text-fg")}
      >
        {label}
        <span aria-hidden className="text-[0.6875rem]">
          {active ? SORT_ARROWS[active] : "↕"}
        </span>
      </Link>
    </th>
  );
}

export function ResultsTable({
  rows,
  savedIds,
  signedIn,
  evidence,
  sort,
  href,
}: ResultProps & { sort: string; href: (k: string) => string }) {
  const sample = rows.find((r) => r.stats_year) ?? rows[0];
  const head = "t-eyebrow text-fg-muted px-2.5 py-3 text-left align-bottom font-bold";
  return (
    <div className="mt-5 hidden md:block">
      <div className="border-border bg-surface overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Law schools with latest published admissions, cost, employment and bar-passage figures.
            Column headings sort the list.
          </caption>
          <thead className="bg-surface-muted">
            <tr className="border-border border-b">
              <th scope="col" className={cn(head, "pl-5")}>
                <Link href={href("name")} className="hover:text-fg">
                  School
                </Link>
              </th>
              <SortHead
                label="Median LSAT"
                down="lsat_desc"
                up="lsat_asc"
                sort={sort}
                href={href}
                className={head}
              />
              <SortHead
                label="Median GPA"
                down="gpa_desc"
                up="gpa_asc"
                sort={sort}
                href={href}
                className={head}
              />
              <SortHead
                label="Resident tuition"
                down="tuition_desc"
                up="tuition_asc"
                sort={sort}
                href={href}
                className={head}
              />
              <SortHead
                label="Employment"
                down="employment_desc"
                sort={sort}
                href={href}
                className={cn(head, "hidden xl:table-cell")}
              />
              <SortHead
                label="First-time bar"
                down="bar_desc"
                sort={sort}
                href={href}
                className={head}
              />
              <th scope="col" className="py-3 pr-4 pl-2.5">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                className="border-border hover:bg-surface-muted border-b align-top last:border-b-0"
              >
                <th scope="row" className="py-4 pr-3 pl-5 text-left font-normal">
                  <Link
                    href={`/schools/${r.slug}`}
                    className="text-fg hover:text-primary font-serif text-[1.0625rem] leading-snug font-bold underline-offset-4 hover:underline"
                  >
                    {r.name}
                  </Link>
                  <RowFacts r={r} />
                  <Evidence r={r} ev={evidence.get(r.id)} max={4} />
                </th>
                <td className="w-[7.25rem] px-2.5 py-4">
                  <Median a={r.lsat_25} b={r.lsat_50} c={r.lsat_75} fmt={String} />
                  <MiniRange
                    p25={r.lsat_25}
                    p50={r.lsat_50}
                    p75={r.lsat_75}
                    scale={{ min: 140, max: 180 }}
                  />
                </td>
                <td className="w-[7.25rem] px-2.5 py-4">
                  <Median a={r.gpa_25} b={r.gpa_50} c={r.gpa_75} fmt={(n) => n.toFixed(2)} />
                  <MiniRange
                    p25={r.gpa_25}
                    p50={r.gpa_50}
                    p75={r.gpa_75}
                    scale={{ min: 2.8, max: 4.1 }}
                  />
                </td>
                <td className="num w-[8.25rem] px-2.5 py-4">
                  <Tuition r={r} />
                  <MiniBar value={r.ft_resident_tuition} scale={{ min: 0, max: 90000 }} />
                </td>
                <td className="num hidden w-[7rem] px-2.5 py-4 xl:table-cell">
                  <Pct v={r.bar_req_ft_lt_pct} />
                  <MiniBar value={r.bar_req_ft_lt_pct} scale={{ min: 0, max: 100 }} />
                </td>
                <td className="num w-[7rem] px-2.5 py-4">
                  <Pct v={r.first_time_pass_pct} />
                  <MiniBar value={r.first_time_pass_pct} scale={{ min: 0, max: 100 }} />
                </td>
                <td className="w-[6.5rem] py-4 pr-4 pl-2.5">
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
      {sample ? (
        <p className="t-meta num mt-3">
          {[
            sample.stats_year ? `Admissions: fall ${sample.stats_year} entering class` : null,
            sample.tuition_year ? `Tuition: ${sample.tuition_year}` : null,
            sample.employment_class ? `Jobs: class of ${sample.employment_class}` : null,
            sample.bar_class ? `Bar passage: ${sample.bar_class} graduates` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          . Bars show the 25th–75th percentile band and median on a common scale (LSAT 140–180, GPA
          2.80–4.10). Employment is full-time, long-term bar-passage-required jobs as a share of
          graduates (PreLaw Advisor&rsquo;s arithmetic from ABA counts). A school&rsquo;s own
          profile states the year of each of its figures.
        </p>
      ) : null}
    </div>
  );
}

export function ResultsCards({ rows, savedIds, signedIn, evidence }: Readonly<ResultProps>) {
  return (
    <ul className="border-border bg-surface mt-5 divide-y rounded-lg border md:hidden">
      {rows.map((r) => (
        <li key={r.id} className="border-border px-4 py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link
                href={`/schools/${r.slug}`}
                className="text-fg hover:text-primary font-serif text-[1.125rem] leading-snug font-bold"
              >
                {r.name}
              </Link>
              <RowFacts r={r} />
            </div>
            <div className="flex shrink-0 gap-1.5">
              <SaveButton
                slug={r.slug}
                schoolName={r.name}
                initialSaved={savedIds.has(r.id)}
                signedIn={signedIn}
                compact
              />
              <CompareToggle slug={r.slug} name={r.name} compact />
            </div>
          </div>
          <Evidence r={r} ev={evidence.get(r.id)} max={3} />
          <dl className="bg-surface-muted mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-md px-3.5 py-3 text-sm">
            <div>
              <dt className="text-fg-muted text-xs font-semibold">Median LSAT</dt>
              <dd>
                <Median a={r.lsat_25} b={r.lsat_50} c={r.lsat_75} fmt={String} />
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs font-semibold">Median GPA</dt>
              <dd>
                <Median a={r.gpa_25} b={r.gpa_50} c={r.gpa_75} fmt={(n) => n.toFixed(2)} />
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs font-semibold">Resident tuition</dt>
              <dd className="num">
                <Tuition r={r} />
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs font-semibold">First-time bar</dt>
              <dd className="num">
                <Pct v={r.first_time_pass_pct} />
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs font-semibold">Bar-required jobs</dt>
              <dd className="num">
                <Pct v={r.bar_req_ft_lt_pct} />
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs font-semibold">J.D. enrollment</dt>
              <dd className="num">
                {r.total_jd !== null ? (
                  <span className="text-[1.0625rem] font-semibold">
                    {r.total_jd.toLocaleString("en-US")}
                  </span>
                ) : (
                  <Missing />
                )}
              </dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}

export function Pagination({
  page,
  pages,
  href,
}: Readonly<{
  page: number;
  pages: number;
  href: (p: number) => string;
}>) {
  return (
    <nav
      aria-label="Pagination"
      className="mt-6 flex items-center justify-between gap-3 text-[0.9375rem]"
    >
      {page > 1 ? (
        <Link className={buttonClass("secondary", "sm")} href={href(page - 1)} rel="prev">
          ← Previous
        </Link>
      ) : (
        <span />
      )}
      <span className="text-fg-muted num text-sm">
        Page {page} of {pages}
      </span>
      {page < pages ? (
        <Link className={buttonClass("secondary", "sm")} href={href(page + 1)} rel="next">
          Next →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/**
 * The map view: every matching school counted by state on the tile map. A tile narrows the list
 * to that state (keeping the other filters) and returns to the list.
 */
export function MapView({
  counts,
  total,
  stateHref,
}: Readonly<{
  counts: { state: string; schools: number }[];
  total: number;
  stateHref: (code: string) => string;
}>) {
  const placed = counts.reduce((n, c) => n + c.schools, 0);
  const byName = [...counts].sort((a, b) =>
    (stateName(a.state) ?? a.state).localeCompare(stateName(b.state) ?? b.state),
  );
  return (
    <div className="mt-5">
      <div className="border-border bg-surface rounded-lg border p-4 sm:p-6">
        <div className="mx-auto max-w-3xl">
          <UsTileMap
            counts={counts}
            hrefFor={stateHref}
            caption="Matching schools in each state or territory, shaded by how many there are. Select a state to list its schools with the filters you chose."
          />
        </div>
      </div>
      {counts.length ? (
        <section aria-labelledby="by-state" className="mt-8">
          <h3 id="by-state" className="t-h3">
            Matching schools by state
          </h3>
          <ul className="mt-3 grid grid-cols-2 gap-x-6 sm:grid-cols-3 xl:grid-cols-4">
            {byName.map((c) => (
              <li key={c.state} className="border-border border-b">
                <Link
                  href={stateHref(c.state)}
                  className="hover:text-primary flex items-baseline justify-between gap-3 py-2 text-[0.9375rem]"
                >
                  <span className="truncate font-semibold">{stateName(c.state) ?? c.state}</span>
                  <span className="text-fg-muted num text-sm">{c.schools}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {total > placed ? (
        <p className="t-meta mt-4">
          {total - placed} matching {total - placed === 1 ? "school has" : "schools have"} no state
          on file and {total - placed === 1 ? "is" : "are"} not on the map.
        </p>
      ) : null}
    </div>
  );
}
