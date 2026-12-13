import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { tieredStandardMaxYears, FSA_URLS } from "@/lib/finance/federal";
import { COST_KEYS, COST_LABELS, evaluateScenario, missingCostLines } from "@/lib/finance/math";
import { toScenarioInput } from "@/lib/finance/scenario";
import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { deleteScenario } from "@/server/actions/finance";
import { getScenario, latestConditionalStats, publishedOutcomes } from "@/server/finance";
import { backWith, str } from "@/server/forms";
import { listSavedScholarships } from "@/server/scholarships";
import { fmt } from "@/components/data/value";
import {
  AssumptionsList,
  CapFlagsAlert,
  ConditionalScholarshipPanel,
  EstimateDisclaimer,
  FederalLoanNotice,
  MissingCostLines,
} from "@/components/finance/notices";
import { ResultSummary, YearTable } from "@/components/finance/summary";
import { ProvenanceBadge, ProvenanceLegend } from "@/components/finance/provenance";
import { PublishedOutcomesPanel } from "@/components/finance/published-outcomes";
import { TrackedScholarships } from "@/components/finance/tracked-scholarships";
import { ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash";
import { ConfirmSubmit } from "@/components/ui/submit";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { RelatedResources } from "@/components/resources/related-resources";

export const metadata: Metadata = { title: "Cost scenario" };
export const dynamic = "force-dynamic";

const yearsOfStudy = (years: number) => `${years} ${years === 1 ? "year" : "years"} of study`;

async function onDelete(fd: FormData) {
  "use server";
  const id = str(fd, "id");
  const res = await deleteScenario(id);
  if (res.ok) redirect(`/finances?ok=${encodeURIComponent("Scenario deleted.")}`);
  backWith(`/finances/${id}`, res);
}

export default async function ScenarioPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/finances/${id}`);
  const s = await getScenario(user.id, id);
  if (!s) notFound();
  const r = evaluateScenario(toScenarioInput(s));
  const [stats, tracked, outcomes] = await Promise.all([
    s.lawSchoolId ? latestConditionalStats(s.lawSchoolId) : null,
    listSavedScholarships(user.id, todayIn(DEFAULT_TIME_ZONE)),
    s.lawSchoolId ? publishedOutcomes(s.lawSchoolId) : null,
  ]);
  const input = toScenarioInput(s);
  const money = (n: number) =>
    n ? fmt.usd(n) : <span className="text-fg-muted italic">Not entered</span>;

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Financial planning"
        title={s.name}
        description={
          <>
            {s.schoolName ? (
              <>
                School:{" "}
                <Link href={`/schools/${s.schoolSlug}`} className="link">
                  {s.schoolName}
                </Link>
                {" · "}
              </>
            ) : null}
            {yearsOfStudy(s.years)}
            {s.prefillSource ? ` · Prefilled from ${s.prefillSource}` : ""}
          </>
        }
        actions={
          <>
            <ButtonLink href={`/finances/${s.id}/edit`} variant="secondary">
              Edit
            </ButtonLink>
            <ButtonLink href={`/finances/compare?s=${s.id}`} variant="ghost">
              Compare
            </ButtonLink>
          </>
        }
      />
      <FlashMessage sp={sp} />
      <EstimateDisclaimer />
      <ProvenanceLegend />

      <WorkspaceSection
        id="summary"
        title="Estimate"
        description="Calculated from your inputs."
        action={<ProvenanceBadge kind="estimate" />}
      >
        <div className="space-y-5">
          <MissingCostLines missing={missingCostLines(input.costs)} />
          <ResultSummary r={r} years={s.years} />
          <CapFlagsAlert flags={r.flags} />
        </div>
      </WorkspaceSection>

      <WorkspaceSection
        id="years"
        title="Year by year"
        action={<ProvenanceBadge kind="estimate" />}
      >
        <YearTable r={r} />
      </WorkspaceSection>

      <WorkspaceSection
        id="repayment"
        title="Repayment estimate"
        action={<ProvenanceBadge kind="estimate" />}
      >
        <div
          className={
            outcomes
              ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:items-start"
              : undefined
          }
        >
          <div>
            {r.rateEntered ? (
              <div className="space-y-3 text-sm">
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                  <div className="flex justify-between gap-3">
                    <dt className="text-fg-muted">Principal borrowed (incl. fees)</dt>
                    <dd className="num">{fmt.usd(Math.round(r.totalPrincipal))}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-fg-muted">Interest accrued during school</dt>
                    <dd className="num">{fmt.usd(Math.round(r.interestDuringSchool))}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-fg-muted">Balance when repayment starts</dt>
                    <dd className="num">{fmt.usd(Math.round(r.balanceAtRepayment))}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-fg-muted">Rate / fee used</dt>
                    <dd className="num">
                      {s.loanInterestRatePct}% / {s.loanOriginationFeePct ?? 0}%
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-fg-muted">Monthly payment over {r.repaymentYears} years</dt>
                    <dd className="num font-semibold">
                      {fmt.usd(Math.round(r.monthlyPayment ?? 0))}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-fg-muted">Total interest (school + repayment)</dt>
                    <dd className="num">{fmt.usd(Math.round(r.totalInterest ?? 0))}</dd>
                  </div>
                </dl>
                {r.totalPrincipal > 0 ? (
                  <p className="t-meta">
                    For reference: for loans made on or after July 1, 2026, the Tiered Standard Plan
                    allows up to {tieredStandardMaxYears(r.totalPrincipal)} years for a total Direct
                    Loan principal of this size, and the Repayment Assistance Plan (RAP) sets
                    payments by income instead.{" "}
                    <a
                      href={FSA_URLS.definitions}
                      className="link"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Repayment plans on studentaid.gov
                    </a>
                    . This calculator does not choose a plan for you.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-fg-muted text-sm">
                No interest rate entered, so repayment is not estimated.{" "}
                <Link href={`/finances/${s.id}/edit`} className="link">
                  Add loan assumptions
                </Link>
                .
              </p>
            )}
          </div>
          {outcomes ? (
            <PublishedOutcomesPanel outcomes={outcomes} schoolName={s.schoolName ?? "The school"} />
          ) : null}
        </div>
      </WorkspaceSection>

      {s.scholarshipConditional || s.scholarshipConditions || stats ? (
        <WorkspaceSection
          id="conditional"
          title="Conditional scholarship"
          description="A conditional scholarship can be reduced or lost if its conditions are not met."
        >
          <ConditionalScholarshipPanel
            stats={stats}
            schoolName={s.schoolName}
            conditional={s.scholarshipConditional}
            conditions={s.scholarshipConditions}
          />
        </WorkspaceSection>
      ) : null}

      <WorkspaceSection
        id="inputs"
        title="Your inputs"
        description={
          s.prefillSource ? (
            <>
              Cost lines started from published figures ({s.prefillSource}); any you changed are
              your own. Aid, support and loan terms are your assumptions.
            </>
          ) : (
            "Every amount below is a number you entered."
          )
        }
        action={
          <span className="flex flex-wrap gap-1.5">
            {s.prefillSource ? <ProvenanceBadge kind="published">Prefilled</ProvenanceBadge> : null}
            <ProvenanceBadge kind="assumption" />
            <Link href={`/finances/${s.id}/edit`} className="link ml-1">
              Edit
            </Link>
          </span>
        }
      >
        <dl className="grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">
          {COST_KEYS.map((k) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-fg-muted">{COST_LABELS[k]} (year 1)</dt>
              <dd className="num">{money(input.costs[k])}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Annual increase</dt>
            <dd className="num">{input.annualIncreasePct}%</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Scholarship / year</dt>
            <dd className="num">
              {money(input.scholarshipAnnual)}
              {s.scholarshipConditional ? " (conditional)" : ""}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Grants / year</dt>
            <dd className="num">{money(input.grantsAnnual)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Family support / year</dt>
            <dd className="num">{money(input.familySupportAnnual)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Work income / year</dt>
            <dd className="num">{money(input.workIncomeAnnual)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Savings (total)</dt>
            <dd className="num">{money(input.savingsTotal)}</dd>
          </div>
        </dl>
        {s.notes ? <p className="mt-4 text-sm whitespace-pre-line">{s.notes}</p> : null}
      </WorkspaceSection>

      <WorkspaceSection
        id="outside-scholarships"
        title="Outside scholarships you are tracking"
        action={<ProvenanceBadge kind="assumption">Your tracking</ProvenanceBadge>}
      >
        <TrackedScholarships rows={tracked} />
      </WorkspaceSection>

      <WorkspaceSection id="assumptions" title="Assumptions">
        <AssumptionsList heading={false} />
      </WorkspaceSection>

      <WorkspaceSection id="federal" title="2026 federal loan changes">
        <FederalLoanNotice compact />
      </WorkspaceSection>

      <form action={onDelete} className="border-border border-t pt-6">
        <input type="hidden" name="id" value={s.id} />
        <ConfirmSubmit message={`Delete the scenario "${s.name}"? This cannot be undone.`}>
          Delete scenario
        </ConfirmSubmit>
      </form>

      <RelatedResources
        categories={["financial_aid", "scholarships"]}
        title="Official financial aid resources"
      />
    </div>
  );
}
