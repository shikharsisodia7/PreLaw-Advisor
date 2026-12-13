import type { Metadata } from "next";
import Link from "next/link";
import { evaluateScenario, MAX_COMPARE } from "@/lib/finance/math";
import { toScenarioInput } from "@/lib/finance/scenario";
import { requireUser } from "@/lib/session";
import { listScenarios } from "@/server/finance";
import { fmt } from "@/components/data/value";
import {
  AssumptionsList,
  EstimateDisclaimer,
  FederalLoanNotice,
} from "@/components/finance/notices";
import { ProvenanceBadge, ProvenanceLegend } from "@/components/finance/provenance";
import { ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { RelatedResources } from "@/components/resources/related-resources";

export const metadata: Metadata = { title: "Financial planning" };
export const dynamic = "force-dynamic";

export default async function FinancesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/finances");
  const scenarios = await listScenarios(user.id);
  const rows = scenarios.map((s) => ({ s, r: evaluateScenario(toScenarioInput(s)) }));

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Finances"
        title="Financial planning"
        description="Build cost scenarios from your own numbers or a school's published figures, see an estimate of borrowing and repayment, and compare up to four side by side."
        actions={<ButtonLink href="/finances/new">New scenario</ButtonLink>}
      />
      <FlashMessage sp={sp} />
      <EstimateDisclaimer />
      <ProvenanceLegend />

      <WorkspaceSection
        id="scenarios"
        title="Your scenarios"
        description={`Select two to ${MAX_COMPARE} to compare.`}
        action={
          <Link href="/costs" className="link">
            Offers &amp; cost calculator
          </Link>
        }
      >
        {rows.length ? (
          <form
            method="get"
            action="/finances/compare"
            className="space-y-4"
            aria-label="Choose scenarios to compare"
          >
            <DataTable caption="Your saved cost scenarios (estimates)" captionHidden>
              <thead>
                <tr>
                  <Th>
                    <span className="sr-only">Compare</span>
                  </Th>
                  <Th>
                    Scenario
                    <ProvenanceBadge kind="assumption" className="ml-2">
                      Your inputs
                    </ProvenanceBadge>
                  </Th>
                  <Th className="text-right">
                    Gross cost
                    <ProvenanceBadge kind="estimate" className="ml-2">
                      Estimates
                    </ProvenanceBadge>
                  </Th>
                  <Th className="text-right">Net after aid</Th>
                  <Th className="text-right">Est. borrowing</Th>
                  <Th className="text-right">Est. monthly</Th>
                  <Th>Updated</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ s, r }) => (
                  <tr key={s.id}>
                    <Td>
                      <input
                        type="checkbox"
                        name="s"
                        value={s.id}
                        aria-label={`Compare ${s.name}`}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                    </Td>
                    <Td>
                      <Link href={`/finances/${s.id}`} className="font-semibold hover:underline">
                        {s.name}
                      </Link>
                      <div className="t-meta">
                        {s.schoolName ?? "No school"} · {s.years} {s.years === 1 ? "year" : "years"}
                        {s.scholarshipConditional ? " · conditional scholarship" : ""}
                        {r.flags.annualOverLimit || r.flags.aggregateOverLimit
                          ? " · above a federal loan limit"
                          : ""}
                      </div>
                    </Td>
                    <TdNum>{fmt.usd(Math.round(r.totalGross))}</TdNum>
                    <TdNum>{fmt.usd(Math.round(r.netCost))}</TdNum>
                    <TdNum>{fmt.usd(Math.round(r.totalPrincipal))}</TdNum>
                    <TdNum>
                      {r.monthlyPayment === null ? (
                        <span className="text-fg-muted italic">No rate</span>
                      ) : (
                        fmt.usd(Math.round(r.monthlyPayment))
                      )}
                    </TdNum>
                    <Td className="t-meta whitespace-nowrap">
                      {s.updatedAt.toLocaleDateString("en-US", { dateStyle: "medium" })}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <SubmitButton variant="secondary" pendingText="Opening…">
              Compare selected
            </SubmitButton>
          </form>
        ) : (
          <EmptyState
            title="No scenarios yet"
            action={<ButtonLink href="/finances/new">Create your first scenario</ButtonLink>}
          >
            A scenario holds one set of assumptions: what a school costs, the aid you have, other
            resources and loan terms. Start from a school&rsquo;s published figures or type your
            own.
          </EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection
        id="federal"
        title="2026 federal loan changes"
        description="What changed for law students borrowing federal loans."
      >
        <FederalLoanNotice />
      </WorkspaceSection>

      <WorkspaceSection id="assumptions" title="How the estimates work">
        <AssumptionsList heading={false} />
      </WorkspaceSection>

      <RelatedResources
        categories={["financial_aid", "scholarships"]}
        title="Official financial aid resources"
        limit={5}
      />
    </div>
  );
}
