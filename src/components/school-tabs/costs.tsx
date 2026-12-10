import Link from "next/link";
import { estimateCost } from "@/lib/costs";
import { humanize } from "@/lib/status";
import { loadCosts, pickYear, stat509Years, withVerification } from "@/server/school";
import { SourceCitation } from "@/components/data/source";
import { fmt, Missing, Val } from "@/components/data/value";
import { EmptyState } from "@/components/ui/states";
import { ScholarshipResources } from "@/components/data/scholarship-resources";
import { Note, SectionHeading, YearPicker, type TabProps } from "./shared";

export async function CostsTab({ school, sp, signedIn }: Readonly<TabProps>) {
  const years = await stat509Years(school.id);
  const year = await pickYear(years, sp.year);
  if (!year)
    return (
      <EmptyState title="No verified cost data yet">
        The school&rsquo;s ABA cost disclosures have not been published or verified.
      </EmptyState>
    );
  const d = await loadCosts(school.id, year);
  const t = (track: string, residency: string, basis: string) =>
    d.tuition.find((x) => x.track === track && x.residency === residency && x.basis === basis) ??
    null;
  const offCampus = d.coa.find((c) => c.component === "living_off_campus") ?? null;
  const ftRes = t("full_time", "resident", "annual");
  const estimate = ftRes
    ? estimateCost({
        tuition: ftRes.tuition,
        fees: ftRes.fees,
        livingExpenses: offCampus?.amount ?? null,
        livingLabel: "Living expenses (off campus, school estimate)",
      })
    : null;
  const tuitionSource = withVerification(d.tuition[0], d.sources);
  const grantsAll = d.grants.find((g) => g.cohort === "all") ?? null;
  const grantsFt = d.grants.find((g) => g.cohort === "full_time") ?? null;
  const grantsPt = d.grants.find((g) => g.cohort === "part_time") ?? null;

  const tuitionRows: [string, ReturnType<typeof t>][] = [
    ["Full-time · resident", t("full_time", "resident", "annual")],
    ["Full-time · nonresident", t("full_time", "nonresident", "annual")],
    ["Part-time · resident", t("part_time", "resident", "annual")],
    ["Part-time · nonresident", t("part_time", "nonresident", "annual")],
    ["Full-time · per credit (resident)", t("full_time", "resident", "per_credit")],
    ["Part-time · per credit (resident)", t("part_time", "resident", "per_credit")],
  ];
  const shown = tuitionRows.filter(([, r]) => r);

  return (
    <div className="space-y-8">
      <YearPicker
        school={school}
        tab="costs"
        param="year"
        years={years}
        selected={year}
        label="Academic year"
        format={(y) => `${y}–${Number(y) + 1}`}
      />

      <section aria-labelledby="tuition-h">
        <SectionHeading
          id="tuition-h"
          source={<SourceCitation source={tuitionSource} align="right" />}
        >
          Tuition &amp; mandatory fees — {d.academicYear}
        </SectionHeading>
        {shown.length ? (
          <div className="border-border bg-surface relative overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[28rem] text-sm">
              <caption className="sr-only">Tuition and fees by program and residency</caption>
              <thead className="bg-surface-muted text-fg-muted text-left text-xs">
                <tr>
                  <th scope="col" className="px-4 py-2.5">
                    Program
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Tuition
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Fees
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {shown.map(([label, r]) => (
                  <tr key={label}>
                    <th scope="row" className="px-4 py-2.5 text-left font-normal">
                      {label}
                    </th>
                    <td className="num px-4 py-2.5 text-right">
                      <Val value={r!.tuition} format={fmt.usd} />
                    </td>
                    <td className="num px-4 py-2.5 text-right">
                      <Val value={r!.fees} format={fmt.usd} reason="not_reported" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Missing reason="not_published" />
        )}
        {ftRes?.tuitionGuarantee ? (
          <Note>The school reports a tuition guarantee program.</Note>
        ) : null}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="living-h">
          <SectionHeading
            id="living-h"
            source={<SourceCitation source={withVerification(d.coa[0], d.sources)} align="right" />}
          >
            Living expenses (school estimates)
          </SectionHeading>
          {d.coa.length ? (
            <ul className="divide-border border-border bg-surface divide-y rounded-xl border text-sm">
              {d.coa.map((c) => (
                <li key={c.id} className="flex justify-between px-4 py-2.5">
                  <span>{c.label}</span>
                  <span className="num font-medium">
                    <Val value={c.amount} format={fmt.usd} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Missing reason="not_published" />
          )}
          <Note>
            Annual estimates for single students, as reported by the school. Books, transportation
            and insurance are not itemized in ABA disclosures.
          </Note>
        </section>

        <section aria-labelledby="estimate-h">
          <SectionHeading id="estimate-h">Estimated annual cost (calculation)</SectionHeading>
          {estimate ? (
            <div className="border-border bg-surface rounded-xl border p-4 text-sm">
              <ul className="space-y-1.5">
                {estimate.lines.map((l) => (
                  <li key={l.label} className="flex justify-between gap-3">
                    <span className="text-fg-muted">{l.label}</span>
                    <span className="num">{fmt.usd(l.amount)}</span>
                  </li>
                ))}
              </ul>
              <div className="border-border mt-3 flex justify-between border-t pt-3 font-semibold">
                <span>PreLaw Advisor total</span>
                <span className="num">{fmt.usd(estimate.annualGross)}</span>
              </div>
              {estimate.missing.length ? (
                <p className="text-warning mt-2 text-xs">
                  Not included (not published): {estimate.missing.join(", ")}.
                </p>
              ) : null}
              <p className="text-fg-muted mt-3 text-xs">
                Sum of the school-published figures above. It is not the school&rsquo;s official
                cost of attendance and assumes no scholarship.
              </p>
              <Link
                href={signedIn ? "/costs" : "/sign-in?next=/costs"}
                className="text-primary mt-3 inline-block text-sm font-medium hover:underline"
              >
                Model costs with your own scholarship offers →
              </Link>
            </div>
          ) : (
            <Missing reason="not_published" />
          )}
        </section>
      </div>

      <section aria-labelledby="grants-h">
        <SectionHeading
          id="grants-h"
          source={<SourceCitation source={withVerification(grantsAll, d.sources)} align="right" />}
        >
          Grants &amp; scholarships ({year}–{year + 1} students)
        </SectionHeading>
        {grantsAll ? (
          <div className="border-border bg-surface relative overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[36rem] text-sm">
              <caption className="sr-only">Grant recipients and amounts</caption>
              <thead className="bg-surface-muted text-fg-muted text-left text-xs">
                <tr>
                  <th scope="col" className="px-4 py-2.5">
                    Measure
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    All
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Full-time
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Part-time
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {(
                  [
                    ["Total students", (g) => <Val value={g.totalStudents} />],
                    ["Receiving grants", (g) => <Val value={g.receivingGrants} />],
                    [
                      "% receiving grants",
                      (g) => (
                        <Val value={g.receivingGrantsPct} format={fmt.pct} reason="not_reported" />
                      ),
                    ],
                    ["Less than half tuition", (g) => <Val value={g.lessThanHalf} />],
                    ["Half to full tuition", (g) => <Val value={g.halfToFull} />],
                    ["Full tuition", (g) => <Val value={g.fullTuition} />],
                    ["More than full tuition", (g) => <Val value={g.moreThanFull} />],
                    [
                      "25th percentile grant",
                      (g) => (
                        <Val
                          value={g.grant25}
                          format={fmt.usd}
                          reason={g.cohort === "all" ? "not_applicable" : "not_reported"}
                        />
                      ),
                    ],
                    [
                      "Median grant",
                      (g) => (
                        <Val
                          value={g.grant50}
                          format={fmt.usd}
                          reason={g.cohort === "all" ? "not_applicable" : "not_reported"}
                        />
                      ),
                    ],
                    [
                      "75th percentile grant",
                      (g) => (
                        <Val
                          value={g.grant75}
                          format={fmt.usd}
                          reason={g.cohort === "all" ? "not_applicable" : "not_reported"}
                        />
                      ),
                    ],
                  ] as [string, (g: NonNullable<typeof grantsAll>) => React.ReactNode][]
                ).map(([label, render]) => (
                  <tr key={label}>
                    <th scope="row" className="text-fg-muted px-4 py-2.5 text-left font-normal">
                      {label}
                    </th>
                    <td className="num px-4 py-2.5 text-right">{render(grantsAll)}</td>
                    <td className="num px-4 py-2.5 text-right">
                      {grantsFt ? render(grantsFt) : <Missing reason="not_applicable" />}
                    </td>
                    <td className="num px-4 py-2.5 text-right">
                      {grantsPt ? render(grantsPt) : <Missing reason="not_applicable" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Missing reason="not_published" />
        )}
        <Note>
          The ABA publishes grant percentiles by full-time/part-time status only. These describe
          past awards; they do not indicate what any applicant will receive.
        </Note>
      </section>

      <section aria-labelledby="cond-h">
        <SectionHeading
          id="cond-h"
          source={
            <SourceCitation source={withVerification(d.conditional[0], d.sources)} align="right" />
          }
        >
          Conditional scholarships
        </SectionHeading>
        {d.conditional.length ? (
          <>
            <p className="mb-2 text-sm">
              {d.conditional[0]!.offersConditionalScholarships === null
                ? "The report does not state whether conditional scholarships are offered."
                : d.conditional[0]!.offersConditionalScholarships
                  ? "The school reports offering conditional scholarships (awards that can be reduced or eliminated, e.g. for grades)."
                  : "The school reports that it does not offer conditional scholarships."}
            </p>
            <ul className="divide-border border-border bg-surface divide-y rounded-xl border text-sm">
              {d.conditional.map((c) => (
                <li key={c.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
                  <span>Entering {c.academicYear}</span>
                  <span className="num">
                    <Val value={c.studentsReceiving} /> received ·{" "}
                    <Val value={c.reducedOrEliminated} /> reduced or eliminated
                    {c.studentsReceiving && c.reducedOrEliminated !== null ? (
                      <span className="text-fg-muted">
                        {" "}
                        (
                        {fmt.pct(
                          ((c.studentsReceiving - c.reducedOrEliminated) / c.studentsReceiving) *
                            100,
                        )}{" "}
                        kept in full)
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Missing reason="not_published" />
        )}
      </section>
      <p className="text-fg-muted text-xs">
        Figures are {humanize("school_reported")} to the ABA under Standard 509. &ldquo;Kept in
        full&rdquo; is PreLaw Advisor&rsquo;s arithmetic from the two published counts.
      </p>
      <ScholarshipResources />
    </div>
  );
}
