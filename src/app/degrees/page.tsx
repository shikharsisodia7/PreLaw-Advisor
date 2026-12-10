import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { PROGRAM_CATEGORIES, type ProgramCategory } from "@/lib/taxonomy/program-types";
import { listDegreePairings, listProgramTypes } from "@/server/taxonomy";
import { Band, PageMasthead, SectionIntro, SplitFeature } from "@/components/editorial/layout";
import { DataFreshness, SourceBlock } from "@/components/editorial/data";
import { DataTable, Td, Th } from "@/components/ui/table";
import { Panel } from "@/components/ui/panel";
import { KeyFacts, OnThisPage } from "@/components/explore/explore";

/*
 * Degree types at a glance. Wording follows src/lib/taxonomy/program-types.ts: the ABA Council
 * approves J.D. programs only, and for every other degree a school needs the Council's
 * acquiescence (never "approved" or "accredited").
 */
type GlanceRow = { name: string; who: string; bar: string; aba: string };

const JD_ROWS: GlanceRow[] = [
  {
    name: "Full-time J.D.",
    who: "Students who can study full time, usually over three academic years.",
    bar: "Yes. The J.D. is the degree that leads to bar eligibility.",
    aba: "Part of the school's approved J.D. program.",
  },
  {
    name: "Part-time and evening J.D.",
    who: "Students who work or have other commitments; usually about four years, sometimes in the evening or on weekends.",
    bar: "Yes, the same J.D.",
    aba: "Part of the school's approved J.D. program.",
  },
  {
    name: "Hybrid and online J.D.",
    who: "Students who need distance education, combined with some time on campus or almost fully online.",
    bar: "Yes, the same J.D.",
    aba: "Substantial distance education needs the ABA Council's approval of that change; the Council publishes which schools have it.",
  },
  {
    name: "Accelerated J.D.",
    who: "Students who want to finish the J.D. in less than three years.",
    bar: "Yes, the same J.D.",
    aba: "Part of the school's approved J.D. program.",
  },
  {
    name: "3+3 (combined bachelor's and J.D.)",
    who: "Undergraduates at a partner college who begin law school in what would have been their final undergraduate year.",
    bar: "Yes, once the J.D. is completed.",
    aba: "The J.D. is part of the law school's approved program. The arrangement is set by the partner schools.",
  },
];

const OTHER_ROWS: GlanceRow[] = [
  {
    name: "LL.M. (Master of Laws)",
    who: "People who already hold a first law degree, in the U.S. or abroad, seeking advanced or specialized study.",
    bar: "Not by itself. Each jurisdiction's bar admission agency decides who may sit for its exam.",
    aba: "Not approved or accredited by the ABA. The school must obtain the Council's acquiescence.",
  },
  {
    name: "S.J.D. / J.S.D. (Doctor of Juridical Science)",
    who: "Law graduates preparing for research and academic careers.",
    bar: "No. It is a research degree.",
    aba: "Not approved or accredited by the ABA. The school must obtain the Council's acquiescence.",
  },
  {
    name: "M.L.S., M.S.L., J.M. and similar",
    who: "Professionals who work with the law (compliance, health care, human resources, business) and do not intend to practise.",
    bar: "No. These degrees do not qualify graduates to sit for the bar.",
    aba: "Not approved or accredited by the ABA. The school must obtain the Council's acquiescence.",
  },
  {
    name: "Joint degrees (J.D. plus another degree)",
    who: "Students who want a second field alongside law, usually in less time than both separately.",
    bar: "The J.D. half, yes. The second degree does not affect bar eligibility.",
    aba: "The J.D. portion is part of the approved J.D. program; the partner degree is governed by its own institution and accreditor.",
  },
];

/** Pairings schools commonly describe. A school is shown with a pairing only from its own site. */
const PAIRING_EXAMPLES = [
  { pair: "J.D./M.B.A.", field: "business administration" },
  { pair: "J.D./M.P.P.", field: "public policy" },
  { pair: "J.D./M.P.A.", field: "public administration" },
  { pair: "J.D./M.S.W.", field: "social work" },
  { pair: "J.D./M.P.H.", field: "public health" },
  { pair: "J.D./Ph.D.", field: "a research discipline such as economics, history or philosophy" },
  { pair: "J.D./M.A.", field: "a humanities or social science field" },
  { pair: "J.D./M.S.", field: "a science, technology or environmental field" },
];

function GlanceTable({ caption, rows }: Readonly<{ caption: string; rows: GlanceRow[] }>) {
  return (
    <DataTable caption={caption}>
      <thead>
        <tr>
          <Th>Degree or format</Th>
          <Th>Who it is for</Th>
          <Th>Leads to bar eligibility?</Th>
          <Th>Relationship to the ABA</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name}>
            <th
              scope="row"
              className="border-border border-b px-3 py-2.5 text-left align-top font-semibold"
            >
              {r.name}
            </th>
            <Td>{r.who}</Td>
            <Td>{r.bar}</Td>
            <Td>{r.aba}</Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Degrees & program types",
  description:
    "What the J.D. and its formats are, how joint degrees, the LL.M. and master’s degrees for non-lawyers differ, and what ABA approval does and does not cover.",
};

const ORDER: ProgramCategory[] = [
  "jd_format",
  "joint_degree",
  "post_jd",
  "non_jd_masters",
  "certificate",
  "curricular",
  "experiential",
  "center",
  "cocurricular",
];

export default async function DegreesPage() {
  const [types, pairings, formats] = await Promise.all([
    listProgramTypes(),
    listDegreePairings(),
    getDb().execute<{ total: number; part_time: number; distance: number }>(sql`
      select count(*)::int as total,
        count(*) filter (where offers_part_time)::int as part_time,
        count(*) filter (where offers_distance_jd)::int as distance
      from law_schools where directory_status = 'active'`),
  ]);
  const f = formats.rows[0]!;

  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Degrees & program types" }]}
        eyebrow="Explore"
        title="Degrees & program types"
        lead="Law schools offer one professional degree, the J.D., in several formats, and a number of other degrees and programs around it. This page explains what each one is. It is separate from areas of law, which describe what the study is about."
        aside={
          <KeyFacts
            title="From the ABA Council's lists"
            items={[
              { label: "Schools on the approved list", value: f.total },
              { label: "On its part-time list", value: f.part_time },
              { label: "On its distance-education J.D. list", value: f.distance },
            ]}
            footer={
              <span className="text-fg-muted">
                The Council approves J.D. programs only. Other degrees need its acquiescence.
              </span>
            }
          />
        }
      />

      <Band labelledBy="aba-h">
        <SplitFeature
          heading={
            <h2 id="aba-h" className="t-h2">
              What ABA approval covers
            </h2>
          }
        >
          <div className="space-y-5 text-[1.0625rem] leading-[1.7]">
            <p>
              The Council of the ABA Section of Legal Education and Admissions to the Bar approves
              law schools and the <strong className="font-semibold">J.D. programs</strong> they
              offer. Graduating from an approved J.D. program is what makes a graduate eligible to
              sit for the bar examination in every U.S. jurisdiction.
            </p>
            <p>
              The Council does not approve or accredit other degrees, such as the LL.M. or a
              master&rsquo;s degree in legal studies. Before a school offers one, it must obtain the
              Council&rsquo;s <em>acquiescence</em>, which means only that the Council found the
              program would not detract from the school&rsquo;s J.D. program. A non-J.D. program is
              therefore not &ldquo;ABA-accredited&rdquo; just because the school that offers it is
              ABA-approved.
            </p>
            <p className="text-fg-muted">
              Certificates, concentrations, clinics, centers and journals are offerings within or
              alongside the J.D. The Council does not review them one by one.
            </p>
          </div>
        </SplitFeature>
      </Band>

      <Band
        labelledBy="glance-h"
        flush
        className="border-border border-t"
        innerClassName="py-12 sm:py-16"
      >
        <SectionIntro id="glance-h" title="Degrees at a glance">
          <p>
            Only the J.D. leads to bar eligibility. Formats change how and when you study, not the
            degree. Other law degrees serve different purposes.{" "}
            <Link href="/careers/pathways" className="link">
              Which careers need a J.D. or a law license
            </Link>
          </p>
        </SectionIntro>
        <div className="mt-8 space-y-10">
          <GlanceTable caption="J.D. formats and combined programs" rows={JD_ROWS} />
          <GlanceTable caption="Other law degrees and joint degrees" rows={OTHER_ROWS} />
        </div>
        <div className="mt-10 max-w-3xl">
          <h3 className="t-h3">Joint degree pairings schools describe</h3>
          <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
            {PAIRING_EXAMPLES.map((p) => (
              <li key={p.pair} className="border-border border-b py-2 text-[0.9375rem]">
                <span className="font-semibold">{p.pair}</span>{" "}
                <span className="text-fg-muted">with {p.field}</span>
              </li>
            ))}
          </ul>
          <p className="t-meta mt-3">
            Examples of the kinds of pairings law schools offer, not a list of what any one school
            offers. Verified pairings by school are listed below and on each school&rsquo;s profile.
          </p>
        </div>
      </Band>

      <section aria-labelledby="types-h" className="bg-band py-12 sm:py-16">
        <div className="page-x">
          <h2 id="types-h" className="t-h2">
            Program types, one group at a time
          </h2>
          <p className="text-fg-muted mt-3 max-w-3xl text-[1.0625rem]">
            Counts are schools where a program of that type has been read from the school&rsquo;s
            own site and reviewed. They record what has been verified so far.
          </p>
          <div className="mt-8 grid gap-x-10 gap-y-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
            <OnThisPage
              sections={ORDER.filter((c) => types.some((t) => t.category === c)).map((c) => ({
                id: `cat-${c}`,
                label: PROGRAM_CATEGORIES[c].name,
              }))}
            />
            <div className="min-w-0 space-y-6">
              {ORDER.map((cat) => {
                const list = types.filter((t) => t.category === cat);
                if (!list.length) return null;
                return (
                  <Panel
                    key={cat}
                    id={`cat-${cat}`}
                    title={PROGRAM_CATEGORIES[cat].name}
                    description={PROGRAM_CATEGORIES[cat].description}
                    flush
                  >
                    {cat === "jd_format" ? (
                      <p className="t-meta num border-border border-b px-5 py-3 sm:px-6">
                        Of {f.total} schools on the ABA Council&rsquo;s list, {f.part_time} are on
                        its part-time list and {f.distance} on its distance-education J.D. list.
                      </p>
                    ) : null}
                    <DataTable
                      caption={`${PROGRAM_CATEGORIES[cat].name}: what each type is and where it has been verified.`}
                      captionHidden
                      className="border-y-0!"
                    >
                      <thead>
                        <tr>
                          <Th className="w-[30%]">Program type</Th>
                          <Th>What it is</Th>
                          <Th className="text-right">Verified at</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map((t) => (
                          <tr key={t.key}>
                            <th
                              scope="row"
                              className="border-border border-b px-3 py-3 text-left align-top font-semibold"
                            >
                              {t.name}
                            </th>
                            <Td>
                              {t.description}
                              {t.aba_relationship &&
                              (cat === "jd_format" || cat === "joint_degree") ? (
                                <span className="t-meta mt-1.5 block">{t.aba_relationship}</span>
                              ) : null}
                              {cat === "jd_format" && t.key === "jd_part_time" ? (
                                <Link
                                  href="/schools?partTime=1"
                                  className="link mt-1.5 block text-sm"
                                >
                                  Schools on the ABA part-time list
                                </Link>
                              ) : null}
                              {cat === "jd_format" &&
                              (t.key === "jd_hybrid" || t.key === "jd_online") ? (
                                <Link
                                  href="/schools?distance=1"
                                  className="link mt-1.5 block text-sm"
                                >
                                  Schools on the ABA distance-education J.D. list
                                </Link>
                              ) : null}
                            </Td>
                            <Td className="text-right whitespace-nowrap">
                              {t.school_count > 0 ? (
                                <Link href={`/schools?programKind=${t.key}`} className="link num">
                                  {t.school_count} {t.school_count === 1 ? "school" : "schools"}
                                </Link>
                              ) : (
                                <span className="text-fg-muted">None verified yet</span>
                              )}
                            </Td>
                          </tr>
                        ))}
                      </tbody>
                    </DataTable>
                    {cat === "joint_degree" && pairings.length ? (
                      <div className="border-border border-t px-5 py-4 sm:px-6">
                        <h3 className="t-eyebrow text-fg-muted">Verified pairings</h3>
                        <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
                          {pairings.map((p) => (
                            <li
                              key={p.degree_pairing}
                              className="border-border flex items-baseline justify-between gap-4 border-b py-2"
                            >
                              <Link
                                href={`/schools?pairing=${encodeURIComponent(p.degree_pairing)}`}
                                className="link"
                              >
                                {p.degree_pairing}
                              </Link>
                              <span className="t-meta num">
                                {p.school_count} {p.school_count === 1 ? "school" : "schools"}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <p className="t-meta mt-3">
                          A pairing is listed for a school only when that school&rsquo;s own site
                          names it. Pairings common elsewhere are never assumed.
                        </p>
                      </div>
                    ) : null}
                  </Panel>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <Band flush innerClassName="py-12">
        <SectionIntro title="Where this comes from" />
        <div className="mt-6 max-w-3xl">
          <SourceBlock
            sources={[
              {
                organization: "American Bar Association",
                title: "Council-approved law schools",
                url: "https://www.americanbar.org/groups/legal_education/accreditation/approved-law-schools/",
                note: "Approval status, part-time programs and distance-education J.D. programs.",
              },
              {
                organization: "American Bar Association",
                title: "Section of Legal Education and Admissions to the Bar",
                url: "https://www.americanbar.org/groups/legal_education/",
                note: "Standards and rules, including the Council’s acquiescence in non-J.D. programs.",
              },
              {
                organization: "Individual law schools",
                title: "Official program pages",
                note: "Every program listed on a school profile links to the school page it was read from.",
              },
            ]}
          />
          <DataFreshness className="mt-6">
            School counts are programs that have been read from a school&rsquo;s site and reviewed.
            They are a record of what has been verified so far, not a complete census.
          </DataFreshness>
        </div>
      </Band>
    </div>
  );
}
