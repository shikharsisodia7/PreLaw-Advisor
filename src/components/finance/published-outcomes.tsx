import type { ReactNode } from "react";
import type { PublishedOutcomes } from "@/server/finance";
import { SourceCitation, type SourceRef } from "@/components/data/source";
import { fmt } from "@/components/data/value";
import { ProvenanceBadge } from "./provenance";

function Row({
  label,
  value,
  meta,
  source,
}: Readonly<{
  label: string;
  value: ReactNode;
  meta: string | null;
  source: SourceRef | null;
}>) {
  return (
    // A <dl> may hold only dt/dd groups wrapped in a div, and the citation is a <details>, which
    // a paragraph cannot hold (the browser would move it, and the page would not hydrate).
    <div className="border-border grid grid-cols-[1fr_auto] gap-x-3 border-b py-2 last:border-b-0">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="num font-semibold">{value}</dd>
      {meta ? (
        <dd className="t-meta col-span-2 mt-0.5 flex flex-wrap items-center gap-x-2">
          <span>{meta}</span>
          <SourceCitation source={source} />
        </dd>
      ) : null}
    </div>
  );
}

const notReported = <span className="text-fg-muted font-normal">Not reported</span>;

function jobsValue(count: number | null, pct: number | null): ReactNode {
  if (pct !== null) return fmt.pct(pct);
  // A count with no graduate total is shown as a count, never turned into a share.
  if (count !== null) return `${fmt.int(count)} graduates`;
  return notReported;
}

/**
 * The school's latest published employment and first-time bar passage figures, shown beside the
 * scenario's debt figures. Each has its own year and source; they are not combined with the
 * costs or with each other.
 */
/** "Class of 2024, ABA 2025 employment report, 180 graduates"; the count only when reported. */
function employmentMeta(e: NonNullable<PublishedOutcomes["employment"]>): string {
  const graduates = e.totalGraduates === null ? "" : `, ${fmt.int(e.totalGraduates)} graduates`;
  return `Class of ${e.graduationYear}, ABA ${e.reportYear} employment report${graduates}`;
}

export function PublishedOutcomesPanel({
  outcomes,
  schoolName,
}: Readonly<{ outcomes: PublishedOutcomes; schoolName: string }>) {
  const { employment: e, bar: b } = outcomes;
  const empMeta = e ? employmentMeta(e) : null;
  return (
    <aside
      aria-labelledby="published-outcomes-h"
      className="border-border bg-surface-muted rounded-lg border px-4 py-4 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="published-outcomes-h" className="t-h3 text-base">
          Published outcomes
        </h3>
        <ProvenanceBadge kind="published" />
      </div>
      <p className="t-meta mt-1">
        What {schoolName} reported about its graduates, for context beside the debt figures. These
        are not combined with your costs into any score.
      </p>
      <dl className="mt-3">
        <Row
          label="Full-time, long-term bar-passage-required jobs"
          value={e ? jobsValue(e.barRequired, e.barRequiredPct) : notReported}
          meta={empMeta}
          source={e?.source ?? null}
        />
        <Row
          label="Full-time, long-term J.D.-advantage jobs"
          value={e ? jobsValue(e.jdAdvantage, e.jdAdvantagePct) : notReported}
          meta={empMeta}
          source={e?.source ?? null}
        />
        <Row
          label="First-time bar passage"
          value={b?.passPct != null ? fmt.pct(b.passPct) : notReported}
          meta={
            b ? `Graduates of ${b.graduationYear}, ABA ${b.reportYear} bar passage report` : null
          }
          source={b?.source ?? null}
        />
      </dl>
      <p className="t-meta mt-2">
        Job shares are PreLaw Advisor&rsquo;s arithmetic (jobs ÷ graduates). Past outcomes do not
        predict yours.
      </p>
    </aside>
  );
}
