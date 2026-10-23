import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import {
  PROGRAM_CATEGORIES,
  programType,
  type ProgramCategory,
} from "@/lib/taxonomy/program-types";
import { COVERAGE_STATE_LABELS } from "@/ingest/coverage-states";
import type { CoverageState } from "@/db/schema";
import { loadCurricular, pickYear, stat509Years, withVerification } from "@/server/school";
import { SourceCitation } from "@/components/data/source";
import { Val } from "@/components/data/value";
import { StatTile } from "@/components/ui/card";
import { DataFreshness, formatMonthYear, MetadataRow } from "@/components/editorial/data";
import { ProgramList } from "@/components/editorial/programs";
import { Note, SectionHeading, type TabProps } from "./shared";

/** The order program categories are presented in. J.D. formats are shown separately. */
const CATEGORY_ORDER: ProgramCategory[] = [
  "joint_degree",
  "curricular",
  "certificate",
  "experiential",
  "center",
  "cocurricular",
  "post_jd",
  "non_jd_masters",
  "other",
];

export async function ProgramsTab({ school, sp }: TabProps) {
  const years = await stat509Years(school.id);
  const year = await pickYear(years, sp.year);
  const [d, state] = await Promise.all([
    loadCurricular(school.id, year ?? 0),
    getDb().execute<{ state: CoverageState; reason: string; determined_at: string }>(
      sql`select state, reason, determined_at::text from school_coverage_states
          where law_school_id = ${school.id} and dimension = 'programOfferings' limit 1`,
    ),
  ]);
  const programs = d.programs.filter((p) => programType(p.kind)?.category !== "jd_format");
  const byCategory = new Map<ProgramCategory, typeof programs>();
  for (const p of programs) {
    const cat = programType(p.kind)?.category ?? "other";
    byCategory.set(cat, [...(byCategory.get(cat) ?? []), p]);
  }
  const accelerated = d.programs.filter((p) => p.kind === "jd_accelerated");
  const latestVerified = programs
    .map((p) => p.verifiedAt)
    .filter((x): x is Date => !!x)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  const coverage = state.rows[0];

  return (
    <div className="space-y-12">
      <section aria-labelledby="formats-h">
        <SectionHeading id="formats-h">J.D. program formats</SectionHeading>
        <MetadataRow
          items={[
            {
              label: "Full-time J.D.",
              value: school.offersFullTime
                ? "Offered. Full-time first-year students were reported to the ABA."
                : school.offersFullTime === false
                  ? "No full-time enrollment reported to the ABA."
                  : "Not yet reported.",
            },
            {
              label: "Part-time J.D.",
              value:
                school.offersPartTime === null
                  ? "Not yet determined."
                  : school.offersPartTime
                    ? "Offered. The school is on the ABA Council’s list of approved part-time programs."
                    : "Not on the ABA Council’s part-time list.",
            },
            {
              label: "Distance-education J.D.",
              value: school.offersDistanceJd
                ? "Offered. The school is on the ABA Council’s distance-education J.D. list."
                : "Not on the ABA Council’s distance-education J.D. list.",
            },
            ...(accelerated.length
              ? [
                  {
                    label: "Accelerated entry",
                    value: accelerated.map((p) => p.name).join("; "),
                  },
                ]
              : []),
          ]}
        />
        <Note>
          Formats come from the ABA Council&rsquo;s published lists, not from the school&rsquo;s
          marketing.{" "}
          <Link href="/degrees" className="link">
            What each format means
          </Link>
        </Note>
      </section>

      <section aria-labelledby="progs-h">
        <SectionHeading id="progs-h">Programs published by the school</SectionHeading>
        {programs.length ? (
          <div className="space-y-10">
            {CATEGORY_ORDER.filter((c) => byCategory.has(c)).map((cat) => {
              const list = byCategory.get(cat)!;
              const kinds = [...new Set(list.map((p) => p.kind))].sort(
                (a, b) => (programType(a)?.sortOrder ?? 0) - (programType(b)?.sortOrder ?? 0),
              );
              return (
                <div
                  key={cat}
                  className="grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"
                >
                  <div>
                    <h3 className="t-h3">{PROGRAM_CATEGORIES[cat].name}</h3>
                    <p className="text-fg-muted mt-2 text-sm">
                      {PROGRAM_CATEGORIES[cat].description}
                    </p>
                    {cat === "post_jd" || cat === "non_jd_masters" ? (
                      <p className="t-meta border-border-strong mt-3 border-l-2 pl-3">
                        These are not J.D. programs. The ABA Council approves a school&rsquo;s J.D.
                        program; it does not approve or accredit these degrees.
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-6">
                    {kinds.map((k) => {
                      const items = list.filter((p) => p.kind === k);
                      return (
                        <div key={k}>
                          {kinds.length > 1 ? (
                            <h4 className="t-eyebrow text-fg-muted mb-2">
                              {programType(k)?.pluralName ?? k}{" "}
                              <span className="num">({items.length})</span>
                            </h4>
                          ) : null}
                          <ProgramList items={items} schoolSlug={school.slug} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            <DataFreshness>
              {programs.length} programs read from {school.name}&rsquo;s own website and reviewed
              before publication
              {latestVerified ? `, most recently verified ${formatMonthYear(latestVerified)}` : ""}.
              The list covers structured academic offerings, not student organizations, and may not
              be complete.
            </DataFreshness>
          </div>
        ) : (
          <div className="border-border bg-band-warm rounded-lg border px-6 py-6">
            <p className="t-h3">
              {coverage ? COVERAGE_STATE_LABELS[coverage.state] : "Not yet reviewed"}
            </p>
            <p className="text-fg-muted mt-2 max-w-2xl text-[0.9375rem]">
              {coverage?.reason ??
                `No program list has been verified from ${school.name}’s official website yet.`}{" "}
              PreLaw Advisor lists joint degrees, clinics and similar programs only from official
              school sources, never from third-party summaries.
            </p>
          </div>
        )}
      </section>

      {d.curricular || d.faculty ? (
        <section aria-labelledby="cur-h">
          <SectionHeading
            id="cur-h"
            source={
              <SourceCitation
                source={withVerification(d.curricular ?? d.faculty, d.sources)}
                align="right"
              />
            }
          >
            Curriculum &amp; faculty ({year} ABA report)
          </SectionHeading>
          <div className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3">
            <StatTile
              label="Course titles beyond 1L"
              value={<Val value={d.curricular?.courseTitlesBeyondFirstYear ?? null} />}
            />
            <StatTile
              label="Clinic positions available"
              value={<Val value={d.curricular?.clinicPositionsAvailable ?? null} />}
              sub={
                d.curricular?.clinicPositionsFilled != null
                  ? `${d.curricular.clinicPositionsFilled} filled`
                  : undefined
              }
            />
            <StatTile
              label="Field placements filled"
              value={<Val value={d.curricular?.fieldPlacementsFilled ?? null} />}
            />
            <StatTile
              label="Simulation course seats"
              value={<Val value={d.curricular?.simulationPositionsAvailable ?? null} />}
            />
            <StatTile
              label="Co-curricular offerings"
              value={<Val value={d.curricular?.coCurricularOfferings ?? null} />}
            />
            <StatTile
              label="Full-time faculty"
              value={<Val value={d.faculty?.fullTimeFaculty ?? null} />}
              sub={
                d.faculty?.totalFaculty != null
                  ? `${d.faculty.totalFaculty} total faculty`
                  : undefined
              }
            />
          </div>
          {d.faculty &&
          (d.faculty.fullTimeWomen != null || d.faculty.fullTimePeopleOfColor != null) ? (
            <p className="text-fg mt-4 text-sm">
              Full-time faculty reported to the ABA:{" "}
              {[
                d.faculty.fullTimeWomen != null ? `${d.faculty.fullTimeWomen} women` : null,
                d.faculty.fullTimeMen != null ? `${d.faculty.fullTimeMen} men` : null,
                d.faculty.fullTimeAnotherGender
                  ? `${d.faculty.fullTimeAnotherGender} another gender identity`
                  : null,
                d.faculty.fullTimeGenderNotReported
                  ? `${d.faculty.fullTimeGenderNotReported} gender not reported`
                  : null,
                d.faculty.fullTimePeopleOfColor != null
                  ? `${d.faculty.fullTimePeopleOfColor} people of color`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              .
            </p>
          ) : null}
          <Note>
            Clinic and simulation seat counts are only mapped from report layouts that define them
            unambiguously (2025 onward). A seat count is capacity reported to the ABA, not a list
            of the school&rsquo;s clinics; named clinics above come from the school&rsquo;s own
            site.
          </Note>
        </section>
      ) : null}
    </div>
  );
}
