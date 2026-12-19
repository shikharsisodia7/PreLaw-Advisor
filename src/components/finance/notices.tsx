import { formatDateOnly } from "@/lib/deadlines";
import {
  FEDERAL_CHANGES_2026,
  FSA_RETRIEVED_ON,
  FSA_URLS,
  PROFESSIONAL_LIMITS,
} from "@/lib/finance/federal";
import { ASSUMPTIONS, COST_LABELS, type CapFlags, type CostKey } from "@/lib/finance/math";
import { fmt } from "@/components/data/value";
import { SourceCitation } from "@/components/data/source";
import type { ConditionalStats } from "@/server/finance";

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

/** The plain-language disclaimer shown on every financial planning page. */
export function EstimateDisclaimer() {
  return (
    <p className="border-border bg-band-warm rounded-md border px-4 py-3 text-sm">
      These are estimates built from the numbers you enter. They are not guaranteed costs, aid
      offers or loan terms, and PreLaw Advisor does not give financial advice. Confirm figures with
      each school&rsquo;s financial aid office and{" "}
      <a href={FSA_URLS.bigUpdates} className="link" {...ext}>
        studentaid.gov
      </a>
      .
    </p>
  );
}

export function FederalLoanNotice({ compact = false }: Readonly<{ compact?: boolean }>) {
  const items = compact ? FEDERAL_CHANGES_2026.slice(0, 3) : FEDERAL_CHANGES_2026;
  return (
    <div className="space-y-3 text-sm">
      <ul className="list-disc space-y-2 pl-5">
        {items.map((c) => (
          <li key={c.text}>
            {c.text}{" "}
            <a href={c.url} className="link whitespace-nowrap" {...ext}>
              Source<span className="sr-only"> (studentaid.gov, opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="t-meta">
        Read on studentaid.gov on {formatDateOnly(FSA_RETRIEVED_ON)}. Rules may change; check{" "}
        <a href={FSA_URLS.bigUpdates} className="link" {...ext}>
          the Federal Student Aid updates page
        </a>{" "}
        for the current version.
      </p>
    </div>
  );
}

export function AssumptionsList({ heading = true }: Readonly<{ heading?: boolean }>) {
  return (
    <div className="border-border bg-surface-muted rounded-md border px-4 py-3">
      {heading ? <h3 className="t-h3 text-base">Assumptions in every calculation</h3> : null}
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm">
        {ASSUMPTIONS.map((a) => (
          <li key={a.key}>{a.text}</li>
        ))}
      </ul>
    </div>
  );
}

/** Shown when estimated borrowing exceeds the federal professional-student limits. */
export function CapFlagsAlert({ flags, label }: Readonly<{ flags: CapFlags; label?: string }>) {
  if (!flags.annualOverLimit && !flags.aggregateOverLimit && !flags.lifetimeOverLimit) return null;
  return (
    <div
      role="note"
      className="border-warning/40 bg-warning-soft text-fg rounded-md border px-4 py-3 text-sm"
    >
      <p className="font-semibold">
        {label ? `${label}: ` : ""}Estimated borrowing is above a federal loan limit
      </p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {flags.annualOverLimit ? (
          <li>
            Estimated principal in year{flags.yearsOverAnnual.length > 1 ? "s" : ""}{" "}
            {flags.yearsOverAnnual.join(", ")} is above the $
            {PROFESSIONAL_LIMITS.annualUnsubsidized.toLocaleString("en-US")} annual Direct
            Unsubsidized limit for professional students (highest year:{" "}
            {fmt.usd(flags.maxAnnualPrincipal)}).
          </li>
        ) : null}
        {flags.aggregateOverLimit ? (
          <li>
            Total estimated principal is above the $
            {PROFESSIONAL_LIMITS.aggregate.toLocaleString("en-US")} aggregate limit for professional
            students (which is also reduced by any earlier graduate borrowing).
          </li>
        ) : null}
        {flags.lifetimeOverLimit ? (
          <li>
            Total estimated principal is above the $
            {PROFESSIONAL_LIMITS.lifetimeStudentBorrower.toLocaleString("en-US")} lifetime maximum
            for student borrowers.
          </li>
        ) : null}
      </ul>
      <p className="mt-2">
        Grad PLUS is no longer available to new professional borrowers, so an amount above these
        limits would have to come from other sources. These limits apply to students without the
        interim exception.{" "}
        <a href={PROFESSIONAL_LIMITS.sourceUrl} className="link" {...ext}>
          Loan limits on studentaid.gov
        </a>
      </p>
    </div>
  );
}

/** The student's own renewal conditions, or a prompt to write them down. */
function RenewalConditions({
  conditional,
  conditions,
}: Readonly<{ conditional: boolean; conditions: string | null }>) {
  return (
    <div>
      <h3 className="font-semibold">Your renewal conditions</h3>
      {conditions ? (
        <p className="mt-1 whitespace-pre-line">{conditions}</p>
      ) : (
        <p className="text-fg-muted mt-1">
          {conditional
            ? "You marked this scholarship as conditional but have not written down its conditions. Copy them from your award letter."
            : "No conditions entered."}
        </p>
      )}
    </div>
  );
}

/** The school's published ABA Standard 509 conditional-scholarship counts, in words. */
function PublishedConditionalCounts({ stats }: Readonly<{ stats: ConditionalStats }>) {
  return (
    <>
      <p className="mt-1">
        For students entering in {stats.academicYear} (ABA Standard 509, {stats.reportYear} report):{" "}
        {stats.studentsReceiving !== null ? (
          <>
            <span className="num font-semibold">{fmt.int(stats.studentsReceiving)}</span> received
            conditional scholarships
          </>
        ) : (
          <>the number receiving conditional scholarships was not reported</>
        )}
        {stats.reducedOrEliminated !== null ? (
          <>
            , and <span className="num font-semibold">{fmt.int(stats.reducedOrEliminated)}</span>{" "}
            had them reduced or eliminated.
          </>
        ) : (
          <>; the number reduced or eliminated was not reported.</>
        )}
        {stats.offers === false ? " The school reported that it did not offer them." : ""}
      </p>
      <p className="text-fg-muted mt-1">
        These counts describe past students as a group. They do not predict what will happen to any
        one student. A reduced or lost scholarship would raise the cost of later years above this
        estimate.
      </p>
    </>
  );
}

/** Published conditional-scholarship counts, plus the student's own renewal conditions. */
export function ConditionalScholarshipPanel({
  stats,
  schoolName,
  conditional,
  conditions,
}: Readonly<{
  stats: ConditionalStats | null;
  schoolName: string | null;
  conditional: boolean;
  conditions: string | null;
}>) {
  if (!conditional && !conditions && !stats) return null;
  return (
    <div className="space-y-3 text-sm">
      <RenewalConditions conditional={conditional} conditions={conditions} />
      {schoolName ? (
        <div>
          <h3 className="flex flex-wrap items-center gap-2 font-semibold">
            What {schoolName} published{" "}
            {stats?.source ? <SourceCitation source={stats.source} /> : null}
          </h3>
          {stats ? (
            <PublishedConditionalCounts stats={stats} />
          ) : (
            <p className="text-fg-muted mt-1">
              No verified conditional-scholarship disclosure is on file for this school.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Says which cost lines were left blank, and that totals leave them out. */
export function MissingCostLines({ missing }: Readonly<{ missing: readonly CostKey[] }>) {
  if (!missing.length) return null;
  const labels = missing.map((k) => COST_LABELS[k]);
  return (
    <p
      role="note"
      className="border-warning/40 bg-warning-soft rounded-md border px-4 py-3 text-sm"
    >
      {missing.includes("tuition") ? (
        <>
          <strong className="font-semibold">Tuition is not entered.</strong> Every total below
          leaves it out, so this is not a full cost of attendance.{" "}
        </>
      ) : null}
      Not entered (counted as $0): {labels.join(", ")}.
    </p>
  );
}
