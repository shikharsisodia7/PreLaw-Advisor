import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { formatDateOnly } from "@/lib/deadlines";
import { SCALES } from "@/lib/positioning";
import { loadIdentity, sourcesFor } from "@/server/school";
import { PercentileBar } from "@/components/data/percentile-bar";
import { SourceCitation } from "@/components/data/source";
import { fmt, Missing } from "@/components/data/value";
import { StatTile } from "@/components/ui/card";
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

export async function OverviewTab({ school, ctx }: TabProps) {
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

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-8">
        <section aria-labelledby="snapshot-h">
          <SectionHeading id="snapshot-h">At a glance</SectionHeading>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatTile
              label="Median LSAT"
              value={dir?.lsat_50 ?? <Missing reason="not_published" />}
              sub={dir?.stats_year ? `Entering class of fall ${dir.stats_year}` : undefined}
            />
            <StatTile
              label="Median GPA"
              value={
                dir?.gpa_50 ? Number(dir.gpa_50).toFixed(2) : <Missing reason="not_published" />
              }
              sub={dir?.stats_year ? `Fall ${dir.stats_year}` : undefined}
            />
            <StatTile
              label="Acceptance rate"
              value={
                dir?.acceptance_rate ? (
                  fmt.pct(Number(dir.acceptance_rate))
                ) : (
                  <Missing reason="not_published" />
                )
              }
              sub={dir?.applications ? `${fmt.int(dir.applications)} applications` : undefined}
            />
            <StatTile
              label="Resident tuition"
              value={
                dir?.ft_resident_tuition ? (
                  fmt.usd(Number(dir.ft_resident_tuition))
                ) : dir?.ft_resident_per_credit ? (
                  <>
                    {fmt.usd(Number(dir.ft_resident_per_credit))}
                    <span className="text-fg-muted text-base font-normal"> / credit</span>
                  </>
                ) : (
                  <Missing reason="not_published" />
                )
              }
              sub={
                dir?.tuition_year
                  ? `Full-time, ${dir.tuition_year}${!dir.ft_resident_tuition && dir.ft_resident_per_credit ? " · billed per credit" : ""}`
                  : undefined
              }
            />
            <StatTile
              label="First-time bar passage"
              value={
                dir?.first_time_pass_pct ? (
                  fmt.pct(Number(dir.first_time_pass_pct))
                ) : (
                  <Missing reason="not_published" />
                )
              }
              sub={
                dir?.bar_class
                  ? `Class of ${dir.bar_class}${dir.weighted_jurisdiction_pct ? ` · jurisdictions avg ${fmt.pct(Number(dir.weighted_jurisdiction_pct))}` : ""}`
                  : undefined
              }
            />
            <StatTile
              label="FT/LT bar-passage-required jobs"
              value={
                dir?.bar_req_ft_lt_pct ? (
                  fmt.pct(Number(dir.bar_req_ft_lt_pct))
                ) : (
                  <Missing reason="not_published" />
                )
              }
              sub={
                dir?.employment_class
                  ? `Class of ${dir.employment_class} · PreLaw Advisor calculation`
                  : undefined
              }
            />
          </div>
          <Note>
            All figures are the latest verified values from ABA required disclosures. Open the
            Admissions, Costs, Outcomes and Bar Passage tabs for other years, full breakdowns and
            source documents. The job share is PreLaw Advisor&rsquo;s arithmetic (full-time,
            long-term bar-passage-required positions ÷ total graduates), not an ABA-published
            figure.
          </Note>
        </section>

        <section aria-labelledby="percentiles-h">
          <SectionHeading id="percentiles-h">
            Published class percentiles{dir?.stats_year ? ` — fall ${dir.stats_year}` : ""}
          </SectionHeading>
          <div className="border-border bg-surface space-y-6 rounded-xl border p-5">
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
                  <Link className="text-primary hover:underline" href="/profile">
                    Add your scores
                  </Link>{" "}
                  to see where your numbers fall.
                </>
              ) : null
            ) : (
              <>
                <Link className="text-primary hover:underline" href="/sign-in">
                  Sign in
                </Link>{" "}
                to compare your own numbers privately.
              </>
            )}
          </Note>
        </section>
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
            <ul className="divide-border border-border bg-surface divide-y rounded-xl border text-sm">
              {deadlines.map((d) => (
                <li
                  key={d.label + d.deadline_date}
                  className="flex items-center justify-between gap-2 px-4 py-2.5"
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
            <p className="border-border-strong bg-surface text-fg-muted rounded-xl border border-dashed px-4 py-3 text-sm">
              No {cycle.label} deadlines have been verified yet from the school&rsquo;s official
              site. Check the{" "}
              <Link
                className="text-primary hover:underline"
                href={`/schools/${school.slug}?tab=requirements`}
              >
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
