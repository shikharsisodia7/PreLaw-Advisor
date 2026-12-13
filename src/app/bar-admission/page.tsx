import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import {
  BAR_RETRIEVED_ON,
  KIND_LABELS,
  MPRE_LABELS,
  NCBE_URLS,
  NEXTGEN_TIMING_LABELS,
  NEXTGEN_WAVES,
  ncbeJurisdictionUrl,
  nextgenTiming,
  type JurisdictionKind,
} from "@/lib/bar/catalog";
import {
  getJurisdictionFacts,
  listJurisdictions,
  type JurisdictionFacts,
  type JurisdictionRow,
} from "@/server/bar";
import { BAR_FACT_LABELS, type BarFactField } from "@/lib/bar/requirements";
import {
  FactSource,
  FactText,
  NotReported,
  timingOf,
} from "@/components/planning/bar-requirements";
import { Band, PageMasthead } from "@/components/editorial/layout";
import { FilterGroup } from "@/components/editorial/data";
import { MpreFacts, NextgenFacts } from "@/components/planning/bar-facts";
import { Panel } from "@/components/ui/panel";
import { Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { safeExternalUrl } from "@/components/data/source";
import { FilterShell, LiveForm } from "@/components/schools/live-form";
import {
  AppliedFilters,
  ExploreLayout,
  MastheadSearch,
  qs,
  ResultsHeader,
  SortControl,
} from "@/components/explore/explore";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Bar admission & the MPRE",
  description:
    "The MPRE, the NextGen bar exam transition, and a directory of all 56 U.S. bar admission jurisdictions linking each official admitting authority.",
};

const NEXTGEN_FILTERS: Record<string, string> = {
  ...Object.fromEntries(NEXTGEN_WAVES.map((w) => [w.toLowerCase().replace(" ", "-"), w])),
  not_adopted: "Not adopted (per NCBE)",
  not_verified: "Not verified / TBA",
};

const SORTS = {
  name: "Jurisdiction (A–Z)",
  code: "Postal code (A–Z)",
  nextgen: "First NextGen UBE date",
} as const;
type Sort = keyof typeof SORTS;

const MAX_COMPARE = 4;
const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

function matches(r: JurisdictionRow, kind: string, nextgen: string, mpre: string, q: string) {
  if (kind && r.kind !== kind) return false;
  if (mpre && r.mpreRequired !== mpre) return false;
  if (nextgen) {
    if (nextgen === "not_adopted" || nextgen === "not_verified") {
      if (r.nextgenStatus !== nextgen) return false;
    } else if (r.nextgenFirst !== NEXTGEN_FILTERS[nextgen]) return false;
  }
  if (q) {
    const n = q.toLowerCase();
    if (
      !r.name.toLowerCase().includes(n) &&
      r.code.toLowerCase() !== n &&
      !(r.authorityName ?? "").toLowerCase().includes(n)
    )
      return false;
  }
  return true;
}

/** Wave order for the NextGen sort; jurisdictions without a date go last. */
const waveRank = (r: JurisdictionRow) => {
  const i = r.nextgenFirst ? NEXTGEN_WAVES.indexOf(r.nextgenFirst as never) : -1;
  return i === -1 ? 99 : i;
};

function NextgenCell({ r }: Readonly<{ r: JurisdictionRow }>) {
  const timing = nextgenTiming(r.nextgenFirst, todayIn(DEFAULT_TIME_ZONE));
  return (
    <>
      {r.nextgenFirst ??
        (r.nextgenStatus === "not_adopted" ? (
          "Not adopted (per NCBE map)"
        ) : (
          <span className="text-fg-muted italic">Not verified / TBA</span>
        ))}
      {timing ? <span className="t-meta block">{NEXTGEN_TIMING_LABELS[timing]}</span> : null}
    </>
  );
}

function MpreMinimum({ r }: Readonly<{ r: JurisdictionRow }>) {
  return (
    <>
      {r.mpreMinimumScore ?? (
        <span className="text-fg-muted italic">
          {r.mpreRequired === "no" ? "Not applicable" : "Not verified"}
        </span>
      )}
    </>
  );
}

function Authority({ r }: Readonly<{ r: JurisdictionRow }>) {
  const href = safeExternalUrl(r.authorityUrl);
  return href ? (
    <a href={href} className="link" {...ext}>
      {r.authorityName ?? "Official site"}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  ) : (
    <>{r.authorityName ?? "Not verified"}</>
  );
}

function Verified({ r }: Readonly<{ r: JurisdictionRow }>) {
  return r.verificationStatus === "verified" && r.retrievedOn ? (
    <>{formatDateOnly(r.retrievedOn)}</>
  ) : (
    <span className="text-fg-muted italic">Not verified</span>
  );
}

type RawParams = Record<string, string | string[] | undefined>;

/** The filters, sort and comparison picks read from the query string. */
function readParams(raw: RawParams) {
  const sp = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
  ) as Record<string, string | undefined>;
  // Ticked boxes arrive as repeated `pick`; links carry `compare=CA,NY`.
  const picks = raw.pick === undefined ? null : [raw.pick].flat().join(",");
  const kind = sp.kind && sp.kind in KIND_LABELS ? sp.kind : "";
  const nextgen = sp.nextgen && sp.nextgen in NEXTGEN_FILTERS ? sp.nextgen : "";
  const mpre = sp.mpre === "yes" || sp.mpre === "no" ? sp.mpre : "";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const sort: Sort = sp.sort && sp.sort in SORTS ? (sp.sort as Sort) : "name";
  const compareCodes = [
    ...new Set(
      (picks ?? sp.compare ?? "")
        .split(",")
        .map((c) => c.trim().toUpperCase())
        .filter((c) => /^[A-Z]{2}$/.test(c)),
    ),
  ];
  return { kind, nextgen, mpre, q, sort, compareCodes };
}

/** The comparator for the chosen order. */
function byOrder(sort: Sort): (a: JurisdictionRow, b: JurisdictionRow) => number {
  if (sort === "code") return (a, b) => a.code.localeCompare(b.code);
  if (sort === "nextgen")
    return (a, b) => waveRank(a) - waveRank(b) || a.name.localeCompare(b.name);
  return (a, b) => a.name.localeCompare(b.name);
}

async function loadJurisdictions(): Promise<JurisdictionRow[] | null> {
  try {
    return await listJurisdictions();
  } catch {
    return null;
  }
}

type Chip = { label: string; href: string };

/** One removable chip per applied filter, search first. */
function filterChips(
  f: { q: string; kind: string; mpre: string; nextgen: string },
  href: (over: { q?: string; kind?: string; mpre?: string; nextgen?: string }) => string,
): Chip[] {
  const chips: Chip[] = [];
  if (f.q) chips.push({ label: `Search: “${f.q}”`, href: href({ q: "" }) });
  if (f.kind)
    chips.push({ label: KIND_LABELS[f.kind as JurisdictionKind], href: href({ kind: "" }) });
  if (f.mpre)
    chips.push({
      label: f.mpre === "yes" ? "MPRE required" : "MPRE not required",
      href: href({ mpre: "" }),
    });
  if (f.nextgen)
    chips.push({ label: `NextGen: ${NEXTGEN_FILTERS[f.nextgen]}`, href: href({ nextgen: "" }) });
  return chips;
}

function directoryTitle(rows: JurisdictionRow[] | null, shown: number, filtered: boolean): string {
  if (rows === null || rows.length === 0) return "Jurisdiction directory";
  if (filtered) return `${shown} of ${rows.length} jurisdictions`;
  return `All ${rows.length} jurisdictions`;
}

/** What to show instead of the table when there is nothing to list, or null to list rows. */
function directoryNotice(rows: JurisdictionRow[] | null, shown: number): ReactNode {
  if (rows === null)
    return (
      <ErrorState title="The directory could not be loaded">
        Please try again later, or use{" "}
        <a href={NCBE_URLS.jurisdictions} className="link">
          NCBE&rsquo;s jurisdiction directory
        </a>
        .
      </ErrorState>
    );
  if (rows.length === 0)
    return (
      <EmptyState title="The directory has not been published yet">
        Until it is, use{" "}
        <a href={NCBE_URLS.jurisdictions} className="link">
          NCBE&rsquo;s jurisdiction directory
        </a>
        .
      </EmptyState>
    );
  if (shown === 0)
    return (
      <EmptyState
        title="No jurisdictions match these filters"
        action={
          <Link href="/bar-admission#directory" className="link">
            Clear filters
          </Link>
        }
      />
    );
  return null;
}

export default async function BarAdmissionPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<RawParams>;
}>) {
  const { kind, nextgen, mpre, q, sort, compareCodes } = readParams(await searchParams);
  const rows = await loadJurisdictions();
  const shown = (rows?.filter((r) => matches(r, kind, nextgen, mpre, q)) ?? []).sort(byOrder(sort));
  const compared = compareCodes
    .map((c) => rows?.find((r) => r.code === c))
    .filter((r): r is JurisdictionRow => !!r)
    .slice(0, MAX_COMPARE);
  const droppedCompare = Math.max(0, compareCodes.length - MAX_COMPARE);
  const compareFacts = compared.length
    ? await getJurisdictionFacts(compared.map((c) => c.code)).catch(
        () => new Map<string, JurisdictionFacts>(),
      )
    : new Map<string, JurisdictionFacts>();

  const state = { q, kind, nextgen, mpre, sort: sort === "name" ? undefined : sort };
  const href = (over: Partial<typeof state> & { compare?: string }) =>
    `/bar-admission${qs({ ...state, compare: compared.map((c) => c.code).join(",") || undefined, ...over })}#directory`;
  const filtered = !!(q || kind || nextgen || mpre);
  const chips = filterChips({ q, kind, mpre, nextgen }, href);
  const compareValue = compared.map((c) => c.code).join(",");
  const notice = directoryNotice(rows, shown.length);

  return (
    <>
      <PageMasthead
        eyebrow="After law school"
        title="Bar admission & the MPRE"
        lead="Every U.S. jurisdiction sets its own rules for admission to practice. This page gathers what the National Conference of Bar Examiners (NCBE) publishes about the MPRE and the NextGen bar exam, and links each jurisdiction's official admitting authority."
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Bar admission" }]}
        actions={
          <>
            <ButtonLink href="#mpre" variant="secondary">
              About the MPRE
            </ButtonLink>
            <ButtonLink href="#nextgen" variant="secondary">
              The NextGen bar exam
            </ButtonLink>
          </>
        }
        aside={
          <MastheadSearch
            action="/bar-admission#directory"
            id="bar-q"
            label="Find a jurisdiction or admitting authority"
            defaultValue={q}
            maxLength={60}
            placeholder="California, NY, Board of Law Examiners…"
            hidden={{ kind, nextgen, mpre, sort: state.sort }}
          />
        }
      />

      <div id="directory" className="scroll-mt-28">
        <ExploreLayout
          filters={
            <BarFilters
              q={q}
              kind={kind}
              nextgen={nextgen}
              mpre={mpre}
              sortParam={state.sort}
              compareValue={compareValue}
              filtered={filtered}
              applied={chips.length - (q ? 1 : 0)}
            />
          }
        >
          {compared.length ? (
            <CompareTable
              rows={compared}
              facts={compareFacts}
              today={todayIn(DEFAULT_TIME_ZONE)}
              dropped={droppedCompare}
              removeHref={(code) =>
                href({
                  compare:
                    compared
                      .filter((c) => c.code !== code)
                      .map((c) => c.code)
                      .join(",") || undefined,
                })
              }
              clearHref={href({ compare: undefined })}
            />
          ) : null}

          <section aria-labelledby="results-h" className="min-w-0">
            <ResultsHeader
              title={directoryTitle(rows, shown.length, filtered)}
              meta="Source: NCBE jurisdiction pages and NextGen decisions table. Sorting is not a ranking."
              controls={
                shown.length ? (
                  <>
                    <SortControl
                      action="/bar-admission#directory"
                      value={sort}
                      options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))}
                      hidden={{
                        q,
                        kind,
                        nextgen,
                        mpre,
                        compare: compareValue,
                      }}
                    />
                    <span className="hidden sm:block">
                      <button
                        type="submit"
                        form="bar-compare"
                        className={buttonClass("secondary", "sm", "h-9")}
                      >
                        Compare selected
                      </button>
                    </span>
                  </>
                ) : null
              }
            />
            <AppliedFilters chips={chips} clearHref="/bar-admission#directory" />

            <div className="mt-4">
              {notice ?? (
                <CompareForm
                  q={q}
                  kind={kind}
                  nextgen={nextgen}
                  mpre={mpre}
                  sortParam={state.sort}
                  shown={shown}
                  compared={compared}
                  total={rows?.length ?? 0}
                />
              )}
            </div>
            <p className="t-meta border-border-strong mt-6 max-w-3xl border-l-2 pl-3">
              Application deadlines and fees are not listed here. Open a jurisdiction for its exam
              format, MPRE time limit, education and foreign-education rules, admission on motion,
              UBE score transfer and character and fitness, each with its source, or see
              NCBE&rsquo;s{" "}
              <a href={NCBE_URLS.compGuide} className="link" {...ext}>
                Comprehensive Guide to Bar Admission Requirements
              </a>
              .
            </p>
          </section>
        </ExploreLayout>
      </div>

      <Band tone="fog" className="mt-16">
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel id="mpre" title="The MPRE" className="scroll-mt-28">
            <div className="space-y-4">
              <MpreFacts />
            </div>
          </Panel>
          <Panel id="nextgen" title="The NextGen bar exam transition" className="scroll-mt-28">
            <div className="space-y-4">
              <NextgenFacts />
            </div>
          </Panel>
        </div>
      </Band>
    </>
  );
}

type FilterValues = {
  q: string;
  kind: string;
  nextgen: string;
  mpre: string;
  sortParam: Sort | undefined;
};

function BarFilters({
  q,
  kind,
  nextgen,
  mpre,
  sortParam,
  compareValue,
  filtered,
  applied,
}: Readonly<FilterValues & { compareValue: string; filtered: boolean; applied: number }>) {
  return (
    <FilterShell
      defaultOpenNarrow={!!(kind || nextgen || mpre)}
      summary={
        <span className="flex items-baseline gap-3">
          <span className="t-h3">Filters</span>
          <span className="text-fg-muted text-[0.8125rem]">
            {applied > 0 ? `${applied} applied` : "Narrow the list"}
          </span>
        </span>
      }
    >
      <LiveForm
        method="get"
        action="/bar-admission#directory"
        aria-label="Filter jurisdictions"
        className="px-4 pb-4 text-sm lg:px-0"
      >
        {q ? <input type="hidden" name="q" value={q} /> : null}
        {sortParam ? <input type="hidden" name="sort" value={sortParam} /> : null}
        {compareValue ? <input type="hidden" name="compare" value={compareValue} /> : null}
        <div className="grid gap-y-7">
          <FilterGroup legend="Jurisdiction">
            <Small label="Kind" htmlFor="kind">
              <Select id="kind" name="kind" defaultValue={kind}>
                <option value="">All</option>
                {(Object.keys(KIND_LABELS) as JurisdictionKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k]}
                  </option>
                ))}
              </Select>
            </Small>
          </FilterGroup>
          <FilterGroup legend="Exams">
            <Small label="MPRE" htmlFor="mpre">
              <Select id="mpre" name="mpre" defaultValue={mpre}>
                <option value="">Any</option>
                <option value="yes">Required</option>
                <option value="no">Not required</option>
              </Select>
            </Small>
            <Small label="First NextGen UBE" htmlFor="nextgen">
              <Select id="nextgen" name="nextgen" defaultValue={nextgen}>
                <option value="">Any</option>
                {Object.entries(NEXTGEN_FILTERS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </Small>
          </FilterGroup>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <noscript>
            <button type="submit" className={buttonClass("secondary", "sm")}>
              Filter
            </button>
          </noscript>
          {filtered ? (
            <Link href="/bar-admission#directory" className="link text-sm font-semibold">
              Clear filters
            </Link>
          ) : null}
        </div>
        <p className="t-meta mt-6">
          MPRE minimums and NextGen dates come from NCBE&rsquo;s pages, read{" "}
          {formatDateOnly(BAR_RETRIEVED_ON)}. NCBE &ldquo;strongly advises consulting the
          jurisdiction&rsquo;s bar admission agency directly for the most current
          information.&rdquo;
        </p>
      </LiveForm>
    </FilterShell>
  );
}

function CompareForm({
  q,
  kind,
  nextgen,
  mpre,
  sortParam,
  shown,
  compared,
  total,
}: Readonly<
  FilterValues & { shown: JurisdictionRow[]; compared: JurisdictionRow[]; total: number }
>) {
  return (
    <form id="bar-compare" method="get" action="/bar-admission#compare">
      {q ? <input type="hidden" name="q" value={q} /> : null}
      {kind ? <input type="hidden" name="kind" value={kind} /> : null}
      {nextgen ? <input type="hidden" name="nextgen" value={nextgen} /> : null}
      {mpre ? <input type="hidden" name="mpre" value={mpre} /> : null}
      {sortParam ? <input type="hidden" name="sort" value={sortParam} /> : null}
      {compared
        .filter((c) => !shown.some((r) => r.code === c.code))
        .map((c) => (
          <input key={c.code} type="hidden" name="pick" value={c.code} />
        ))}
      <p className="t-meta mb-3">
        Tick up to {MAX_COMPARE} jurisdictions and choose Compare selected to see them side by side.
      </p>
      <DataTable
        caption={`${shown.length} of ${total} jurisdictions. Source: NCBE jurisdiction pages and NextGen decisions table.`}
        captionHidden
      >
        <thead>
          <tr>
            <Th className="w-20">Compare</Th>
            <Th>Jurisdiction</Th>
            <Th>Official admitting authority</Th>
            <Th>MPRE</Th>
            <Th className="text-right">MPRE minimum</Th>
            <Th>First NextGen UBE</Th>
            <Th>Last verified</Th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.code} className="hover:bg-surface-muted">
              <Td>
                <label className="inline-flex items-center">
                  <input
                    type="checkbox"
                    name="pick"
                    value={r.code}
                    defaultChecked={compared.some((c) => c.code === r.code)}
                    className="accent-primary h-4 w-4"
                  />
                  <span className="sr-only">Compare {r.name}</span>
                </label>
              </Td>
              <Td>
                <Link
                  href={`/bar-admission/${r.code.toLowerCase()}`}
                  className="link font-semibold"
                >
                  {r.name}
                </Link>
                <div className="t-meta">{r.code}</div>
              </Td>
              <Td>
                <Authority r={r} />
              </Td>
              <Td>{MPRE_LABELS[r.mpreRequired]}</Td>
              <TdNum>
                <MpreMinimum r={r} />
              </TdNum>
              <Td>
                <NextgenCell r={r} />
              </Td>
              <Td className="whitespace-nowrap">
                <Verified r={r} />
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" className={buttonClass("primary", "sm", "h-9")}>
          Compare selected (up to {MAX_COMPARE})
        </button>
      </div>
    </form>
  );
}

function Small({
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

/** The requirement fields compared side by side, as current rules. */
const COMPARE_FIELDS: BarFactField[] = [
  "exam_format",
  "mpre_validity",
  "education",
  "foreign_education",
  "admission_on_motion",
  "ube_transfer",
  "character_fitness",
];

type CompareCtx = { facts: Map<string, JurisdictionFacts>; today: string };

function CurrentFact({
  r,
  field,
  ctx,
}: Readonly<{ r: JurisdictionRow; field: BarFactField; ctx: CompareCtx }>) {
  const data = ctx.facts.get(r.code);
  const f = data?.facts[field];
  const authority = r.authorityName ?? "the admitting authority";
  if (!f) return <NotReported field={field} data={data} authority={authority} />;
  if (timingOf(f, ctx.today) === "announced")
    return <span className="text-fg-muted italic">See announced changes.</span>;
  return (
    <>
      <FactText fact={f} today={ctx.today} />
      <FactSource fact={f} />
    </>
  );
}

function AnnouncedFacts({ r, ctx }: Readonly<{ r: JurisdictionRow; ctx: CompareCtx }>) {
  const data = ctx.facts.get(r.code);
  const items = Object.values(data?.facts ?? {}).filter(
    (f) => timingOf(f, ctx.today) === "announced",
  );
  if (!items.length) return <span className="text-fg-muted">None recorded</span>;
  return (
    <ul className="space-y-3">
      {items.map((f) => (
        <li key={f.field}>
          <span className="font-semibold">{BAR_FACT_LABELS[f.field]}: </span>
          <FactText fact={f} today={ctx.today} />
          <FactSource fact={f} />
        </li>
      ))}
    </ul>
  );
}

/** The attributes compared side by side, one row each. */
const COMPARE_ROWS: { label: string; cell: (r: JurisdictionRow, ctx: CompareCtx) => ReactNode }[] =
  [
    { label: "Kind", cell: (r) => KIND_LABELS[r.kind] },
    { label: "Official admitting authority", cell: (r) => <Authority r={r} /> },
    { label: "MPRE", cell: (r) => MPRE_LABELS[r.mpreRequired] },
    {
      label: "MPRE minimum passing score",
      cell: (r) => (
        <span className="num">
          <MpreMinimum r={r} />
        </span>
      ),
    },
    { label: "First NextGen UBE administration", cell: (r) => <NextgenCell r={r} /> },
    ...COMPARE_FIELDS.map((field) => ({
      label: BAR_FACT_LABELS[field],
      cell: (r: JurisdictionRow, ctx: CompareCtx) => <CurrentFact r={r} field={field} ctx={ctx} />,
    })),
    {
      label: "Announced changes",
      cell: (r: JurisdictionRow, ctx: CompareCtx) => <AnnouncedFacts r={r} ctx={ctx} />,
    },
    {
      label: "NCBE note",
      cell: (r) => r.notes ?? <span className="text-fg-muted">None recorded</span>,
    },
    {
      label: "Source for the authority and MPRE",
      cell: (r) => (
        <a href={r.sourceUrl ?? ncbeJurisdictionUrl(r.code)} className="link" {...ext}>
          NCBE&rsquo;s {r.name} page<span className="sr-only"> (opens in a new tab)</span>
        </a>
      ),
    },
    {
      label: "Authority and MPRE facts verified",
      cell: (r) =>
        r.verificationStatus === "verified" ? (
          <Badge tone="success">
            Verified {r.retrievedOn ? formatDateOnly(r.retrievedOn) : ""}
          </Badge>
        ) : (
          <Badge>Not verified</Badge>
        ),
    },
  ];

function CompareTable({
  rows,
  facts,
  today,
  dropped,
  removeHref,
  clearHref,
}: Readonly<{
  rows: JurisdictionRow[];
  facts: Map<string, JurisdictionFacts>;
  today: string;
  dropped: number;
  removeHref: (code: string) => string;
  clearHref: string;
}>) {
  return (
    <section id="compare" aria-labelledby="compare-h" className="mb-10 scroll-mt-28">
      <div className="border-rule flex flex-wrap items-end justify-between gap-3 border-b pb-3">
        <div>
          <h2 id="compare-h" className="t-h3">
            Comparing {rows.length} {rows.length === 1 ? "jurisdiction" : "jurisdictions"}
          </h2>
          <p className="t-meta mt-1">
            Only what NCBE publishes, with the source and date of each fact. Current rules and
            announced changes are kept apart. Each admitting authority&rsquo;s own rules govern.
          </p>
        </div>
        <Link href={clearHref} className="link text-sm font-semibold">
          Clear comparison
        </Link>
      </div>
      {dropped > 0 ? (
        <output className="t-meta mt-3 block">
          Only {MAX_COMPARE} jurisdictions can be compared at once, so {dropped}{" "}
          {dropped === 1 ? "was" : "were"} left out.
        </output>
      ) : null}
      <DataTable className="mt-4" caption="Selected jurisdictions side by side." captionHidden>
        <thead>
          <tr>
            <Th className="w-52">
              <span className="sr-only">Attribute</span>
            </Th>
            {rows.map((r) => (
              <Th key={r.code}>
                <Link
                  href={`/bar-admission/${r.code.toLowerCase()}`}
                  className="link text-fg font-bold"
                >
                  {r.name}
                </Link>
                <Link href={removeHref(r.code)} className="link ml-2 text-xs font-normal">
                  Remove<span className="sr-only"> {r.name}</span>
                </Link>
              </Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARE_ROWS.map((row) => (
            <tr key={row.label}>
              <th
                scope="row"
                className="border-border bg-surface-muted border-b px-3 py-3 text-left align-top text-sm font-semibold"
              >
                {row.label}
              </th>
              {rows.map((r) => (
                <Td key={r.code} className="min-w-[12rem]">
                  {row.cell(r, { facts, today })}
                </Td>
              ))}
            </tr>
          ))}
        </tbody>
      </DataTable>
      <p className="t-meta mt-3">
        General information summarized from official sources, not legal advice about your own
        eligibility. Only each admitting authority can decide whether you qualify.
      </p>
    </section>
  );
}
