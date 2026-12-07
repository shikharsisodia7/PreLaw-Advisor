import type { Metadata } from "next";
import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { admissionsDecisions, applications, lawSchools, userScholarshipOffers } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { estimateCost } from "@/lib/costs";
import { requireUser } from "@/lib/session";
import { latestCosts } from "@/server/costs";
import { fmt } from "@/components/data/value";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { CostCalculator } from "@/components/workspace/cost-calculator";

export const metadata: Metadata = { title: "Costs & offers" };
export const dynamic = "force-dynamic";

export default async function CostsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/costs");
  const residency = sp.residency === "resident" ? "resident" : "nonresident";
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
      .select({ lawSchoolId: applications.lawSchoolId, name: lawSchools.name })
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
  const costs = await latestCosts([
    ...new Set([...admitted.map((a) => a.lawSchoolId), ...allApps.map((a) => a.lawSchoolId)]),
  ]);
  const n = (v: string | null | undefined) => (v === null || v === undefined ? null : Number(v));

  const comparisons = admitted.map((a) => {
    const c = costs.get(a.lawSchoolId);
    const myOffers = offers.filter((o) => o.applicationId === a.appId);
    const annualScholarship = myOffers.reduce((s, o) => s + o.annualAmount, 0);
    const years = 3;
    const tuition = residency === "resident" ? n(c?.ft_res) : (n(c?.ft_nr) ?? n(c?.ft_res));
    const fees =
      residency === "resident" ? n(c?.ft_res_fees) : (n(c?.ft_nr_fees) ?? n(c?.ft_res_fees));
    const est = estimateCost({
      tuition,
      fees,
      livingExpenses: n(c?.living_off),
      livingLabel: "Living (off campus, school estimate)",
      annualScholarship,
      years,
    });
    return { ...a, c, myOffers, est, conditional: myOffers.some((o) => o.isConditional) };
  });

  const schoolOptions = [...new Map(allApps.map((a) => [a.lawSchoolId, a])).values()].map((a) => {
    const c = costs.get(a.lawSchoolId);
    return {
      id: a.lawSchoolId,
      name: a.name,
      academicYear: c?.academic_year ?? null,
      resident: n(c?.ft_res),
      residentFees: n(c?.ft_res_fees),
      nonresident: n(c?.ft_nr),
      nonresidentFees: n(c?.ft_nr_fees),
      living: n(c?.living_off),
    };
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="t-h2">Costs &amp; scholarship offers</h1>
        <p className="text-fg-muted mt-1 text-sm">
          Tuition, fees and living estimates are school-reported (ABA Standard 509, latest verified
          year). Totals are PreLaw Advisor calculations. No scholarship is assumed until you record
          an actual offer.
        </p>
        <p className="mt-2 text-sm">
          To model borrowing, repayment and year-by-year costs, build a{" "}
          <Link href="/finances" className="link">
            financial scenario
          </Link>
          .
        </p>
      </header>

      <Card>
        <CardHeader
          title="Admitted-school comparison"
          description="Three-year estimate using full-time tuition and each school's off-campus living estimate."
          action={
            <nav aria-label="Residency" className="flex gap-1 text-sm">
              {(["nonresident", "resident"] as const).map((r) => (
                <Link
                  key={r}
                  href={`/costs?residency=${r}`}
                  aria-current={residency === r ? "true" : undefined}
                  className="border-border aria-[current=true]:bg-primary-soft aria-[current=true]:text-primary-strong rounded-md border px-3 py-1"
                >
                  {r === "resident" ? "In-state tuition" : "Out-of-state tuition"}
                </Link>
              ))}
            </nav>
          }
        />
        {comparisons.length ? (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <caption className="sr-only">Estimated costs at schools that admitted you</caption>
              <thead className="text-fg-muted text-left text-xs">
                <tr className="border-border border-b">
                  <th scope="col" className="py-2 pr-3">
                    School
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Tuition + fees / yr
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Living / yr
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Your scholarship / yr
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Net / yr
                  </th>
                  <th scope="col" className="py-2 pl-3 text-right">
                    Net, 3 years
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {comparisons.map((x) => {
                  const tf = x.est.lines
                    .filter((l) => l.label === "Tuition" || l.label === "Mandatory fees")
                    .reduce((s, l) => s + l.amount, 0);
                  const living =
                    x.est.lines.find((l) => l.label.startsWith("Living"))?.amount ?? null;
                  return (
                    <tr key={x.appId}>
                      <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                        <Link
                          href={`/applications/${x.appId}`}
                          className="font-semibold hover:underline"
                        >
                          {x.name}
                        </Link>
                        <div className="text-fg-muted text-xs">
                          {x.c?.academic_year
                            ? `${x.c.academic_year} figures`
                            : "No verified cost data"}
                          {x.conditional ? " · includes a conditional award" : ""}
                        </div>
                      </th>
                      <td className="num px-3 py-2.5 text-right">{tf ? fmt.usd(tf) : "—"}</td>
                      <td className="num px-3 py-2.5 text-right">
                        {living !== null ? fmt.usd(living) : "—"}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {x.myOffers.length ? (
                          fmt.usd(x.est.annualScholarship)
                        ) : (
                          <span className="text-fg-muted">None recorded</span>
                        )}
                      </td>
                      <td className="num px-3 py-2.5 text-right font-semibold">
                        {x.est.lines.length ? fmt.usd(x.est.annualNet) : "—"}
                      </td>
                      <td className="num py-2.5 pl-3 text-right font-semibold">
                        {x.est.lines.length ? fmt.usd(x.est.totalNet) : "—"}
                        {x.est.missing.length ? (
                          <div className="text-warning text-[11px] font-normal">
                            Excludes: {x.est.missing.join(", ")}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-fg-muted mt-3 text-xs">
              Assumes costs stay at the latest reported year for all three years and scholarships
              renew as entered. Conditional scholarships can be reduced — check each school&rsquo;s
              conditional-scholarship history on its Costs &amp; Aid tab. PreLaw Advisor does not
              rank these options.
            </p>
          </div>
        ) : (
          <EmptyState title="No admissions decisions recorded yet">
            When you record an “Admitted” decision and your scholarship offer in an application
            workspace, schools appear here side by side.
          </EmptyState>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Cost calculator"
          description="Pick one of your schools to start from its published figures, or type your own numbers."
        />
        <CostCalculator schools={schoolOptions} />
      </Card>
    </div>
  );
}
