import { ExternalLink } from "lucide-react";
import { safeExternalUrl } from "@/components/data/source";
import { formatMonthYear } from "@/components/editorial/data";
import { formatOutlook, formatWage } from "@/lib/careers/format";
import { NOT_REPORTED } from "@/lib/careers/labels";
import type { LaborRow } from "@/server/careers";

/*
 * Verified BLS / O*NET figures for a career, each with its source, reference period and
 * retrieval date. With no verified figure the page says so; nothing is estimated.
 */

/** Shown when no verified figure exists. `mapped`: the catalog maps an occupation, but no verified row is on file. */
export function NoLaborFigure({ title, mapped }: { title: string; mapped: boolean }) {
  return (
    <div className="border-border bg-band-warm rounded-lg border px-5 py-5">
      <p className="font-semibold">{NOT_REPORTED}</p>
      <p className="text-fg-muted mt-1 text-sm">
        {mapped ? (
          <>
            No verified figure is on file for this role yet. Figures are shown only after they are
            checked against the official source, and are never estimated.
          </>
        ) : (
          <>
            PreLaw Advisor found no occupation in the classification the Bureau of Labor Statistics
            uses that corresponds closely enough to &ldquo;{title}&rdquo; to report its pay or
            outlook, so none is shown. Figures are never estimated.
          </>
        )}
      </p>
    </div>
  );
}

function SourceLine({ labor }: { labor: LaborRow }) {
  const href = safeExternalUrl(labor.source_url);
  return (
    <p className="t-meta mt-3 max-w-[44rem]">
      Official occupation: {labor.occupation_title} (SOC {labor.soc_code}). Source:{" "}
      {labor.source_organization}.{" "}
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="link">
          Official page
          <ExternalLink className="ml-1 inline h-3 w-3 align-baseline" aria-hidden />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : null}{" "}
      Retrieved {formatMonthYear(labor.retrieved_on)}.
    </p>
  );
}

export function WageFigure({ labor }: { labor: LaborRow }) {
  return (
    <div>
      <dl className="divide-border border-border divide-y border-y">
        <Row
          label="Median annual wage"
          value={formatWage(labor.median_annual_wage)}
          note={labor.median_annual_wage ? `Reference period: ${labor.reference_period}` : null}
        />
        <Row
          label="Typical entry-level education (per source)"
          value={labor.typical_entry_education ?? NOT_REPORTED}
        />
      </dl>
      <p className="t-meta mt-3 max-w-[44rem]">
        A median is the midpoint for everyone in the occupation, at every career stage and in every
        state. It is not a starting salary or a prediction of earnings.
        {labor.note ? ` ${labor.note}` : ""}
      </p>
      <SourceLine labor={labor} />
    </div>
  );
}

export function OutlookFigure({ labor }: { labor: LaborRow }) {
  return (
    <div>
      <dl className="divide-border border-border divide-y border-y">
        <Row label="Projected change in employment" value={formatOutlook(labor)} />
      </dl>
      <p className="t-meta mt-3 max-w-[44rem]">
        A national projection for the whole occupation over ten years. It says nothing about any one
        employer, region or person.
      </p>
      <SourceLine labor={labor} />
    </div>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[16rem_1fr] sm:gap-6">
      <dt className="text-fg-muted text-sm">{label}</dt>
      <dd className="text-[0.9375rem]">
        <span className="num font-semibold">{value}</span>
        {note ? <span className="t-meta block">{note}</span> : null}
      </dd>
    </div>
  );
}
