import type { Metadata } from "next";
import Link from "next/link";
import { CIP_HOME_URL, CIP_VERSION } from "@/lib/taxonomy/cip";
import { AREA_SOURCES } from "@/lib/taxonomy/practice-areas";
import { getSessionUser } from "@/lib/session";
import { listMajorSeries, majorsInSeries, searchMajors, taxonomyCounts } from "@/server/taxonomy";
import { ButtonLink } from "@/components/ui/button";
import { Band, PageMasthead, SectionIntro, SplitFeature } from "@/components/editorial/layout";
import { DataFreshness, SourceBlock } from "@/components/editorial/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Undergraduate majors",
  description:
    "Law schools do not require a particular undergraduate major. How undergraduate study fits into preparing for law school, and a searchable list of fields of study.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function MajorsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const q = (one("q") ?? "").slice(0, 80).trim();
  const seriesCode = one("series");
  const [series, counts, results, detail, user] = await Promise.all([
    listMajorSeries(),
    taxonomyCounts(),
    q ? searchMajors(q, 30) : Promise.resolve([]),
    seriesCode ? majorsInSeries(seriesCode) : Promise.resolve(null),
    getSessionUser(),
  ]);

  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Undergraduate majors" }]}
        eyebrow="Explore"
        title="There is no pre-law major"
        lead="Law schools do not require a specific undergraduate major, and they do not prefer one. Applicants are admitted from the sciences, the humanities, the social sciences, business, engineering and the arts."
      />

      <Band labelledBy="fit-h">
        <SplitFeature
          heading={
            <h2 id="fit-h" className="t-h2">
              How undergraduate study fits in
            </h2>
          }
        >
          <div className="space-y-5 text-[1.0625rem] leading-[1.7]">
            <p>
              What law schools look for can be built in any field: careful reading, clear writing,
              reasoning from evidence, and the habit of finishing difficult work. A major you are
              interested in is the one you are most likely to do well in, and your record in it is
              what an admissions committee reads.
            </p>
            <p>
              Some colleges offer a program called pre-law or legal studies. It is one option among
              many and carries no special weight in admissions. Pre-law <em>advising</em> is a
              different thing: a service most colleges offer to students in every major.
            </p>
            <p className="border-rule bg-band-warm border-l-4 px-5 py-4">
              PreLaw Advisor does not rank majors and does not use your major to assess or predict
              anything. On your profile it is simply a record of what you studied.
            </p>
          </div>
        </SplitFeature>
      </Band>

      <Band tone="fog" labelledBy="patent-h" flush innerClassName="py-12 sm:py-16">
        <SplitFeature
          heading={
            <>
              <p className="t-eyebrow text-primary">One special case</p>
              <h2 id="patent-h" className="t-h2 mt-3">
                Patent practice before the USPTO
              </h2>
            </>
          }
        >
          <div className="space-y-5 text-[1.0625rem] leading-[1.7]">
            <p>
              Representing inventors before the United States Patent and Trademark Office in patent
              matters requires separate registration with that office. To register, a person must
              show scientific and technical qualifications and pass a registration examination. The
              Office accepts certain bachelor&rsquo;s degrees in technical subjects and also sets
              out other ways to qualify.
            </p>
            <p>
              This is a rule about one kind of practice, not about admission to law school. It does
              not apply to trademark or copyright work, and lawyers without the registration work on
              patent disputes in court. If patent prosecution interests you, read the Office&rsquo;s
              current requirements directly, because they change.
            </p>
            <p>
              <a
                href={AREA_SOURCES.uspto_registration.url}
                target="_blank"
                rel="noopener noreferrer"
                className="link"
              >
                USPTO: becoming a patent practitioner
                <span className="sr-only"> (opens in a new tab)</span>
              </a>{" "}
              ·{" "}
              <Link href="/areas-of-law/patent-law" className="link">
                About patent law
              </Link>
            </p>
          </div>
        </SplitFeature>
      </Band>

      <Band labelledBy="browse-h" id="browse">
        <SectionIntro
          id="browse-h"
          eyebrow="Fields of study"
          title="Find your field"
          action={
            <ButtonLink href={user ? "/profile" : "/sign-up"} variant="secondary">
              {user ? "Set the major on my profile" : "Create a profile"}
            </ButtonLink>
          }
        >
          <p>
            The list below is the federal Classification of Instructional Programs, the standard
            vocabulary colleges use to report their programs. It has{" "}
            {counts.majors.toLocaleString("en-US")} programs. If yours is not there, your profile
            accepts your own wording.
          </p>
        </SectionIntro>

        <form
          method="get"
          action="/undergraduate-majors#browse"
          role="search"
          className="mt-8 max-w-2xl"
        >
          <label htmlFor="major-q" className="t-eyebrow text-fg-muted block">
            Search fields of study
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="major-q"
              name="q"
              defaultValue={q}
              placeholder="political science, nursing, computer science…"
              className="border-fg bg-bg text-fg placeholder:text-fg-muted/80 h-11 min-w-0 flex-1 border px-3 text-[0.9375rem]"
            />
            <button className="bg-primary text-on-primary hover:bg-primary-strong h-11 px-5 text-[0.9375rem] font-semibold">
              Search
            </button>
          </div>
        </form>

        {q ? (
          <section aria-labelledby="results-h" className="mt-10">
            <h3 id="results-h" className="t-h3">
              {results.length
                ? `${results.length} ${results.length === 1 ? "field matches" : "fields match"} “${q}”`
                : `No field matches “${q}”`}
            </h3>
            {results.length ? (
              <ul className="rule-top mt-4">
                {results.map((r) => (
                  <li
                    key={r.code}
                    className="border-border grid gap-x-8 gap-y-0.5 border-b py-3 sm:grid-cols-[minmax(0,7fr)_minmax(0,5fr)_5rem]"
                  >
                    <span className="text-[1.0625rem]">{r.title}</span>
                    <span className="text-fg-muted text-sm">{r.series}</span>
                    <span className="t-meta num sm:text-right">CIP {r.code}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted mt-3 max-w-2xl">
                Try a broader word, or browse the groups below. Your profile also accepts a major in
                your own words.
              </p>
            )}
            <p className="mt-4">
              <Link href="/undergraduate-majors#browse" className="link text-sm">
                Clear search
              </Link>
            </p>
          </section>
        ) : null}

        {detail ? (
          <section aria-labelledby="series-h" className="mt-12">
            <p className="t-meta">
              <Link href="/undergraduate-majors#browse" className="link">
                All groups
              </Link>{" "}
              / CIP {detail.series.code}
            </p>
            <h3 id="series-h" className="t-h2 mt-2">
              {detail.series.title}
            </h3>
            <div className="rule-top mt-6">
              {detail.groups.map((g) => (
                <div
                  key={g.code}
                  className="border-border grid gap-x-10 gap-y-2 border-b py-5 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"
                >
                  <h4 className="font-serif text-[1.125rem] leading-snug">{g.title}</h4>
                  <ul className="space-y-1">
                    {g.programs.map((p) => (
                      <li key={p.code} className="flex items-baseline justify-between gap-4">
                        <span className="text-[0.9375rem]">{p.title}</span>
                        <span className="t-meta num shrink-0">{p.code}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section aria-labelledby="groups-h" className="mt-12">
          <h3 id="groups-h" className="t-eyebrow text-fg border-rule border-b pb-2">
            Browse by group
          </h3>
          <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {series.map((s) => (
              <li key={s.code} className="border-border border-b">
                <Link
                  href={`/undergraduate-majors?series=${s.code}#browse`}
                  aria-current={seriesCode === s.code ? "true" : undefined}
                  className="group flex items-baseline justify-between gap-4 py-3"
                >
                  <span className="group-hover:text-primary text-[0.9375rem]">{s.title}</span>
                  <span className="t-meta num shrink-0">{s.program_count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-12 max-w-3xl">
          <SourceBlock
            sources={[
              {
                organization: "National Center for Education Statistics",
                title: `Classification of Instructional Programs (CIP ${CIP_VERSION})`,
                url: CIP_HOME_URL,
                note: "Codes and titles. Program definitions are published by NCES.",
              },
              {
                organization: AREA_SOURCES.uspto_registration.organization,
                title: AREA_SOURCES.uspto_registration.title,
                url: AREA_SOURCES.uspto_registration.url,
              },
            ]}
          />
          <DataFreshness className="mt-6">
            CIP {CIP_VERSION} is the current edition. Categories that are not fields of
            undergraduate study, such as residency programs and secondary diplomas, are left out of
            this list.
          </DataFreshness>
        </div>
      </Band>
    </div>
  );
}
