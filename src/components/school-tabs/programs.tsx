import { humanize } from "@/lib/status";
import { loadCurricular, pickYear, stat509Years, withVerification } from "@/server/school";
import { SourceCitation, safeExternalUrl } from "@/components/data/source";
import { Val } from "@/components/data/value";
import { StatTile } from "@/components/ui/card";
import { Note, SectionHeading, type TabProps } from "./shared";

export async function ProgramsTab({ school, sp }: TabProps) {
  const years = await stat509Years(school.id);
  const year = await pickYear(years, sp.year);
  const d = year ? await loadCurricular(school.id, year) : null;
  const groups = new Map<string, NonNullable<typeof d>["programs"]>();
  for (const p of d?.programs ?? []) groups.set(p.kind, [...(groups.get(p.kind) ?? []), p]);

  return (
    <div className="space-y-8">
      <section aria-labelledby="formats-h">
        <SectionHeading id="formats-h">J.D. program formats</SectionHeading>
        <ul className="grid gap-3 sm:grid-cols-3">
          <li className="border-border bg-surface rounded-xl border p-4 text-sm">
            <p className="font-semibold">Full-time J.D.</p>
            <p className="text-fg-muted">
              {school.offersFullTime
                ? "Full-time first-year students reported to the ABA"
                : "No full-time enrollment reported"}
            </p>
          </li>
          <li className="border-border bg-surface rounded-xl border p-4 text-sm">
            <p className="font-semibold">Part-time J.D.</p>
            <p className="text-fg-muted">
              {school.offersPartTime === null
                ? "Not yet determined"
                : school.offersPartTime
                  ? "On the ABA list of approved part-time programs"
                  : "Not on the ABA part-time list"}
            </p>
          </li>
          <li className="border-border bg-surface rounded-xl border p-4 text-sm">
            <p className="font-semibold">Distance-education J.D.</p>
            <p className="text-fg-muted">
              {school.offersDistanceJd
                ? "ABA acquiescence for a distance-education J.D."
                : "Not on the ABA distance-education J.D. list"}
            </p>
          </li>
        </ul>
      </section>

      {d?.curricular || d?.faculty ? (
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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
          <Note>
            Clinic and simulation seat counts are only mapped from report layouts that define them
            unambiguously (2025 onward).
          </Note>
        </section>
      ) : null}

      <section aria-labelledby="progs-h">
        <SectionHeading id="progs-h">Joint degrees, clinics &amp; opportunities</SectionHeading>
        {groups.size ? (
          <div className="space-y-4">
            {[...groups.entries()].map(([kind, list]) => (
              <div key={kind}>
                <h3 className="mb-2 font-semibold">{humanize(kind)}</h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {list.map((p) => (
                    <li
                      key={p.id}
                      className="border-border bg-surface rounded-lg border px-3 py-2 text-sm"
                    >
                      {safeExternalUrl(p.url) ? (
                        <a
                          href={safeExternalUrl(p.url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-primary font-medium hover:underline"
                        >
                          {p.name}
                        </a>
                      ) : (
                        <span className="font-medium">{p.name}</span>
                      )}
                      {p.description ? (
                        <p className="text-fg-muted text-xs">{p.description}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="border-border-strong bg-surface text-fg-muted rounded-xl border border-dashed px-5 py-6 text-sm">
            No program list has been verified from {school.name}&rsquo;s official website yet.
            PreLaw Advisor only lists joint degrees, clinics and similar programs from official
            school sources, not third-party summaries.
          </p>
        )}
      </section>
    </div>
  );
}
