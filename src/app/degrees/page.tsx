import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { PROGRAM_CATEGORIES, type ProgramCategory } from "@/lib/taxonomy/program-types";
import { listDegreePairings, listProgramTypes } from "@/server/taxonomy";
import { Band, PageMasthead, SectionIntro, SplitFeature } from "@/components/editorial/layout";
import { DataFreshness, SourceBlock } from "@/components/editorial/data";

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

      {ORDER.map((cat, i) => {
        const list = types.filter((t) => t.category === cat);
        if (!list.length) return null;
        return (
          <Band
            key={cat}
            tone={i % 2 === 0 ? "fog" : "plain"}
            labelledBy={`cat-${cat}`}
            flush
            innerClassName="py-12 sm:py-16"
          >
            <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
              <div>
                <h2 id={`cat-${cat}`} className="t-h2">
                  {PROGRAM_CATEGORIES[cat].name}
                </h2>
                <p className="text-fg-muted mt-4 text-[1.0625rem]">
                  {PROGRAM_CATEGORIES[cat].description}
                </p>
                {cat === "jd_format" ? (
                  <p className="t-meta num border-border-strong mt-5 border-l-2 pl-3">
                    Of {f.total} schools on the ABA Council&rsquo;s list, {f.part_time} are on its
                    part-time list and {f.distance} on its distance-education J.D. list.
                  </p>
                ) : null}
              </div>
              <dl className="rule-top">
                {list.map((t) => (
                  <div key={t.key} className="border-border border-b py-5">
                    <dt className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <span className="font-serif text-[1.25rem]">{t.name}</span>
                      {t.school_count > 0 ? (
                        <Link
                          href={`/schools?programKind=${t.key}`}
                          className="link t-meta num shrink-0"
                        >
                          Verified at {t.school_count} {t.school_count === 1 ? "school" : "schools"}
                        </Link>
                      ) : null}
                    </dt>
                    <dd className="mt-1.5 text-[1.0625rem]">{t.description}</dd>
                    {t.aba_relationship && (cat === "jd_format" || cat === "joint_degree") ? (
                      <dd className="t-meta mt-2">{t.aba_relationship}</dd>
                    ) : null}
                    {cat === "jd_format" && t.key === "jd_part_time" ? (
                      <dd className="mt-2">
                        <Link href="/schools?partTime=1" className="link text-sm">
                          Schools on the ABA part-time list
                        </Link>
                      </dd>
                    ) : null}
                    {cat === "jd_format" && (t.key === "jd_hybrid" || t.key === "jd_online") ? (
                      <dd className="mt-2">
                        <Link href="/schools?distance=1" className="link text-sm">
                          Schools on the ABA distance-education J.D. list
                        </Link>
                      </dd>
                    ) : null}
                  </div>
                ))}
                {cat === "joint_degree" && pairings.length ? (
                  <div className="py-5">
                    <dt className="t-eyebrow text-fg-muted">Verified pairings</dt>
                    <dd className="mt-3">
                      <ul className="grid gap-x-8 sm:grid-cols-2">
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
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>
          </Band>
        );
      })}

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
