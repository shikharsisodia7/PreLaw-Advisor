import { barYears, loadBar, pickYear, withVerification } from "@/server/school";
import { ScrollRegion } from "@/components/ui/table";
import { SourceCitation } from "@/components/data/source";
import { fmt, Val } from "@/components/data/value";
import { StatTile } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { Note, SectionHeading, YearPicker, type TabProps } from "./shared";

/** A pass-rate difference in percentage points, with a plus sign when positive. */
function signedPoints(diff: number): string {
  const sign = diff > 0 ? "+" : "";
  return `${sign}${diff.toFixed(2)} pts`;
}

export async function BarTab({ school, sp }: Readonly<TabProps>) {
  const years = await barYears(school.id);
  const year = pickYear(years, sp.barYear);
  if (!year)
    return (
      <EmptyState title="No verified bar-passage data yet">
        The ABA has not published bar-passage outcomes for this school yet.
      </EmptyState>
    );
  const d = await loadBar(school.id, year);
  const f = d.first;
  const u = d.ultimate;
  const firstHistory = d.history.filter((h) => h.kind === "first_time");

  return (
    <div className="space-y-8">
      <YearPicker
        school={school}
        tab="bar"
        param="barYear"
        years={years}
        selected={year}
        label="ABA report year"
      />
      <section aria-labelledby="ft-h">
        <SectionHeading
          id="ft-h"
          source={<SourceCitation source={withVerification(f, d.sources)} align="right" />}
        >
          First-time bar passage{f ? ` — ${f.graduationYear} graduates` : ""}
        </SectionHeading>
        {f ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile
                label="School pass rate"
                value={<Val value={f.passPct} format={fmt.pct} />}
              />
              <StatTile
                label="Weighted jurisdiction rate"
                value={<Val value={f.weightedJurisdictionPct} format={fmt.pct} />}
              />
              <StatTile
                label="Difference"
                value={
                  f.differencePct !== null ? signedPoints(f.differencePct) : <Val value={null} />
                }
              />
              <StatTile
                label="First-time takers"
                value={<Val value={f.takers} />}
                sub={f.passers !== null ? `${fmt.int(f.passers)} passed` : undefined}
              />
            </div>
            <Note>
              The weighted jurisdiction rate is the average first-time pass rate in the
              jurisdictions where this school&rsquo;s graduates tested, weighted by the number of
              takers. It gives context for the school&rsquo;s own rate.
            </Note>
            {d.jurisdictions.length ? (
              <ScrollRegion
                labelledBy="ft-h"
                className="border-border bg-surface relative mt-4 overflow-x-auto rounded-xl border"
              >
                <table className="w-full min-w-[32rem] text-sm">
                  <caption className="sr-only">First-time results by jurisdiction</caption>
                  <thead className="bg-surface-muted text-fg-muted text-left text-xs">
                    <tr>
                      <th scope="col" className="px-4 py-2.5">
                        Jurisdiction
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right">
                        Takers
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right">
                        Passers
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right">
                        School %
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right">
                        Jurisdiction %
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-right">
                        Difference
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-border divide-y">
                    {d.jurisdictions.map((j) => (
                      <tr key={j.id}>
                        <th scope="row" className="px-4 py-2.5 text-left font-normal">
                          {j.jurisdiction}
                        </th>
                        <td className="num px-3 py-2.5 text-right">
                          <Val value={j.takers} />
                        </td>
                        <td className="num px-3 py-2.5 text-right">
                          <Val value={j.passers} />
                        </td>
                        <td className="num px-3 py-2.5 text-right">
                          <Val value={j.passPct} format={fmt.pct} />
                        </td>
                        <td className="num px-3 py-2.5 text-right">
                          <Val value={j.jurisdictionPct} format={fmt.pct} />
                        </td>
                        <td className="num px-4 py-2.5 text-right">
                          <Val
                            value={j.differencePct}
                            format={(n) => `${n > 0 ? "+" : ""}${n.toFixed(2)}`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollRegion>
            ) : null}
          </>
        ) : (
          <p className="text-fg-muted text-sm italic">Not published for this report year.</p>
        )}
      </section>

      <section aria-labelledby="ult-h">
        <SectionHeading
          id="ult-h"
          source={<SourceCitation source={withVerification(u, d.sources)} align="right" />}
        >
          Ultimate bar passage{u ? ` — ${u.graduationYear} graduates` : ""}
        </SectionHeading>
        {u ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile
                label="Ultimate pass rate"
                value={<Val value={u.passPct} format={fmt.pct} />}
                sub={u.measurementPeriod ?? undefined}
              />
              <StatTile label="Graduates" value={<Val value={u.graduates} />} />
              <StatTile label="Takers" value={<Val value={u.takers} />} />
              <StatTile label="Passers" value={<Val value={u.passers} />} />
            </div>
            <Note>
              Ultimate passage counts graduates who passed any bar exam within two years of
              graduating. It is a different measure from first-time passage and covers an earlier
              graduating class.
            </Note>
          </>
        ) : (
          <p className="text-fg-muted text-sm italic">Not published for this report year.</p>
        )}
      </section>

      {firstHistory.length > 1 ? (
        <section aria-labelledby="hist-h">
          <SectionHeading id="hist-h">First-time passage history</SectionHeading>
          <ScrollRegion
            labelledBy="hist-h"
            className="border-border bg-surface relative overflow-x-auto rounded-xl border"
          >
            <table className="w-full min-w-[26rem] text-sm">
              <caption className="sr-only">First-time pass rate by graduating class</caption>
              <thead className="bg-surface-muted text-fg-muted text-left text-xs">
                <tr>
                  <th scope="col" className="px-4 py-2.5">
                    Graduating class
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    School
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Jurisdictions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {firstHistory
                  .slice()
                  .reverse()
                  .map((h) => (
                    <tr key={h.reportYear}>
                      <th scope="row" className="px-4 py-2.5 text-left font-normal">
                        {h.graduationYear}
                      </th>
                      <td className="num px-3 py-2.5 text-right">
                        <Val value={h.passPct} format={fmt.pct} />
                      </td>
                      <td className="num px-4 py-2.5 text-right">
                        <Val value={h.jurisdictionPct} format={fmt.pct} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </ScrollRegion>
        </section>
      ) : null}
    </div>
  );
}
