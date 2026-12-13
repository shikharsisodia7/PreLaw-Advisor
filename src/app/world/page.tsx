import type { Metadata } from "next";
import Link from "next/link";
import { listCountries, searchWorldSchools, worldSummary } from "@/server/world";
import { searchAllowed, TooManySearches } from "@/server/search-limit";
import { PageMasthead } from "@/components/editorial/layout";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { MastheadSearch, ResultsHeader } from "@/components/explore/explore";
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
}: Readonly<{
  searchParams: Promise<{ q?: string }>;
}>) {
  const { q: rawQ } = await searchParams;
  const q = (rawQ ?? "").trim().slice(0, 80);
  if (q && !(await searchAllowed("world"))) return <TooManySearches />;
  const [summary, countries, results] = await Promise.all([
    worldSummary(),
    listCountries(),
    q ? searchWorldSchools(q) : Promise.resolve([]),
  ]);
  const more = results.length === 60 ? "+" : "";

  return (
    <div className="pb-20">
      <PageMasthead
        tone="slate"
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "World" }]}
        eyebrow="Explore"
        title="Law schools around the world"
        lead="Legal education is organized differently in every country. Some award the J.D., some an LL.B. straight from school, some a master's. This directory lists law schools worldwide, states where each entry comes from, and shows admissions facts only where the school's own page states them."
        aside={
          <MastheadSearch
            action="/world"
            id="world-q"
            label="Search by school, city or country"
            defaultValue={q}
            placeholder="Kenya, University of Nairobi, Toronto…"
          />
        }
      />

      <div className="page-x pt-8">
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
        <DataFreshness className="mt-6 max-w-3xl">
          This is a list of schools that exist and where they are, from the Wikidata community
          database. Coverage varies by country, so a missing school is not evidence that it does not
          exist. It is not a ranking, and appearing here says nothing about a school&rsquo;s
          accreditation. In the United States, schools outside the ABA list are labeled as such.
        </DataFreshness>

        {q ? (
          <section aria-labelledby="results-h" className="mt-12">
            <ResultsHeader
              title={
                results.length
                  ? `${results.length}${more} results for “${q}”`
                  : `No schools match “${q}”`
              }
              meta={
                <>
                  {results.length === 60
                    ? "Showing the first 60. Add a city or country to narrow. "
                    : ""}
                  <Link href="/world" className="link">
                    Clear search
                  </Link>
                </>
              }
            />
            {results.length ? (
              <DataTable caption={`Schools matching “${q}”, by country then name.`} captionHidden>
                <thead>
                  <tr>
                    <Th>School</Th>
                    <Th>City</Th>
                    <Th>Country</Th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-muted">
                      <Td>
                        <Link
                          href={`/world/school/${s.wikidata_id}`}
                          className="link font-semibold"
                        >
                          {s.name}
                        </Link>
                      </Td>
                      <Td>{s.city ?? <span className="text-fg-muted">Not stated</span>}</Td>
                      <Td>{s.country_name}</Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            ) : (
              <EmptyState className="mt-6" title="Nothing matched that search">
                Try the country&rsquo;s English name, a city, or part of the school&rsquo;s name. A
                missing school is not evidence that it does not exist.
              </EmptyState>
            )}
          </section>
        ) : null}

        <section aria-labelledby="countries-h" className="mt-12">
          <ResultsHeader
            id="countries-h"
            title={`${summary.countries} countries`}
            meta="Alphabetical. The United States also has its own detailed directory built from ABA disclosures."
            controls={
              <ButtonLink href="/schools" variant="secondary" size="sm">
                ABA-approved schools in depth
              </ButtonLink>
            }
          />
          <DataTable
            caption="Countries, with how many schools each has in this directory."
            captionHidden
          >
            <thead>
              <tr>
                <Th>Country</Th>
                <Th className="text-right">Schools listed</Th>
                <Th className="text-right">With an official website</Th>
                <Th className="text-right">With admissions facts read</Th>
              </tr>
            </thead>
            <tbody>
              {countries.map((c) => (
                <tr key={c.slug} className="hover:bg-surface-muted">
                  <Td>
                    <Link href={`/world/${c.slug}`} className="link font-semibold">
                      {c.country_name}
                    </Link>
                  </Td>
                  <TdNum>{c.schools}</TdNum>
                  <TdNum>{c.with_website}</TdNum>
                  <TdNum>{c.with_facts}</TdNum>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </section>

        <div className="mt-12 max-w-3xl">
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
        </div>
      </div>
    </div>
  );
}
