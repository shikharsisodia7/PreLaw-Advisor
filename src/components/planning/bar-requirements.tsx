import { formatDateOnly } from "@/lib/deadlines";
import {
  BAR_FACT_FIELDS,
  BAR_FACT_LABELS,
  factSummary,
  factTiming,
  monthLabel,
  type BarFactField,
  type BarFactValue,
} from "@/lib/bar/requirements";
import type { JurisdictionFact, JurisdictionFacts } from "@/server/bar";

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

/** "https://reports.ncbex.org/charts/chart-14/" → "Chart 14". */
export function chartLabel(url: string): string {
  const m = /chart-(\d+)/.exec(url);
  return m ? `Chart ${m[1]}` : "source";
}

/** Whether a stored fact is a current rule or an announced future change, as of `today`. */
export const timingOf = (f: JurisdictionFact, today: string) => factTiming(f.effectiveMonth, today);

/** The summary sentence and any note for one fact. */
export function FactText({ fact, today }: Readonly<{ fact: JurisdictionFact; today: string }>) {
  const announced = timingOf(fact, today) === "announced";
  return (
    <>
      <span>
        {factSummary(fact.field, fact.value as unknown as BarFactValue[BarFactField], announced)}
      </span>
      {fact.detail ? <span className="mt-1 block">{fact.detail}</span> : null}
      {announced && fact.effectiveMonth ? (
        <span className="t-meta mt-1 block">
          Takes effect {monthLabel(fact.effectiveMonth)}. Until then the current rules apply.
        </span>
      ) : null}
    </>
  );
}

/** Source, page date, date read and verification for one fact. */
export function FactSource({ fact }: Readonly<{ fact: JurisdictionFact }>) {
  return (
    <span className="t-meta mt-1 block">
      Source:{" "}
      <a href={fact.sourceUrl} className="link" {...ext}>
        NCBE Comprehensive Guide, {chartLabel(fact.sourceUrl)}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      {fact.sourceModifiedOn ? ` (page dated ${formatDateOnly(fact.sourceModifiedOn)})` : ""}
      {fact.extraSources.map((s) => (
        <span key={s.url}>
          ; also{" "}
          <a href={s.url} className="link" {...ext}>
            {chartLabel(s.url)}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </span>
      ))}
      . Read {formatDateOnly(fact.retrievedOn)}. Verified.
    </span>
  );
}

/** What to show for a field with no published value. */
export function NotReported({
  field,
  data,
  authority,
}: Readonly<{ field: BarFactField; data: JurisdictionFacts | undefined; authority: string }>) {
  const reason = data?.pending.includes(field)
    ? "An NCBE value is awaiting review because two NCBE pages disagree."
    : data?.gaps[field];
  return (
    <>
      <span className="text-fg-muted italic">Not reported, check with {authority}.</span>
      {reason ? <span className="t-meta mt-1 block">{reason}</span> : null}
    </>
  );
}

/**
 * One row per field for the facts in the given timing. Current rules list every field (missing
 * ones say "Not reported"); announced changes list only facts that take effect later.
 */
export function RequirementRows({
  data,
  authority,
  today,
  timing,
}: Readonly<{
  data: JurisdictionFacts | undefined;
  authority: string;
  today: string;
  timing: "current" | "announced";
}>) {
  const rows = BAR_FACT_FIELDS.filter((field) => {
    const f = data?.facts[field];
    if (timing === "announced") return !!f && timingOf(f, today) === "announced";
    return f ? timingOf(f, today) === "current" : true;
  });
  if (!rows.length)
    return (
      <p className="text-fg-muted text-[0.9375rem] italic">
        No announced changes recorded for this jurisdiction.
      </p>
    );
  return (
    <dl className="divide-border divide-y text-[0.9375rem]">
      {rows.map((field) => {
        const f = data?.facts[field];
        return (
          <div key={field} className="grid gap-1 py-3 sm:grid-cols-[14rem_1fr]" data-field={field}>
            <dt className="text-fg-muted">{BAR_FACT_LABELS[field]}</dt>
            <dd>
              {f ? (
                <>
                  <FactText fact={f} today={today} />
                  <FactSource fact={f} />
                </>
              ) : (
                <NotReported field={field} data={data} authority={authority} />
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
