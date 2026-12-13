import type { Metadata } from "next";
import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { admissionsDecisions, applications, lawSchools, userScholarshipOffers } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { estimateCost, tuitionFor, type TuitionRates } from "@/lib/costs";
import { feeSummary } from "@/lib/fees";
import { requireUser } from "@/lib/session";
import { latestCosts } from "@/server/costs";
import { awardedScholarships } from "@/server/scholarships";
import { fmt } from "@/components/data/value";
import { ProvenanceBadge, ProvenanceLegend } from "@/components/finance/provenance";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/states";
import { Td, TdNum, Th } from "@/components/ui/table";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { CostCalculator } from "@/components/workspace/cost-calculator";

export const metadata: Metadata = { title: "Costs & offers" };
export const dynamic = "force-dynamic";

type LivingBasis = "on" | "off" | "none";
/** One school's row in the map `latestCosts` returns. */
type SchoolCosts = Parameters<Awaited<ReturnType<typeof latestCosts>>["set"]>[1];

const n = (v: string | null | undefined) => (v === null || v === undefined ? null : Number(v));

function parseLivingBasis(v: string | undefined): LivingBasis {
  if (v === "on") return "on";
  if (v === "none") return "none";
  return "off";
}

function ratesOf(c: SchoolCosts | undefined): TuitionRates {
  return {
    resident: n(c?.ft_res),
    residentFees: n(c?.ft_res_fees),
    nonresident: n(c?.ft_nr),
    nonresidentFees: n(c?.ft_nr_fees),
    institutionType: c?.institution_type ?? null,
  };
}

function livingExpensesFor(basis: LivingBasis, c: SchoolCosts | undefined): number | null {
  if (basis === "none") return 0;
  return basis === "on" ? n(c?.living_on) : n(c?.living_off);
}

function LivingCell({ basis, living }: Readonly<{ basis: LivingBasis; living: number | null }>) {
  if (basis === "none") return <span className="text-fg-muted">Left out</span>;
  if (living !== null) return <>{fmt.usd(living)}</>;
  return <span className="text-fg-muted">Not reported</span>;
}

export default async function CostsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/costs");
  const residency = sp.residency === "resident" ? "resident" : "nonresident";
  // Assumptions the student can change (kept in the address so the view can be shared or saved).
  const years = ["1", "2", "3", "4"].includes(sp.years ?? "") ? Number(sp.years) : 3;
  const livingBasis = parseLivingBasis(sp.living);
  const campus = livingBasis === "on" ? "on" : "off";
  const { admitted, allApps } = await withUserScope(user.id, async (tx) => {
    const admitted = await tx
      .select({
        appId: applications.id,
        lawSchoolId: applications.lawSchoolId,
        name: lawSchools.name,
        slug: lawSchools.slug,
        state: lawSchools.state,
        depositDeadline: admissionsDecisions.depositDeadline,
      })
      .from(applications)
      .innerJoin(admissionsDecisions, eq(admissionsDecisions.applicationId, applications.id))
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
      .where(and(eq(admissionsDecisions.outcome, "admitted")));
    const allApps = await tx
      .select({
        lawSchoolId: applications.lawSchoolId,
        name: lawSchools.name,
        applicationFee: applications.applicationFee,
        feePaid: applications.feePaid,
        feeWaived: applications.feeWaived,
      })
      .from(applications)
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId));
    return { admitted, allApps };
  });
  const offers = admitted.length
    ? await withUserScope(user.id, (tx) =>
        tx
          .select()
          .from(userScholarshipOffers)
          .where(
            inArray(
              userScholarshipOffers.applicationId,
              admitted.map((a) => a.appId),
            ),
          ),
      )
    : [];
  const fees = feeSummary(allApps);
  const outsideAwards = await awardedScholarships(user.id);
  const outsideTotal = outsideAwards.reduce((sum, a) => sum + (a.amount ?? 0), 0);
  const costs = await latestCosts([
    ...new Set([...admitted.map((a) => a.lawSchoolId), ...allApps.map((a) => a.lawSchoolId)]),
  ]);
  const comparisons = admitted.map((a) => {
    const c = costs.get(a.lawSchoolId);
    const myOffers = offers.filter((o) => o.applicationId === a.appId);
    const annualScholarship = myOffers.reduce((s, o) => s + o.annualAmount, 0);
    const rate = tuitionFor(ratesOf(c), residency);
    const { tuition, fees } = rate;
    const est = estimateCost({
      tuition,
      fees,
      livingExpenses: livingExpensesFor(livingBasis, c),
      livingLabel:
        livingBasis === "none"
          ? "Living (left out by you)"
          : `Living (${campus} campus, school estimate)`,
      annualScholarship,
      years,
    });
    return {
      ...a,
      c,
      myOffers,
      est,
      rateBasis: rate.basis,
      conditional: myOffers.some((o) => o.isConditional),
    };
  });

  const schoolOptions = [...new Map(allApps.map((a) => [a.lawSchoolId, a])).values()].map((a) => {
    const c = costs.get(a.lawSchoolId);
    return {
      id: a.lawSchoolId,
      name: a.name,
      academicYear: c?.academic_year ?? null,
      rates: ratesOf(c),
      living: n(c?.living_off),
    };
  });

  const livingText =
    livingBasis === "none" ? "no living costs" : `each school's ${campus}-campus living estimate`;

  return (
    <div className="space-y-8">
      <WorkspaceHeader
        section="Finances"
        title="Offers & cost calculator"
        description="Compare what the schools that admitted you cost after the scholarships you recorded, and work through your own numbers. Every figure is labeled by where it comes from; none is a guaranteed cost."
        actions={
          <ButtonLink href="/finances" variant="secondary">
            Cost scenarios
          </ButtonLink>
        }
      />

      <ProvenanceLegend />

      <Panel
        id="admitted"
        title="Admitted-school comparison"
        description={`${years}-year estimate using full-time ${residency === "resident" ? "in-state" : "out-of-state"} tuition and ${livingText}.`}
        flush
      >
        <form
          method="get"
          aria-label="Comparison assumptions"
          className="bg-surface-muted border-border grid grid-cols-2 gap-3 border-b px-5 py-4 sm:grid-cols-4 sm:items-end sm:px-6"
        >
          <Field label="Tuition rate" htmlFor="a-res">
            <Select id="a-res" name="residency" defaultValue={residency}>
              <option value="nonresident">Out-of-state</option>
              <option value="resident">In-state</option>
            </Select>
          </Field>
          <Field label="Living estimate" htmlFor="a-living">
            <Select id="a-living" name="living" defaultValue={livingBasis}>
              <option value="off">Off campus</option>
              <option value="on">On campus</option>
              <option value="none">Leave out</option>
            </Select>
          </Field>
          <Field label="Years" htmlFor="a-years">
            <Select id="a-years" name="years" defaultValue={String(years)}>
              {[1, 2, 3, 4].map((y) => (
                <option key={y} value={y}>
                  {y} {y === 1 ? "year" : "years"}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex items-center gap-3">
            <button type="submit" className={buttonClass("secondary")}>
              Update
            </button>
          </div>
        </form>
        {comparisons.length ? (
          <div className="relative w-full overflow-x-auto">
            <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
              <caption className="sr-only">Estimated costs at schools that admitted you</caption>
              <thead>
                <tr>
                  <Th className="pl-5 align-bottom sm:pl-6">School</Th>
                  <Th className="text-right align-bottom">
                    <span className="block">Tuition + fees / yr</span>
                    <ProvenanceBadge kind="published" className="mt-1">
                      Published
                    </ProvenanceBadge>
                  </Th>
                  <Th className="text-right align-bottom">
                    <span className="block">Living / yr</span>
                    <ProvenanceBadge kind="published" className="mt-1">
                      Published
                    </ProvenanceBadge>
                  </Th>
                  <Th className="text-right align-bottom">
                    <span className="block">Your scholarship / yr</span>
                    <ProvenanceBadge kind="assumption" className="mt-1">
                      You entered
                    </ProvenanceBadge>
                  </Th>
                  <Th className="text-right align-bottom">
                    <span className="block">Net / yr</span>
                    <ProvenanceBadge kind="estimate" className="mt-1">
                      Estimate
                    </ProvenanceBadge>
                  </Th>
                  <Th className="pr-5 text-right align-bottom sm:pr-6">
                    <span className="block">
                      Net, {years} {years === 1 ? "year" : "years"}
                    </span>
                    <ProvenanceBadge kind="estimate" className="mt-1">
                      Estimate
                    </ProvenanceBadge>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {comparisons.map((x) => {
                  const tf = x.est.lines
                    .filter((l) => l.label === "Tuition" || l.label === "Mandatory fees")
                    .reduce((s, l) => s + l.amount, 0);
                  const living =
                    x.est.lines.find((l) => l.label.startsWith("Living"))?.amount ?? null;
                  return (
                    <tr key={x.appId} className="hover:bg-surface-muted">
                      <Td className="pl-5 sm:pl-6">
                        <Link
                          href={`/applications/${x.appId}`}
                          className="hover:text-primary font-semibold hover:underline"
                        >
                          {x.name}
                        </Link>
                        <span className="t-meta block">
                          {x.c?.academic_year
                            ? `${x.c.academic_year} ABA 509 figures`
                            : "No verified cost data"}
                          {x.rateBasis === "not_reported" && x.c?.per_credit
                            ? " · tuition billed per credit; no annual figure"
                            : ""}
                          {x.rateBasis === "single_rate"
                            ? " · one published rate for all students"
                            : ""}
                          {x.conditional ? " · includes a conditional award" : ""}
                        </span>
                      </Td>
                      <TdNum>
                        {tf ? fmt.usd(tf) : <span className="text-fg-muted">Not reported</span>}
                      </TdNum>
                      <TdNum>
                        <LivingCell basis={livingBasis} living={living} />
                      </TdNum>
                      <TdNum>
                        {x.myOffers.length ? (
                          fmt.usd(x.est.annualScholarship)
                        ) : (
                          <span className="text-fg-muted">None recorded</span>
                        )}
                      </TdNum>
                      <TdNum className="font-semibold">
                        {x.est.lines.length ? fmt.usd(x.est.annualNet) : "—"}
                      </TdNum>
                      <TdNum className="pr-5 font-semibold sm:pr-6">
                        {x.est.lines.length ? fmt.usd(x.est.totalNet) : "—"}
                        {x.est.missing.length ? (
                          <span className="text-warning block text-[11px] font-normal">
                            Excludes: {x.est.missing.join(", ")}
                          </span>
                        ) : null}
                      </TdNum>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-5 sm:px-6">
            <EmptyState title="No admissions decisions recorded yet">
              When you record an &ldquo;Admitted&rdquo; decision and your scholarship offer in an
              application, the school appears here beside the others. Until then, use the calculator
              below or build a{" "}
              <Link href="/finances" className="link">
                cost scenario
              </Link>
              .
            </EmptyState>
          </div>
        )}
        <p className="t-meta border-border border-t px-5 py-3 sm:px-6">
          Assumes costs stay at the latest reported year for every year and scholarships renew as
          entered. Conditional scholarships can be reduced; check each school&rsquo;s
          conditional-scholarship history on its Costs &amp; Aid tab. Estimates, not guaranteed
          costs; PreLaw Advisor does not rank these options. For year-by-year borrowing and
          repayment, build a{" "}
          <Link href="/finances" className="link">
            financial scenario
          </Link>
          .
        </p>
      </Panel>

      <Panel
        id="outside-awards"
        title="Outside scholarships you won"
        description="Awards you marked as won in Saved scholarships. They are not added to the comparison above, because the terms (one-time, per year, paid to the school) vary by provider. Add them to a cost scenario as grants if they apply."
        action={{ href: "/saved-scholarships", label: "Saved scholarships" }}
      >
        {outsideAwards.length ? (
          <table className="w-full text-sm">
            <caption className="sr-only">Outside scholarships you recorded as awarded</caption>
            <thead>
              <tr>
                <Th>Scholarship</Th>
                <Th className="text-right">Amount you recorded</Th>
              </tr>
            </thead>
            <tbody>
              {outsideAwards.map((a) => (
                <tr key={a.id}>
                  <Td>
                    {a.slug ? (
                      <Link className="link font-semibold" href={`/scholarships/${a.slug}`}>
                        {a.name}
                      </Link>
                    ) : (
                      <span className="font-semibold">Scholarship no longer listed</span>
                    )}
                    {a.provider ? <span className="t-meta block">{a.provider}</span> : null}
                    {a.note ? <span className="t-meta block">{a.note}</span> : null}
                  </Td>
                  <TdNum>
                    {a.amount === null ? (
                      <span className="text-fg-muted">Not entered</span>
                    ) : (
                      fmt.usd(a.amount)
                    )}
                  </TdNum>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <Th scope="row">Total entered</Th>
                <TdNum className="font-bold">{fmt.usd(outsideTotal)}</TdNum>
              </tr>
            </tfoot>
          </table>
        ) : (
          <p className="text-fg-muted text-sm">
            None recorded. When you win an outside scholarship, mark it Awarded in{" "}
            <Link href="/saved-scholarships" className="link">
              Saved scholarships
            </Link>{" "}
            and enter the amount. Find scholarships in the{" "}
            <Link href="/scholarships" className="link">
              Scholarship Finder
            </Link>
            .
          </p>
        )}
      </Panel>

      <Panel
        id="application-costs"
        title="Application costs"
        description="Application fees come from the amounts you entered on each application. LSAC sets the LSAT and Credential Assembly Service fees; they are not stored here."
        action={{ href: "/applications#fees", label: "Application fees by school" }}
      >
        {allApps.length ? (
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3">
              <dt className="text-fg-muted">Paid (amounts you entered)</dt>
              <dd className="num">{fmt.usd(fees.paid)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-fg-muted">Not paid yet (amounts you entered)</dt>
              <dd className="num">{fmt.usd(fees.outstanding)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-fg-muted">Fees waived</dt>
              <dd className="num">{fees.waived}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-fg-muted">Applications with no fee entered</dt>
              <dd className="num">{fees.notEntered}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-fg-muted text-sm">
            No applications yet. Each application record has a fee, paid and waiver field.
          </p>
        )}
        <p className="t-meta mt-3">
          LSAC sets the LSAT, Credential Assembly Service and law school report fees and runs a fee
          waiver program. The{" "}
          <Link href="/lsat-guide#links" className="link">
            LSAT guide
          </Link>{" "}
          lists the CAS and report fees LSAC published, with the date they were read, and links
          LSAC&rsquo;s pages for the rest. Confirm current amounts on LSAC&rsquo;s site.
        </p>
      </Panel>

      <Panel
        id="calculator"
        title="Cost calculator"
        description="Start from one of your schools' published figures, then change any number. Nothing here is saved."
      >
        <CostCalculator schools={schoolOptions} />
      </Panel>
    </div>
  );
}
