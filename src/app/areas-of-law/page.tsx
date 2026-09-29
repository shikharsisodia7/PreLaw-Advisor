import type { Metadata } from "next";
import Link from "next/link";
import { groupAreas, listAreas, taxonomyCounts } from "@/server/taxonomy";
import { AREA_SOURCES, TAXONOMY_RETRIEVED_ON } from "@/lib/taxonomy/practice-areas";
import { Band, PageMasthead, SectionIntro } from "@/components/editorial/layout";
import { DataFreshness, formatMonthYear, SourceBlock } from "@/components/editorial/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Areas of law",
  description:
    "A plain-language guide to legal practice areas: what lawyers in each field do, where they work, and which law schools publish programs in it.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function AreasPage({ searchParams }: { searchParams: SP }) {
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
          <form method="get" action="/areas-of-law" role="search">
            <label htmlFor="area-q" className="t-eyebrow text-fg-muted block">
              Find an area
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="area-q"
                name="q"
                defaultValue={q}
                placeholder="privacy, housing, patents…"
                className="border-fg bg-bg text-fg placeholder:text-fg-muted/80 h-11 min-w-0 flex-1 border px-3 text-[0.9375rem]"
              />
              <button className="bg-primary text-on-primary hover:bg-primary-strong h-11 px-5 text-[0.9375rem] font-semibold">
                Search
              </button>
            </div>
          </form>
        }
      />

      <Band flush innerClassName="py-10 sm:py-14">
        <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-28 lg:self-start">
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
                <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 font-serif text-lg">
                  {letters.map((l) => (
                    <li key={l}>
                      <a href={`#letter-${l}`} className="hover:text-primary">
                        {l}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </aside>

          <div className="min-w-0">
            {q ? (
              <p className="mb-6 text-[0.9375rem]">
                {groups.length
                  ? `Areas matching “${q}”. `
                  : `No area matches “${q}”. Try a broader word. `}
                <Link href="/areas-of-law" className="link">
                  Show all areas
                </Link>
              </p>
            ) : null}
            <ul>
              {groups.map((g, i) => {
                const letter = g.name[0]!.toUpperCase();
                const first =
                  !q && groups.findIndex((x) => x.name[0]!.toUpperCase() === letter) === i;
                return (
                  <li
                    key={g.slug}
                    id={first ? `letter-${letter}` : undefined}
                    className="border-rule grid gap-x-10 gap-y-3 border-t py-6 first:border-t-2 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
                  >
                    <div>
                      <h2 className="font-serif text-[1.5rem] leading-tight">
                        <Link href={`/areas-of-law/${g.slug}`} className="hover:text-primary">
                          {g.name}
                        </Link>
                      </h2>
                      {g.school_count ? (
                        <p className="t-meta num mt-1.5">
                          Verified programs at {g.school_count}{" "}
                          {g.school_count === 1 ? "school" : "schools"}
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <p className="text-fg-muted text-[1.0625rem]">{g.short_description}</p>
                      {g.children.length ? (
                        <ul className="mt-3 flex flex-wrap gap-x-2 gap-y-1 text-[0.9375rem]">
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
          </div>
        </div>
      </Band>

      <Band tone="fog" flush innerClassName="py-12">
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
