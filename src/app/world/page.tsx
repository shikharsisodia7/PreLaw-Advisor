import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { listCountries, searchWorldSchools, worldSummary } from "@/server/world";
import { searchAllowed, TooManySearches } from "@/server/search-limit";
import { Band, PageMasthead, SectionIntro } from "@/components/editorial/layout";
import { DataFreshness, SourceBlock, StatStrip } from "@/components/editorial/data";
import { ButtonLink } from "@/components/ui/button";
import { safeExternalUrl } from "@/components/data/source";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Law schools around the world",
  description:
    "Law schools in over a hundred countries, each with its source, and admissions facts recorded only where the school's own page states them.",
};

export default async function WorldPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q: rawQ } = await searchParams;
  const q = (rawQ ?? "").trim().slice(0, 80);
  if (q && !(await searchAllowed("world"))) return <TooManySearches />;
  const [summary, countries, results] = await Promise.all([
    worldSummary(),
    listCountries(),
    q ? searchWorldSchools(q) : Promise.resolve([]),
  ]);

  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "World" }]}
        eyebrow="Explore"
        title="Law schools around the world"
        lead="Legal education is organized differently in every country. Some award the J.D., some an LL.B. straight from school, some a master's. This directory lists law schools worldwide, states where each entry comes from, and shows admissions facts only where the school's own page states them."
      />

      <Band tone="plain" flush innerClassName="py-10">
        <StatStrip
          columns={4}
          stats={[
            { label: "Law schools listed", value: summary.schools },
            { label: "Countries", value: summary.countries },
            {
              label: "With an official website",
              value: summary.with_website,
              note: "Linked from the school's page",
            },
            {
              label: "With admissions facts read",
              value: summary.with_facts,
              note: "Every other school shows “Not recorded”",
            },
          ]}
        />
        <div className="mt-8 max-w-3xl">
          <DataFreshness>
            This is a list of schools that exist and where they are, from the Wikidata community
            database. Coverage varies by country, so a missing school is not evidence that it does
            not exist. It is not a ranking, and appearing here says nothing about a school&rsquo;s
            accreditation. In the United States, schools outside the ABA list are labeled as such.
          </DataFreshness>
        </div>
      </Band>

      <Band tone="fog" labelledBy="find-h">
        <SectionIntro id="find-h" eyebrow="Search" title="Find a school or a place" />
        <form action="/world" method="get" role="search" className="mt-6 flex max-w-2xl gap-2">
          <label htmlFor="world-q" className="sr-only">
            Search by school, city or country
          </label>
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#4d5366]"
              aria-hidden
            />
            <input
              id="world-q"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Kenya, University of Nairobi, Toronto…"
              className="border-border-strong bg-surface text-fg h-12 w-full rounded-full border-2 py-0 pr-4 pl-12"
            />
          </div>
          <button className="pill-dark inline-flex h-12 items-center rounded-full px-6 font-bold hover:opacity-85">
            Search
          </button>
        </form>
        {q ? (
          <div className="mt-8">
            <h3 className="t-h3">
              {results.length
                ? `${results.length}${results.length === 60 ? "+" : ""} results for “${q}”`
                : `No schools match “${q}”`}
            </h3>
            <ul className="border-border bg-surface mt-4 divide-y overflow-hidden rounded-xl border">
              {results.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/world/school/${s.wikidata_id}`}
                    className="hover:bg-band flex flex-wrap items-baseline justify-between gap-x-4 px-5 py-3"
                  >
                    <span className="font-bold">{s.name}</span>
                    <span className="text-fg-muted text-sm">
                      {[s.city, s.country_name].filter(Boolean).join(", ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Band>

      <Band tone="plain" labelledBy="countries-h">
        <SectionIntro
          id="countries-h"
          eyebrow="By country"
          title={`${summary.countries} countries`}
          action={
            <ButtonLink href="/schools" variant="secondary">
              ABA-approved schools in depth
            </ButtonLink>
          }
        >
          <p>
            The United States has its own detailed directory built from ABA disclosures. Every other
            country is listed here.
          </p>
        </SectionIntro>
        <ul className="mt-8 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {countries.map((c) => (
            <li key={c.slug} className="border-border border-t">
              <Link
                href={`/world/${c.slug}`}
                className="hover:bg-band flex items-baseline justify-between gap-3 px-1 py-3"
              >
                <span className="font-bold">{c.country_name}</span>
                <span className="text-fg-muted text-sm">
                  {c.schools} {c.schools === 1 ? "school" : "schools"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Band>

      <Band tone="warm" flush innerClassName="py-10">
        <SourceBlock
          title="Source"
          sources={[
            {
              organization: "Wikimedia Foundation",
              title: "Wikidata: law schools, faculties of law and faculties of canon law",
              url: safeExternalUrl("https://www.wikidata.org/"),
              retrieved: summary.retrieved,
              note: "Released under CC0. Each school page links to its own Wikidata record.",
            },
          ]}
        />
      </Band>
    </div>
  );
}
