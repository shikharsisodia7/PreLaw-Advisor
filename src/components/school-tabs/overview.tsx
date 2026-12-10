import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { formatDateOnly } from "@/lib/deadlines";
import { SCALES } from "@/lib/positioning";
import { loadIdentity, sourcesFor } from "@/server/school";
import { PercentileBar } from "@/components/data/percentile-bar";
import { Sparkline, type Point } from "@/components/data/sparkline";
import { SourceCitation } from "@/components/data/source";
import { Missing } from "@/components/data/value";
import { accreditationText } from "@/components/schools/accreditation-badge";
import { KeyValue, Note, SectionHeading, type TabProps } from "./shared";

type DirRow = {
  stats_year: number | null;
  lsat_25: number | null;
  lsat_50: number | null;
  lsat_75: number | null;
  gpa_25: string | null;
  gpa_50: string | null;
  gpa_75: string | null;
  acceptance_rate: string | null;
  applications: number | null;
  first_year_enrollment: number | null;
  ft_resident_tuition: string | null;
  ft_nonresident_tuition: string | null;
  ft_resident_per_credit: string | null;
  tuition_year: string | null;
  receiving_grants_pct: string | null;
  grants_year: number | null;
  first_time_pass_pct: string | null;
  weighted_jurisdiction_pct: string | null;
  bar_class: number | null;
  ultimate_pass_pct: string | null;
  ultimate_class: number | null;
  bar_req_ft_lt_pct: string | null;
  employment_class: number | null;
  total_graduates: number | null;
};

export async function OverviewTab({ school, ctx }: Readonly<TabProps>) {
  const cycle = currentCycle();
  const [dir] = (
    await getDb().execute<DirRow>(sql`select * from school_directory where id = ${school.id}`)
  ).rows;
  const identity = await loadIdentity(school);
  const deadlines = (
    await getDb().execute<{
      label: string;
      deadline_date: string;
      kind: string;
      snapshot_id: string | null;
      verified_at: Date | null;
    }>(sql`
      select d.label, d.deadline_date::text, d.kind, d.snapshot_id, d.verified_at from application_deadlines d join admissions_cycles c on c.id = d.cycle_id
      where d.law_school_id = ${school.id} and c.label = ${cycle.label} and d.verification_status = 'verified' order by d.deadline_date`)
  ).rows;
  const dlSources = await sourcesFor(deadlines.map((d) => d.snapshot_id));
  const identitySource = school.identitySnapshotId
    ? identity.sources.get(school.identitySnapshotId)
    : null;
  const listSource = school.listSnapshotId ? identity.sources.get(school.listSnapshotId) : null;
  const num = (v: string | null) => (v === null ? null : Number(v));

  // Every verified year on file, one row per report year.
  const admHist = (
    await getDb().execute<{
      report_year: number;
      lsat_50: number | null;
      applications: number | null;
      acceptance_rate: string | null;
    }>(sql`
      select report_year, lsat_50, applications, acceptance_rate from admissions_statistics
      where law_school_id = ${school.id} and cohort = 'all' and verification_status = 'verified'
      order by report_year`)
  ).rows;
  const barHist = (
    await getDb().execute<{ report_year: number; pass_pct: string | null }>(sql`
      select report_year, pass_pct from bar_passage_reports
      where law_school_id = ${school.id} and kind = 'first_time' and verification_status = 'verified'
      order by report_year`)
  ).rows;
  const series = <T,>(rows: T[], year: (r: T) => number, value: (r: T) => number | null): Point[] =>
    rows.flatMap((r) => {
      const v = value(r);
      return v === null || Number.isNaN(v) ? [] : [{ year: year(r), value: v }];
    });
  const trends = {
    lsat: series(
      admHist,
      (r) => r.report_year,
      (r) => r.lsat_50,
    ),
    applications: series(
      admHist,
      (r) => r.report_year,
      (r) => r.applications,
    ),
    acceptance: series(
      admHist,
      (r) => r.report_year,
      (r) => (r.acceptance_rate === null ? null : Number(r.acceptance_rate)),
    ),
    bar: series(
      barHist,
      (r) => r.report_year,
      (r) => (r.pass_pct === null ? null : Number(r.pass_pct)),
    ),
  };
  const hasTrends = Object.values(trends).some((t) => t.length >= 2);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-8">
        <section aria-labelledby="percentiles-h">
          <SectionHeading id="percentiles-h">
            Published class percentiles{dir?.stats_year ? ` — fall ${dir.stats_year}` : ""}
          </SectionHeading>
          <div className="border-border space-y-6 border-y py-6">
            <PercentileBar
              label="LSAT"
              p={{
                p25: dir?.lsat_25 ?? null,
                p50: dir?.lsat_50 ?? null,
                p75: dir?.lsat_75 ?? null,
              }}
              userValue={ctx?.lsat ?? null}
              scale={SCALES.lsat}
              userLabel="Your highest LSAT"
            />
            <PercentileBar
              label="Undergraduate GPA"
              p={{
                p25: num(dir?.gpa_25 ?? null),
                p50: num(dir?.gpa_50 ?? null),
                p75: num(dir?.gpa_75 ?? null),
              }}
              userValue={ctx?.gpa ?? null}
              scale={SCALES.gpa}
              format={(n) => n.toFixed(2)}
              userLabel={ctx?.gpaIsCas ? "Your LSAC CAS GPA" : "Your self-reported GPA"}
            />
          </div>
          <Note>
            Published percentiles describe the class that enrolled; they are not an admissions
            prediction and PreLaw Advisor does not estimate anyone&rsquo;s chances.{" "}
            {ctx ? (
              ctx.lsat === null && ctx.gpa === null ? (
                <>
                  <Link className="link" href="/profile">
                    Add your scores
                  </Link>{" "}
                  to see where your numbers fall.
                </>
              ) : null
            ) : (
              <>
                <Link className="link" href="/sign-in">
                  Sign in
                </Link>{" "}
                to compare your own numbers privately.
              </>
            )}
          </Note>
        </section>

        {hasTrends ? (
          <section aria-labelledby="trends-h">
            <SectionHeading id="trends-h">Over the years on file</SectionHeading>
            <div className="grid gap-4 sm:grid-cols-2">
              {trends.lsat.length >= 2 ? (
                <Sparkline
                  title="Median LSAT"
                  points={trends.lsat}
                  format={(n) => String(Math.round(n))}
                />
              ) : null}
              {trends.acceptance.length >= 2 ? (
                <Sparkline
                  title="Acceptance rate"
                  points={trends.acceptance}
                  format={(n) => n.toFixed(1)}
                  unit="%"
                />
              ) : null}
              {trends.applications.length >= 2 ? (
                <Sparkline
                  title="Applications"
                  points={trends.applications}
                  format={(n) => Math.round(n).toLocaleString("en-US")}
                />
              ) : null}
              {trends.bar.length >= 2 ? (
                <Sparkline
                  title="First-time bar passage"
                  points={trends.bar}
                  format={(n) => n.toFixed(1)}
                  unit="%"
                />
              ) : null}
            </div>
            <Note>
              Each line fits its own range, so it shows direction over time and cannot be compared
              with another school&rsquo;s. Admissions figures use the ABA report year (the fall
              entering class); bar passage uses the report year, which covers the previous
              year&rsquo;s graduates.
            </Note>
          </section>
        ) : null}
      </div>

      <aside className="space-y-6">
        <section aria-labelledby="facts-h">
          <SectionHeading
            id="facts-h"
            source={<SourceCitation source={identitySource} label="Source" align="right" />}
          >
            School facts
          </SectionHeading>
          <KeyValue
            items={[
              {
                k: "Accreditation",
                v: (
                  <>
                    {accreditationText(school.accreditationStatus)}{" "}
                    {listSource ? (
                      <SourceCitation source={listSource} label="ABA list" align="right" />
                    ) : null}
                  </>
                ),
              },
              { k: "Approved since", v: school.approvalYear ?? <Missing /> },
              {
                k: "Institution type",
                v: school.institutionType ? (
                  school.institutionType === "public" ? (
                    "Public"
                  ) : (
                    "Private"
                  )
                ) : (
                  <Missing />
                ),
              },
              {
                k: "Address",
                v:
                  school.streetAddress || school.city ? (
                    [
                      school.streetAddress,
                      [school.city, school.state].filter(Boolean).join(", "),
                      school.postalCode,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  ) : (
                    <Missing reason="not_published" />
                  ),
              },
              { k: "Phone", v: school.phone ?? <Missing /> },
              {
                k: "Part-time J.D.",
                v:
                  school.offersPartTime === null ? (
                    <Missing reason="not_verified" />
                  ) : school.offersPartTime ? (
                    "Yes (ABA part-time list)"
                  ) : (
                    "Not on the ABA part-time list"
                  ),
              },
            ]}
          />
        </section>
        <section aria-labelledby="deadlines-h">
          <SectionHeading id="deadlines-h">{cycle.label} deadlines</SectionHeading>
          {deadlines.length ? (
            <ul className="divide-border border-border divide-y border-y text-sm">
              {deadlines.map((d) => (
                <li
                  key={d.label + d.deadline_date}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <span>{d.label}</span>
                  <span className="flex items-center gap-2">
                    <span className="num font-medium">
                      {formatDateOnly(d.deadline_date, { short: true })}
                    </span>
                    <SourceCitation
                      source={
                        d.snapshot_id
                          ? {
                              ...dlSources.get(d.snapshot_id)!,
                              verifiedAt: d.verified_at,
                              verificationStatus: "verified",
                            }
                          : null
                      }
                      label=""
                      align="right"
                    />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-border-strong text-fg-muted border-l-2 pl-3 text-sm">
              No {cycle.label} deadlines have been verified yet from the school&rsquo;s official
              site. Check the{" "}
              <Link className="link" href={`/schools/${school.slug}?tab=requirements`}>
                Requirements
              </Link>{" "}
              tab for prior-cycle data reported to the ABA.
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}
