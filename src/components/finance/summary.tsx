import type { ScenarioResult } from "@/lib/finance/math";
import { fmt } from "@/components/data/value";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";

const usd = (n: number | null) => (n === null ? null : fmt.usd(Math.round(n)));

function Stat({
  label,
  value,
  hint,
}: Readonly<{ label: string; value: string | null; hint?: string }>) {
  return (
    <div className="border-border border-t pt-2">
      <dt className="t-meta">{label}</dt>
      <dd className="num mt-0.5 text-xl font-semibold">
        {value ?? <span className="text-fg-muted text-sm font-normal italic">Not calculated</span>}
      </dd>
      {hint ? <dd className="t-meta mt-0.5">{hint}</dd> : null}
    </div>
  );
}

export function ResultSummary({ r, years }: Readonly<{ r: ScenarioResult; years: number }>) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      <Stat label={`Estimated gross cost (${years} years)`} value={usd(r.totalGross)} />
      <Stat label="Scholarships & grants (as entered)" value={usd(r.totalScholarshipAndGrants)} />
      <Stat label="Net cost after scholarships & grants" value={usd(r.netCost)} />
      <Stat
        label="Estimated borrowing (principal incl. fee)"
        value={usd(r.totalPrincipal)}
        hint={r.totalFees > 0 ? `Includes ${fmt.usd(Math.round(r.totalFees))} in fees` : undefined}
      />
      <Stat
        label={`Estimated monthly payment (${r.repaymentYears} years)`}
        value={usd(r.monthlyPayment)}
        hint={r.rateEntered ? undefined : "Enter an interest rate to estimate repayment."}
      />
      <Stat label="Estimated total repaid" value={usd(r.totalRepaid)} />
    </dl>
  );
}

export function YearTable({ r }: Readonly<{ r: ScenarioResult }>) {
  return (
    <DataTable caption="Year-by-year estimate (calculated from your inputs)">
      <thead>
        <tr>
          <Th>Year</Th>
          <Th className="text-right">Gross cost</Th>
          <Th className="text-right">Scholarship + grants</Th>
          <Th className="text-right">Support + work</Th>
          <Th className="text-right">Savings used</Th>
          <Th className="text-right">Borrowing need</Th>
          <Th className="text-right">Principal incl. fee</Th>
          <Th className="text-right">In-school interest</Th>
        </tr>
      </thead>
      <tbody>
        {r.years.map((y) => (
          <tr key={y.year}>
            <Td>
              <span className="font-semibold whitespace-nowrap">Year {y.year}</span>
            </Td>
            <TdNum>{fmt.usd(Math.round(y.gross))}</TdNum>
            <TdNum>{fmt.usd(Math.round(y.scholarship + y.grants))}</TdNum>
            <TdNum>{fmt.usd(Math.round(y.familySupport + y.workIncome))}</TdNum>
            <TdNum>{fmt.usd(Math.round(y.savingsUsed))}</TdNum>
            <TdNum>{fmt.usd(Math.round(y.borrowingNeed))}</TdNum>
            <TdNum>{fmt.usd(Math.round(y.grossPrincipal))}</TdNum>
            <TdNum>
              {r.rateEntered ? (
                fmt.usd(Math.round(y.interestAccrued))
              ) : (
                <span className="text-fg-muted italic">No rate</span>
              )}
            </TdNum>
          </tr>
        ))}
        <tr className="font-semibold">
          <Td>Total</Td>
          <TdNum>{fmt.usd(Math.round(r.totalGross))}</TdNum>
          <TdNum>{fmt.usd(Math.round(r.totalScholarshipAndGrants))}</TdNum>
          <TdNum>{fmt.usd(Math.round(r.totalSupport))}</TdNum>
          <TdNum>{fmt.usd(Math.round(r.savingsUsed))}</TdNum>
          <TdNum>{fmt.usd(Math.round(r.totalBorrowingNeed))}</TdNum>
          <TdNum>{fmt.usd(Math.round(r.totalPrincipal))}</TdNum>
          <TdNum>{r.rateEntered ? fmt.usd(Math.round(r.interestDuringSchool)) : "—"}</TdNum>
        </tr>
      </tbody>
    </DataTable>
  );
}

/**
 * Accessible bar chart of where each scenario's money comes from: scholarships and grants,
 * support and savings, and estimated borrowing, stacked to the gross cost. Paired with the
 * comparison table, which carries the same numbers as text.
 */
export function FundingBars({
  items,
}: Readonly<{ items: { label: string; r: ScenarioResult }[] }>) {
  const max = Math.max(1, ...items.map((i) => i.r.totalGross));
  const W = 560;
  const rowH = 34;
  const labelW = 150;
  const H = items.length * rowH + 28;
  const scale = (n: number) => ((W - labelW - 10) * n) / max;
  const parts = (r: ScenarioResult) => {
    const aid = Math.min(r.totalScholarshipAndGrants, r.totalGross);
    const own = Math.min(r.totalSupport + r.savingsUsed, Math.max(0, r.totalGross - aid));
    const borrow = Math.max(0, r.totalGross - aid - own);
    return [
      { key: "aid", value: aid, cls: "fill-success" },
      { key: "own", value: own, cls: "fill-info" },
      { key: "borrow", value: borrow, cls: "fill-warning" },
    ];
  };
  const summary = items
    .map((i) => {
      const [a, o, b] = parts(i.r);
      return `${i.label}: gross ${fmt.usd(Math.round(i.r.totalGross))}, scholarships and grants ${fmt.usd(Math.round(a!.value))}, support and savings ${fmt.usd(Math.round(o!.value))}, borrowing need ${fmt.usd(Math.round(b!.value))}`;
    })
    .join("; ");
  return (
    <figure className="space-y-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`How each scenario's gross cost is covered. ${summary}.`}
        className="h-auto w-full max-w-2xl"
      >
        {items.map((i, idx) => {
          let x = labelW;
          const y = idx * rowH + 4;
          return (
            <g key={i.label}>
              <text x={0} y={y + 17} className="fill-fg text-[12px]">
                {i.label.length > 22 ? `${i.label.slice(0, 21)}…` : i.label}
              </text>
              {parts(i.r).map((p) => {
                const w = scale(p.value);
                const rect = (
                  <rect key={p.key} x={x} y={y} width={w} height={22} className={p.cls} />
                );
                x += w;
                return rect;
              })}
            </g>
          );
        })}
      </svg>
      <figcaption className="t-meta flex flex-wrap gap-x-4 gap-y-1">
        <span>
          <span aria-hidden className="bg-success mr-1 inline-block h-3 w-3 align-middle" />
          {"Scholarships & grants"}
        </span>
        <span>
          <span aria-hidden className="bg-info mr-1 inline-block h-3 w-3 align-middle" />
          {"Family support, work income & savings"}
        </span>
        <span>
          <span aria-hidden className="bg-warning mr-1 inline-block h-3 w-3 align-middle" />
          {"Borrowing need (before fees)"}
        </span>
      </figcaption>
    </figure>
  );
}
