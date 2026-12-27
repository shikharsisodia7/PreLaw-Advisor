import Link from "next/link";
import { sql } from "drizzle-orm";
import type { CoverageState } from "@/db/schema";
import { publicExecute } from "@/lib/public-cache";
import { COVERAGE_STATE_LABELS } from "@/ingest/coverage-states";
import { areasForSchool } from "@/server/taxonomy";
import { DataFreshness } from "@/components/editorial/data";
import { EvidenceList } from "@/components/editorial/programs";
import { Note, SectionHeading, type TabProps } from "./shared";

/**
 * Areas of law a school has verified programs in. Each area is followed by the programs that
 * put it there, so a reader can see why it appears. Areas are alphabetical and unranked.
 */
export async function AreasTab({ school }: Readonly<TabProps>) {
  const [evidence, state] = await Promise.all([
    areasForSchool(school.id),
    publicExecute<{ state: CoverageState; reason: string }>(
      sql`select state, reason from school_coverage_states
          where law_school_id = ${school.id} and dimension = 'practiceAreaMapping' limit 1`,
    ),
  ]);
  const byArea = new Map<string, typeof evidence>();
  for (const e of evidence) byArea.set(e.area_slug, [...(byArea.get(e.area_slug) ?? []), e]);
  const coverage = state.rows[0];

  return (
    <div className="space-y-10">
      <section aria-labelledby="areas-h">
        <SectionHeading id="areas-h">Areas of law with verified programs</SectionHeading>
        <p className="text-fg-muted max-w-3xl text-[1.0625rem]">
          An area appears here when {school.name}&rsquo;s own website names a concentration,
          certificate, clinic, center or field placement in it. The program that put it here is
          listed beside it.
        </p>
        {byArea.size ? (
          <ul className="rule-top mt-6">
            {[...byArea.entries()].map(([slug, list]) => (
              <li
                key={slug}
                className="border-border grid gap-x-10 gap-y-2 border-b py-5 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"
              >
                <h3 className="font-serif text-[1.1875rem] leading-snug">
                  <Link href={`/areas-of-law/${slug}`} className="hover:text-primary">
                    {list[0]!.area_name}
                  </Link>
                </h3>
                <EvidenceList evidence={list} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="border-border bg-band-warm mt-6 rounded-lg border px-6 py-6">
            <p className="t-h3">
              {coverage ? COVERAGE_STATE_LABELS[coverage.state] : "Not yet reviewed"}
            </p>
            <p className="text-fg-muted mt-2 max-w-2xl text-[0.9375rem]">
              {coverage?.reason ??
                "No program at this school has been matched to an area of law yet."}{" "}
              This says what has been verified, not what the school teaches.
            </p>
          </div>
        )}
        <Note>
          PreLaw Advisor does not rank schools by area and does not describe any school as strong or
          weak in a field. A course or two in a subject is not counted; only a named, structured
          program is.
        </Note>
      </section>
      {byArea.size ? (
        <DataFreshness>
          {evidence.length} program{evidence.length === 1 ? "" : "s"} across {byArea.size} area
          {byArea.size === 1 ? "" : "s"} of law. Each link opens the school page the program was
          verified against.
        </DataFreshness>
      ) : null}
    </div>
  );
}
