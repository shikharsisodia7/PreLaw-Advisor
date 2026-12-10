import { SCALES, greComparisonAvailable } from "@/lib/positioning";
import { DEMOGRAPHICS_MIN_YEAR } from "@/ingest/aba/parse509";
import { loadAdmissions, pickYear, stat509Years, withVerification } from "@/server/school";
import { PercentileBar } from "@/components/data/percentile-bar";
import { SourceCitation } from "@/components/data/source";
import { fmt, Missing, Val } from "@/components/data/value";
import { EmptyState } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { Note, SectionHeading, YearPicker, type TabProps } from "./shared";

export async function AdmissionsTab({ school, sp, ctx }: Readonly<TabProps>) {
  const years = await stat509Years(school.id);
  const year = await pickYear(years, sp.year);
  if (!year) {
    return (
      <EmptyState title="No verified admissions statistics yet">
        The ABA has not published Standard 509 admissions data for this school yet (new and
        provisionally approved schools report after their first entering class).
      </EmptyState>
    );
  }
  const d = await loadAdmissions(school.id, year);
  const src = withVerification(d.all, d.sources);
  const cohorts = [
    { key: "All students", row: d.all },
    { key: "Full-time", row: d.ft },
    { key: "Part-time", row: d.pt },
  ].filter((c) => c.row);
  const gre = d.all
    ? {
        verbal: { p25: d.all.greVerbal25, p50: d.all.greVerbal50, p75: d.all.greVerbal75 },
        quant: { p25: d.all.greQuant25, p50: d.all.greQuant50, p75: d.all.greQuant75 },
      }
    : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <YearPicker
          school={school}
          tab="admissions"
          param="year"
          years={years}
          selected={year}
          label="Entering class"
          format={(y) => `Fall ${y}`}
        />
        {year !== years[0] ? (
          <Badge tone="warning">Historical year — the latest is fall {years[0]}</Badge>
        ) : (
          <Badge tone="success">Latest verified year</Badge>
        )}
      </div>
      {d.pendingReview > 0 ? (
        <p className="border-warning/30 bg-warning-soft text-warning rounded-lg border px-4 py-2 text-sm">
          {d.pendingReview} figure{d.pendingReview === 1 ? "" : "s"} for this year failed an
          automatic consistency check and {d.pendingReview === 1 ? "is" : "are"} awaiting review, so{" "}
          {d.pendingReview === 1 ? "it is" : "they are"} not shown.
        </p>
      ) : null}

      <section aria-labelledby="class-h">
        <SectionHeading id="class-h" source={<SourceCitation source={src} align="right" />}>
          First-year class — fall {year}
        </SectionHeading>
        <div className="border-border bg-surface relative overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[34rem] text-sm">
            <caption className="sr-only">First-year class statistics by enrollment status</caption>
            <thead className="bg-surface-muted text-fg-muted text-left text-xs">
              <tr>
                <th scope="col" className="px-4 py-2.5">
                  Measure
                </th>
                {cohorts.map((c) => (
                  <th key={c.key} scope="col" className="px-4 py-2.5 text-right">
                    {c.key}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {(
                [
                  [
                    "Completed applications",
                    (r) =>
                      r.cohort === "all" ? (
                        <Val value={r.applications} />
                      ) : (
                        <Missing reason="not_applicable" />
                      ),
                  ],
                  [
                    "Offers of admission",
                    (r) =>
                      r.cohort === "all" ? (
                        <Val value={r.offers} />
                      ) : (
                        <Missing reason="not_applicable" />
                      ),
                  ],
                  [
                    "Acceptance rate",
                    (r) =>
                      r.cohort === "all" ? (
                        <Val value={r.acceptanceRate} format={fmt.pct} />
                      ) : (
                        <Missing reason="not_applicable" />
                      ),
                  ],
                  ["First-year enrollment", (r) => <Val value={r.firstYearEnrollment} />],
                  [
                    "LSAT 25th / 50th / 75th",
                    (r) =>
                      r.lsat50 ? (
                        <span className="num">
                          {r.lsat25 ?? "—"} / <strong>{r.lsat50}</strong> / {r.lsat75 ?? "—"}
                        </span>
                      ) : (
                        <Missing reason="not_reported" />
                      ),
                  ],
                  [
                    "UGPA 25th / 50th / 75th",
                    (r) =>
                      r.gpa50 ? (
                        <span className="num">
                          {r.gpa25?.toFixed(2) ?? "—"} / <strong>{r.gpa50.toFixed(2)}</strong> /{" "}
                          {r.gpa75?.toFixed(2) ?? "—"}
                        </span>
                      ) : (
                        <Missing reason="not_reported" />
                      ),
                  ],
                  ["Students with GRE scores", (r) => <Val value={r.greEnrollees} />],
                  [
                    "Students with JD-Next scores",
                    (r) => <Val value={r.jdNextEnrollees} reason="not_reported" />,
                  ],
                ] as [string, (r: NonNullable<typeof d.all>) => React.ReactNode][]
              ).map(([label, render]) => (
                <tr key={label}>
                  <th scope="row" className="text-fg-muted px-4 py-2.5 text-left font-normal">
                    {label}
                  </th>
                  {cohorts.map((c) => (
                    <td key={c.key} className="num px-4 py-2.5 text-right">
                      {render(c.row!)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!d.pt ? (
          <Note>
            No part-time first-year students were reported for fall {year}, so part-time statistics
            are not applicable.
          </Note>
        ) : null}
      </section>

      <section aria-labelledby="pos-h">
        <SectionHeading id="pos-h">Where published numbers fall</SectionHeading>
        <div className="border-border bg-surface grid gap-6 rounded-xl border p-5 md:grid-cols-2">
          <PercentileBar
            label="LSAT"
            p={{
              p25: d.all?.lsat25 ?? null,
              p50: d.all?.lsat50 ?? null,
              p75: d.all?.lsat75 ?? null,
            }}
            userValue={ctx?.lsat ?? null}
            scale={SCALES.lsat}
            userLabel="Your highest LSAT"
          />
          <PercentileBar
            label="Undergraduate GPA"
            p={{ p25: d.all?.gpa25 ?? null, p50: d.all?.gpa50 ?? null, p75: d.all?.gpa75 ?? null }}
            userValue={ctx?.gpa ?? null}
            scale={SCALES.gpa}
            format={(n) => n.toFixed(2)}
            userLabel={ctx?.gpaIsCas ? "Your CAS GPA" : "Your GPA"}
          />
        </div>
        {gre && greComparisonAvailable(gre) ? (
          <div className="border-border bg-surface mt-4 grid gap-6 rounded-xl border p-5 md:grid-cols-2">
            <PercentileBar
              label="GRE Verbal"
              p={gre.verbal}
              userValue={ctx?.gre?.greVerbal ?? null}
              scale={{ min: 140, max: 170 }}
            />
            <PercentileBar
              label="GRE Quantitative"
              p={gre.quant}
              userValue={ctx?.gre?.greQuant ?? null}
              scale={{ min: 140, max: 170 }}
            />
          </div>
        ) : (
          <Note>
            The school did not publish full GRE percentiles for this class, so a GRE comparison is
            not shown. PreLaw Advisor does not convert GRE scores into LSAT equivalents.
          </Note>
        )}
        <Note>
          These are descriptive statistics about students who enrolled in fall {year}. Being above
          or below a published percentile does not determine an admissions decision.
        </Note>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="enr-h">
          <SectionHeading
            id="enr-h"
            source={
              <SourceCitation source={withVerification(d.enrollment, d.sources)} align="right" />
            }
          >
            J.D. enrollment
          </SectionHeading>
          {d.enrollment ? (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {(
                [
                  ["Total J.D. students", d.enrollment.totalJd],
                  ["1L", d.enrollment.jd1],
                  ["2L", d.enrollment.jd2],
                  ["3L", d.enrollment.jd3],
                  ["4L", d.enrollment.jd4],
                  ["J.D. degrees awarded", d.enrollment.jdDegreesAwarded],
                ] as [string, number | null][]
              ).map(([k, v]) => (
                <div key={k} className="border-border bg-surface rounded-lg border px-3 py-2">
                  <dt className="text-fg-muted text-xs">{k}</dt>
                  <dd className="num font-semibold">
                    <Val value={v} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <Missing reason="not_published" />
          )}
        </section>
        <section aria-labelledby="attr-h">
          <SectionHeading id="attr-h">Attrition &amp; transfers</SectionHeading>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {(() => {
              const jd1 = d.attrition.find((a) => a.jdLevel === "jd1");
              const ul = d.attrition.find((a) => a.jdLevel === "upper_level");
              return (
                [
                  [
                    "1L academic attrition",
                    jd1 ? <Val value={jd1.academicPct} format={fmt.pct} /> : <Missing />,
                  ],
                  [
                    "1L other attrition",
                    jd1 ? <Val value={jd1.otherPct} format={fmt.pct} /> : <Missing />,
                  ],
                  [
                    "Upper-level academic attrition",
                    ul ? <Val value={ul.academicPct} format={fmt.pct} /> : <Missing />,
                  ],
                  ["Transfers in", <Val key="ti" value={d.transfers?.transfersIn ?? null} />],
                  ["1L transfers out", <Val key="to" value={d.transfers?.transfersOut ?? null} />],
                  [
                    "Transfer GPA median",
                    <Val
                      key="tg"
                      value={d.transfers?.transferGpa50 ?? null}
                      format={fmt.gpa}
                      reason="not_reported"
                    />,
                  ],
                ] as [string, React.ReactNode][]
              ).map(([k, v]) => (
                <div key={k} className="border-border bg-surface rounded-lg border px-3 py-2">
                  <dt className="text-fg-muted text-xs">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ));
            })()}
          </dl>
          <Note>
            Transfer GPA percentiles are only published when a school admits 12 or more transfer
            students.
          </Note>
        </section>
      </div>

      <section aria-labelledby="demo-h">
        <SectionHeading
          id="demo-h"
          source={
            <SourceCitation
              source={withVerification(d.demographics[0] ?? null, d.sources)}
              align="right"
            />
          }
        >
          J.D. students by race, ethnicity and gender ({year} ABA report)
        </SectionHeading>
        {d.demographics.length ? (
          <DemographicsTable rows={d.demographics} />
        ) : (
          <p className="text-fg-muted text-sm">
            {year < DEMOGRAPHICS_MIN_YEAR
              ? `PreLaw Advisor imports this breakdown from the ${DEMOGRAPHICS_MIN_YEAR} report onward; earlier ABA files use different gender categories.`
              : "Not reported for this year."}
          </p>
        )}
        <Note>
          Counts are all J.D. students as reported in the school&rsquo;s Standard 509 report, using
          the ABA&rsquo;s own categories. Gender columns add the ABA&rsquo;s 1L&ndash;4L counts; the
          share column is PreLaw Advisor&rsquo;s arithmetic (group ÷ all J.D. students).
        </Note>
      </section>
    </div>
  );
}

const GROUP_LABELS: Record<string, string> = {
  hispanic: "Hispanic of any race",
  american_indian: "American Indian or Alaska Native",
  asian: "Asian",
  black: "Black or African American",
  native_hawaiian: "Native Hawaiian or Other Pacific Islander",
  multiracial: "Two or more races",
  people_of_color: "Total people of color",
  white: "White",
  nonresident: "Nonresident",
  unknown: "Race and ethnicity unknown",
  total: "All J.D. students",
};

function DemographicsTable({
  rows,
}: Readonly<{
  rows: {
    group: string;
    total: number | null;
    men: number | null;
    women: number | null;
    anotherGender: number | null;
    genderNotReported: number | null;
    jdDegreesAwarded: number | null;
  }[];
}>) {
  const all = rows.find((r) => r.group === "total")?.total ?? null;
  const share = (n: number | null) => (n === null || !all ? <Missing /> : fmt.pct((n / all) * 100));
  return (
    <div className="border-border overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[640px] text-sm">
        <caption className="sr-only">J.D. enrollment by race, ethnicity and gender</caption>
        <thead className="bg-surface-muted text-left">
          <tr>
            <th scope="col" className="px-3 py-2">
              Group
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Students
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Share
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Men
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Women
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Another gender identity
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Gender not reported
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              J.D. degrees awarded
            </th>
          </tr>
        </thead>
        <tbody className="divide-border divide-y">
          {rows.map((r) => (
            <tr
              key={r.group}
              className={
                r.group === "total" || r.group === "people_of_color" ? "font-semibold" : ""
              }
            >
              <th scope="row" className="px-3 py-2 text-left font-normal">
                {GROUP_LABELS[r.group] ?? r.group}
              </th>
              <td className="num px-3 py-2 text-right">
                <Val value={r.total} />
              </td>
              <td className="num px-3 py-2 text-right">
                {r.group === "total" ? "100%" : share(r.total)}
              </td>
              <td className="num px-3 py-2 text-right">
                <Val value={r.men} />
              </td>
              <td className="num px-3 py-2 text-right">
                <Val value={r.women} />
              </td>
              <td className="num px-3 py-2 text-right">
                <Val value={r.anotherGender} />
              </td>
              <td className="num px-3 py-2 text-right">
                <Val value={r.genderNotReported} />
              </td>
              <td className="num px-3 py-2 text-right">
                <Val value={r.jdDegreesAwarded} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
