import type { Metadata } from "next";
import Link from "next/link";
import { groupAreas, listAreas, taxonomyCounts } from "@/server/taxonomy";
import { AREA_SOURCES, TAXONOMY_RETRIEVED_ON } from "@/lib/taxonomy/practice-areas";
import { Band, PageMasthead, SectionIntro } from "@/components/editorial/layout";
import { DataFreshness, formatMonthYear, SourceBlock } from "@/components/editorial/data";
import { ExploreLayout, MastheadSearch, ResultsHeader } from "@/components/explore/explore";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Areas of law",
  description:
    "A plain-language guide to legal practice areas: what lawyers in each field do, where they work, and which law schools publish programs in it.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

function areasTitle(q: string, matched: number, total: number): string {
  if (!q) return `${total} areas of law`;
  if (!matched) return `No area matches “${q}”`;
  return `${matched} ${matched === 1 ? "area matches" : "areas match"} “${q}”`;
}

export default async function AreasPage({ searchParams }: Readonly<{ searchParams: SP }>) {
  const sp = await searchParams;
  const q = ((Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "").slice(0, 80).trim();
  const [all, counts] = await Promise.all([listAreas(), taxonomyCounts()]);
  const needle = q.toLowerCase();
  const matches = (a: { name: string; short_description: string }) =>
    !needle ||
    a.name.toLowerCase().includes(needle) ||
    a.short_description.toLowerCase().includes(needle);
  const groups = groupAreas(all)
    .map((g) => ({
      ...g,
      selfMatch: matches(g),
      children: g.children.filter((c) => matches(c) || matches(g)),
    }))
    .filter((g) => g.selfMatch || g.children.length);
  const letters = [...new Set(groups.map((g) => g.name[0]!.toUpperCase()))];

  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Areas of law" }]}
        eyebrow="Explore"
        title="Areas of law"
        lead={`Lawyers do very different work depending on their field. This guide describes ${counts.areas} areas of legal practice in plain language, how they relate to one another, and the programs law schools publish in each.`}
        aside={
          <MastheadSearch
            action="/areas-of-law"
            id="area-q"
            label="Find an area"
            defaultValue={q}
            placeholder="privacy, housing, patents…"
          />
        }
      />

      <ExploreLayout
        filtersLabel="About this guide"
        filters={
          <div className="border-border bg-surface rounded-lg border p-4 lg:border-0 lg:bg-transparent lg:p-0">
            <p className="t-eyebrow text-fg border-rule border-b pb-2">About this guide</p>
            <div className="text-fg-muted mt-3 space-y-3 text-sm">
              <p>
                Practice areas overlap and no list is complete. These are fields of practice, not
                degrees, and law students do not declare one.
              </p>
              <p>
                Schools are listed under an area only where their own website names a program in it.
                Nothing here ranks schools.
              </p>
            </div>
            {!q && letters.length > 6 ? (
              <nav aria-label="Jump to a letter" className="mt-6 hidden lg:block">
                <p className="t-eyebrow text-fg border-rule border-b pb-2">Jump to</p>
                <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-lg font-bold">
                  {letters.map((l) => (
                    <li key={l}>
                      <a
                        href={`#letter-${l}`}
                        className="hover:text-primary inline-flex min-h-6 min-w-6 items-center justify-center"
                      >
                        {l}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
            <p className="mt-6 text-sm">
              <Link href="/careers" className="link font-semibold">
                Legal careers by area of law
              </Link>
            </p>
          </div>
        }
      >
        <section aria-labelledby="results-h" className="min-w-0">
          <ResultsHeader
            title={areasTitle(q, groups.length, counts.areas)}
            meta={
              q ? (
                <>
                  {groups.length ? "" : "Try a broader word. "}
                  <Link href="/areas-of-law" className="link">
                    Show all areas
                  </Link>
                </>
              ) : (
                `Grouped under ${groups.length} broad areas, alphabetical, with the narrower areas inside each. None is ranked.`
              )
            }
          />
          <ul>
            {groups.map((g, i) => {
              const letter = g.name[0]!.toUpperCase();
              const first =
                !q && groups.findIndex((x) => x.name[0]!.toUpperCase() === letter) === i;
              return (
                <li
                  key={g.slug}
                  id={first ? `letter-${letter}` : undefined}
                  className="border-border grid scroll-mt-28 gap-x-10 gap-y-2 border-b py-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
                >
                  <div>
                    <h2 className="text-[1.1875rem] leading-snug font-bold">
                      <Link
                        href={`/areas-of-law/${g.slug}`}
                        className="hover:text-primary underline-offset-4 hover:underline"
                      >
                        {g.name}
                      </Link>
                    </h2>
                    {g.school_count ? (
                      <p className="t-meta num mt-1">
                        Verified programs at {g.school_count}{" "}
                        {g.school_count === 1 ? "school" : "schools"}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-fg-muted text-[0.9375rem]">{g.short_description}</p>
                    {g.children.length ? (
                      <ul
                        aria-label={`Narrower areas in ${g.name}`}
                        className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[0.9375rem]"
                      >
                        {g.children.map((c, j) => (
                          <li key={c.slug} className="flex items-center gap-2">
                            {j > 0 ? (
                              <span aria-hidden className="text-border-strong">
                                ·
                              </span>
                            ) : null}
                            <Link href={`/areas-of-law/${c.slug}`} className="link">
                              {c.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </ExploreLayout>

      <Band tone="fog" flush className="mt-16" innerClassName="py-12">
        <SectionIntro title="How this catalog was built">
          <p>
            The list of areas and the way they are grouped draw on how the American Bar Association
            organizes its practice sections and on the fields of law the Law School Admission
            Council describes for prospective students. The names, groupings and every description
            were written for PreLaw Advisor.
          </p>
        </SectionIntro>
        <div className="mt-8 max-w-3xl">
          <SourceBlock
            title="Reference sources"
            sources={[
              { ...AREA_SOURCES.aba_groups, retrieved: TAXONOMY_RETRIEVED_ON },
              { ...AREA_SOURCES.lsac, retrieved: TAXONOMY_RETRIEVED_ON },
            ]}
          />
          <DataFreshness className="mt-6">
            Catalog reviewed {formatMonthYear(TAXONOMY_RETRIEVED_ON)}. {counts.links} verified links
            between school programs and areas of law, across {counts.linked_schools} schools.
          </DataFreshness>
        </div>
      </Band>
    </div>
  );
}
