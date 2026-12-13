import { employmentYears, loadEmployment, pickYear, withVerification } from "@/server/school";
import { ScrollRegion } from "@/components/ui/table";
import { InfoTip, SourceCitation } from "@/components/data/source";
import { fmt, share, Val } from "@/components/data/value";
import { EmptyState } from "@/components/ui/states";
import { Note, SectionHeading, YearPicker, type TabProps } from "./shared";

/**
 * Plain-language definitions paraphrased from the ABA Employment Questionnaire instructions
 * (linked below). Categories are shown exactly as the ABA reports them; none are merged.
 */
const DEFINITIONS: Record<string, string> = {
  bar_passage_required:
    "A position that requires the graduate to pass a bar exam and be licensed to practice law (for example, an associate at a law firm).",
  jd_advantage:
    "A position for which the employer sought someone with a J.D., or for which the J.D. gave a demonstrable advantage, but which does not require bar passage or a law license.",
  law_school_funded:
    "A position funded by the law school or its university (reported as a separate category in the 2024 questionnaire).",
  professional_position:
    "A position that requires professional skills or training but for which a J.D. is neither required nor a demonstrable advantage.",
  other_position: "Any other position (sometimes called non-professional).",
  undeterminable: "Employed, but the school could not determine the position type.",
  enrolled_graduate_studies: "Pursuing a graduate degree full time.",
  start_date_deferred: "Has accepted a job whose start date falls after the measurement date.",
  unemployed_not_seeking: "Not employed and not seeking employment.",
  unemployed_seeking: "Not employed and actively seeking employment.",
  status_unknown: "The school could not determine the graduate's employment status.",
};

const EQ_INSTRUCTIONS =
  "https://backend.abarequireddisclosures.org/api/EmploymentOutcomes/DownloadEQInstructions";

export async function OutcomesTab({ school, sp }: Readonly<TabProps>) {
  const years = await employmentYears(school.id);
  const year = pickYear(years, sp.empYear);
  if (!year)
    return (
      <EmptyState title="No verified employment outcomes yet">
        The ABA has not published employment data for this school yet.
      </EmptyState>
    );
  const d = await loadEmployment(school.id, year);
  if (!d) return <EmptyState title="Employment data unavailable" />;
  const total = d.report.totalGraduates;
  const by = (dim: string) => d.outcomes.filter((o) => o.dimension === dim);
  const src = withVerification(d.report, d.sources);

  const table = (dim: string, caption: string, withTerm: boolean) => {
    const rows = by(dim);
    if (!rows.length)
      return <p className="text-fg-muted text-sm italic">Not reported for this class.</p>;
    return (
      <ScrollRegion
        label={caption}
        className="border-border bg-surface relative overflow-x-auto rounded-xl border"
      >
        <table className="w-full min-w-[36rem] text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface-muted text-fg-muted text-left text-xs">
            <tr>
              <th scope="col" className="px-4 py-2.5">
                Category
              </th>
              {withTerm ? (
                <>
                  <th scope="col" className="px-3 py-2.5 text-right" title="Full-time, long-term">
                    FT·LT
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right" title="Full-time, short-term">
                    FT·ST
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right" title="Part-time, long-term">
                    PT·LT
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right" title="Part-time, short-term">
                    PT·ST
                  </th>
                </>
              ) : null}
              <th scope="col" className="px-3 py-2.5 text-right">
                Total
              </th>
              <th scope="col" className="px-4 py-2.5 text-right">
                % of graduates
              </th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {rows.map((o) => (
              <tr key={o.category}>
                <th scope="row" className="px-4 py-2.5 text-left font-normal">
                  <span className="inline-flex items-center gap-1.5">
                    {o.label}
                    {DEFINITIONS[o.category] ? (
                      <InfoTip label={o.label}>{DEFINITIONS[o.category]}</InfoTip>
                    ) : null}
                  </span>
                </th>
                {withTerm ? (
                  <>
                    <td className="num px-3 py-2.5 text-right">
                      <Val value={o.ftLt} />
                    </td>
                    <td className="num px-3 py-2.5 text-right">
                      <Val value={o.ftSt} />
                    </td>
                    <td className="num px-3 py-2.5 text-right">
                      <Val value={o.ptLt} />
                    </td>
                    <td className="num px-3 py-2.5 text-right">
                      <Val value={o.ptSt} />
                    </td>
                  </>
                ) : null}
                <td className="num px-3 py-2.5 text-right font-semibold">
                  <Val value={o.total} />
                </td>
                <td className="num text-fg-muted px-4 py-2.5 text-right">
                  <Val value={share(o.total, total)} format={fmt.pct} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollRegion>
    );
  };

  return (
    <div className="space-y-8">
      <YearPicker
        school={school}
        tab="outcomes"
        param="empYear"
        years={years}
        selected={year}
        label="Graduating class"
        format={(y) => `Class of ${y}`}
      />
      <section aria-labelledby="status-h">
        <SectionHeading id="status-h" source={<SourceCitation source={src} align="right" />}>
          Employment status — class of {d.report.graduationYear}
        </SectionHeading>
        <p className="text-fg-muted mb-3 text-sm">
          {total !== null ? `${fmt.int(total)} graduates.` : ""} Status is measured about ten months
          after graduation. Full-time means 35+ hours per week; long-term means expected to last at
          least a year.
        </p>
        {table("status", "Employment status by position type", true)}
      </section>
      <section aria-labelledby="type-h">
        <SectionHeading id="type-h">Employer type</SectionHeading>
        {table("employer_type", "Employment by employer type", true)}
      </section>
      <section aria-labelledby="firm-h">
        <SectionHeading id="firm-h">Law firm size</SectionHeading>
        {table("firm_size", "Law firm employment by firm size", true)}
      </section>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section aria-labelledby="funded-h">
          <SectionHeading id="funded-h">School-funded positions</SectionHeading>
          {table("funded", "Positions funded by the law school", false)}
        </section>
        <section aria-labelledby="loc-h">
          <SectionHeading id="loc-h">Where graduates work</SectionHeading>
          {by("location").length ? (
            <ul className="divide-border border-border bg-surface divide-y rounded-xl border text-sm">
              {by("location").map((o) => (
                <li key={o.category} className="flex justify-between px-4 py-2.5">
                  <span>{o.label}</span>
                  <span className="num font-medium">
                    <Val value={o.total} />
                  </span>
                </li>
              ))}
              <li className="flex justify-between px-4 py-2.5">
                <span>Foreign countries</span>
                <span className="num font-medium">
                  <Val value={d.report.employedInForeignCountries} />
                </span>
              </li>
            </ul>
          ) : (
            <p className="text-fg-muted text-sm italic">Not reported.</p>
          )}
          <Note>The ABA publishes only the three states with the most employed graduates.</Note>
        </section>
      </div>
      <Note>
        Categories and counts are exactly as reported to the ABA; percentages are PreLaw
        Advisor&rsquo;s arithmetic (count ÷ total graduates). Definitions are paraphrased from the{" "}
        <a className="link" href={EQ_INSTRUCTIONS} target="_blank" rel="noopener noreferrer">
          ABA Employment Questionnaire instructions
        </a>
        .
      </Note>
    </div>
  );
}
