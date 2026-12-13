import type { Metadata } from "next";
import Link from "next/link";
import {
  compareScenarios,
  COST_LABELS,
  evaluateScenario,
  MAX_COMPARE,
  missingCostLines,
  parseCompareIds,
} from "@/lib/finance/math";
import { toScenarioInput } from "@/lib/finance/scenario";
import { requireUser } from "@/lib/session";
import { getScenarios, listScenarios } from "@/server/finance";
import { fmt } from "@/components/data/value";
import {
  AssumptionsList,
  CapFlagsAlert,
  EstimateDisclaimer,
  FederalLoanNotice,
} from "@/components/finance/notices";
import { FundingBars } from "@/components/finance/summary";
import {
  ProvenanceBadge,
  ProvenanceLegend,
  type Provenance,
} from "@/components/finance/provenance";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { DataTable, TdNum, Th } from "@/components/ui/table";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Compare cost scenarios" };
export const dynamic = "force-dynamic";

/** The first cell of a comparison row: what the row is and where its numbers come from. */
function RowHead({ label, kind }: Readonly<{ label: string; kind: Provenance }>) {
  return (
    <th scope="row" className="border-border border-b px-3 py-3 text-left align-top font-normal">
      <span className="text-fg-muted block">{label}</span>
      <ProvenanceBadge kind={kind} className="mt-1" />
    </th>
  );
}

export default async function ComparePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/finances/compare");
  const ids = parseCompareIds(sp.s);
  const [chosen, all] = await Promise.all([getScenarios(user.id, ids), listScenarios(user.id)]);
  const results = chosen.map((s) => ({ s, r: evaluateScenario(toScenarioInput(s)) }));
  const metrics = compareScenarios(results.map((x) => x.r));
  const chosenIds = new Set(chosen.map((s) => s.id));

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Financial planning"
        title="Compare scenarios"
        description="Side-by-side estimates from your own inputs. Nothing here ranks the options or picks one."
        actions={
          <Link href="/finances" className="link text-sm">
            Back to scenarios
          </Link>
        }
      />
      <FlashMessage sp={sp} />
      <EstimateDisclaimer />
      <ProvenanceLegend />

      <WorkspaceSection
        id="pick"
        title="Scenarios to compare"
        description={`Choose up to ${MAX_COMPARE}.`}
      >
        {all.length ? (
          <form
            method="get"
            action="/finances/compare"
            className="bg-surface-muted border-border space-y-3 rounded-lg border p-4 sm:p-5"
          >
            <fieldset>
              <legend className="sr-only">Scenarios</legend>
              <ul className="grid gap-2 sm:grid-cols-2">
                {all.map((s) => (
                  <li key={s.id}>
                    <label className="inline-flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="s"
                        value={s.id}
                        defaultChecked={chosenIds.has(s.id)}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      {s.name}
                      <span className="t-meta">{s.schoolName ?? "No school"}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <SubmitButton variant="secondary" pendingText="Updating…">
              Update comparison
            </SubmitButton>
            {ids.length >= MAX_COMPARE ? (
              <p className="t-meta">Only the first {MAX_COMPARE} selected scenarios are shown.</p>
            ) : null}
          </form>
        ) : (
          <EmptyState title="No scenarios yet">
            <Link href="/finances/new" className="link">
              Create a scenario
            </Link>{" "}
            first.
          </EmptyState>
        )}
      </WorkspaceSection>

      <section aria-labelledby="assume-h" className="space-y-3">
        <h2 id="assume-h" className="t-h3">
          Assumptions behind every column
        </h2>
        <AssumptionsList heading={false} />
      </section>

      {results.length ? (
        <WorkspaceSection id="table" title="Side by side">
          <div className="space-y-6">
            <DataTable caption="Estimated costs, aid and borrowing for the selected scenarios">
              <thead>
                <tr>
                  <Th>Row</Th>
                  {results.map(({ s }) => (
                    <Th key={s.id} className="text-right normal-case">
                      <Link href={`/finances/${s.id}`} className="hover:underline">
                        {s.name}
                      </Link>
                    </Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <RowHead label="School · years" kind="assumption" />
                  {results.map(({ s }) => (
                    <TdNum key={s.id}>
                      {s.schoolName ?? "No school"} · {s.years}
                    </TdNum>
                  ))}
                </tr>
                <tr>
                  <RowHead label="Cost lines not entered" kind="assumption" />
                  {results.map(({ s }) => {
                    const missing = missingCostLines(toScenarioInput(s).costs);
                    return (
                      <TdNum key={s.id}>
                        {missing.length ? (
                          <span className={missing.includes("tuition") ? "text-warning" : ""}>
                            {missing.map((k) => COST_LABELS[k]).join(", ")}
                          </span>
                        ) : (
                          "None"
                        )}
                      </TdNum>
                    );
                  })}
                </tr>
                {metrics.map((m) => (
                  <tr key={m.key}>
                    <RowHead label={m.label} kind="estimate" />
                    {m.values.map((v, i) => (
                      <TdNum key={results[i]!.s.id}>
                        {v === null ? (
                          <span className="text-fg-muted italic">No rate entered</span>
                        ) : (
                          fmt.usd(Math.round(v))
                        )}
                      </TdNum>
                    ))}
                  </tr>
                ))}
                <tr>
                  <RowHead label="Loan rate / fee / term" kind="assumption" />
                  {results.map(({ s }) => (
                    <TdNum key={s.id}>
                      {s.loanInterestRatePct === null
                        ? "Not entered"
                        : `${s.loanInterestRatePct}% / ${s.loanOriginationFeePct ?? 0}% / ${s.repaymentYears} yrs`}
                    </TdNum>
                  ))}
                </tr>
                <tr>
                  <RowHead label="Annual cost increase assumed" kind="assumption" />
                  {results.map(({ s }) => (
                    <TdNum key={s.id}>{s.annualIncreasePct}%</TdNum>
                  ))}
                </tr>
                <tr>
                  <RowHead label="Scholarship conditional?" kind="assumption" />
                  {results.map(({ s }) => (
                    <TdNum key={s.id}>{s.scholarshipConditional ? "Yes" : "No"}</TdNum>
                  ))}
                </tr>
                <tr>
                  <RowHead label="Above a federal loan limit?" kind="estimate" />
                  {results.map(({ s, r }) => (
                    <TdNum key={s.id}>
                      {r.flags.annualOverLimit || r.flags.aggregateOverLimit
                        ? "Yes, see note"
                        : "No"}
                    </TdNum>
                  ))}
                </tr>
              </tbody>
            </DataTable>
            {results.map(({ s, r }) => (
              <CapFlagsAlert key={s.id} flags={r.flags} label={s.name} />
            ))}
            <FundingBars items={results.map(({ s, r }) => ({ label: s.name, r }))} />
            {results.length === 1 ? (
              <p className="t-meta">Select at least one more scenario to compare.</p>
            ) : null}
          </div>
        </WorkspaceSection>
      ) : null}
      {!results.length && all.length ? (
        <p className="text-fg-muted text-sm">Select scenarios above to compare them.</p>
      ) : null}

      <WorkspaceSection id="federal" title="2026 federal loan changes">
        <FederalLoanNotice />
      </WorkspaceSection>
    </div>
  );
}
