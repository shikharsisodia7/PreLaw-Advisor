import { ExternalLink } from "lucide-react";
import { safeExternalUrl } from "@/components/data/source";
import { formatMonthYear } from "@/components/editorial/data";
import { formatOutlook, formatWage } from "@/lib/careers/format";
import { NOT_REPORTED } from "@/lib/careers/labels";
import type { LaborRow } from "@/server/careers";
import { DataTable, Td, Th } from "@/components/ui/table";

/*
 * Verified BLS / O*NET figures for a career, each with its source, reference period and
 * retrieval date. With no verified figure the page says so; nothing is estimated.
 */

/** Shown when no verified figure exists. `mapped`: the catalog maps an occupation, but no verified row is on file. */
export function NoLaborFigure({ title, mapped }: Readonly<{ title: string; mapped: boolean }>) {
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

function SourceLine({ labor }: Readonly<{ labor: LaborRow }>) {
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

/**
 * Pay and outlook as one table: each figure with the period it describes, followed by what the
 * figures mean and where they come from.
 */
export function LaborFigures({ labor }: Readonly<{ labor: LaborRow }>) {
  const wage = formatWage(labor.median_annual_wage);
  return (
    <div>
      <DataTable
        caption={`Official figures for the occupation ${labor.occupation_title} (SOC ${labor.soc_code}).`}
        captionHidden
        className="[&_table]:min-w-0"
      >
        <thead>
          <tr>
            <Th>Figure</Th>
            <Th>Value</Th>
            <Th>Period</Th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <Td className="text-fg-muted">Median annual wage</Td>
            <Td className="num font-semibold">{wage}</Td>
            <Td>{labor.median_annual_wage ? labor.reference_period : "Not applicable"}</Td>
          </tr>
          <tr>
            <Td className="text-fg-muted">Projected change in employment</Td>
            <Td className="num font-semibold">
              {formatOutlook({ ...labor, outlook_period: null })}
            </Td>
            <Td>{labor.outlook_period ?? NOT_REPORTED}</Td>
          </tr>
        </tbody>
      </DataTable>
      <p className="mt-3 text-[0.9375rem]">
        <span className="text-fg-muted">Typical entry-level education (per source): </span>
        <span className="font-semibold">{labor.typical_entry_education ?? NOT_REPORTED}</span>
      </p>
      <p className="t-meta mt-3 max-w-[44rem]">
        A median is the midpoint for everyone in the occupation, at every career stage and in every
        state. It is not a starting salary or a prediction of earnings. The projection is national,
        for the whole occupation over ten years; it says nothing about any one employer, region or
        person.
        {labor.note ? ` ${labor.note}` : ""}
      </p>
      <SourceLine labor={labor} />
    </div>
  );
}
