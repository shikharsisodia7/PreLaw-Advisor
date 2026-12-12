import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listStateBarSchools, schoolsInCountry, STATE_BAR_LABELS } from "@/server/world";
import { safeExternalUrl } from "@/components/data/source";
import { Band, PageMasthead, SectionIntro } from "@/components/editorial/layout";
import { ResultsHeader } from "@/components/explore/explore";
import { DataFreshness } from "@/components/editorial/data";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ country: string }>;
}): Promise<Metadata> {
  const { country } = await params;
  const found = await schoolsInCountry(country);
  if (!found) notFound();
  return {
    title: `Law schools in ${found.country.country_name}`,
    description: `${found.schools.length} law schools in ${found.country.country_name}, each with its source.`,
  };
}

/** Whether a school belongs in the chosen list: ABA-approved, other, or all. */
function inView(view: "all" | "aba" | "other", matchedSlug: string | null): boolean {
  if (view === "aba") return !!matchedSlug;
  if (view === "other") return !matchedSlug;
  return true;
}

export default async function CountryPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ country: string }>;
  searchParams: Promise<{ list?: string }>;
}>) {
  const { country } = await params;
  const { list } = await searchParams;
  const found = await schoolsInCountry(country);
  if (!found) notFound();
  const isUs = found.country.country_code === "US";
  const view = isUs && (list === "aba" || list === "other") ? list : "all";
  const schools = found.schools.filter((s) => inView(view, s.matched_slug));
  const base = `/world/${found.country.slug}`;
  const california = isUs ? await listStateBarSchools() : [];

  return (
    <div>
      <PageMasthead
        tone="slate"
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/world", label: "World" },
          { label: found.country.country_name },
        ]}
        eyebrow="Law schools by country"
        title={found.country.country_name}
        lead={`${schools.length} ${schools.length === 1 ? "school is" : "schools are"} listed for this country, ${found.country.with_website} with an official website.`}
      />
      <Band tone="plain" flush innerClassName="pt-8 pb-14">
        <DataFreshness className="max-w-3xl">
          {isUs
            ? "Schools marked “ABA list” are matched to a school on the ABA Council's current list and have a full profile in the directory. A school without the mark was not matched. It may be a school outside the ABA list, a closed school, or a school listed under a different name, and only the California schools listed below carry a State Bar classification. For any other state, this page does not say whether a state authority accredits a school."
            : "Entries come from Wikidata, so coverage varies. A school's absence does not mean it does not exist, and being listed says nothing about accreditation."}
        </DataFreshness>
        {isUs ? (
          <nav aria-label="Which schools" className="mt-6 flex flex-wrap gap-2">
            {[
              ["all", "All", found.schools.length],
              [
                "aba",
                "Matched to the ABA list",
                found.schools.filter((s) => s.matched_slug).length,
              ],
              ["other", "Not matched", found.schools.filter((s) => !s.matched_slug).length],
            ].map(([k, label, n]) => (
              <Link
                key={k as string}
                href={k === "all" ? base : `${base}?list=${k}`}
                aria-current={view === k ? "page" : undefined}
                className="border-border-strong hover:border-fg aria-[current=page]:bg-fg aria-[current=page]:text-bg aria-[current=page]:border-fg rounded-full border px-3.5 py-1.5 text-sm font-semibold"
              >
                {label} <span className="num opacity-75">{n as number}</span>
              </Link>
            ))}
          </nav>
        ) : null}
        <ResultsHeader
          className="mt-8"
          title={`${schools.length} ${schools.length === 1 ? "school" : "schools"}`}
          meta="Alphabetical. Being listed is not a ranking and says nothing about accreditation."
        />
        <ul className="divide-border divide-y">
          {schools.map((s) => (
            <li key={s.id}>
              <Link
                href={`/world/school/${s.wikidata_id}`}
                className="hover:bg-surface-muted flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1 py-3.5"
              >
                <span className="text-primary font-bold underline-offset-4 hover:underline">
                  {s.name}
                </span>
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  {s.matched_slug ? <Badge tone="primary">ABA list</Badge> : null}
                  {s.state_bar_category ? (
                    <Badge tone="neutral">{STATE_BAR_LABELS[s.state_bar_category]}</Badge>
                  ) : null}
                  {s.dissolved_year ? (
                    <Badge tone="warning">Closed {s.dissolved_year}</Badge>
                  ) : null}
                  {s.fact_count ? <Badge tone="success">Admissions facts read</Badge> : null}
                  <span className="text-fg-muted">{s.city ?? ""}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Band>
      {california.length ? (
        <Band tone="fog" labelledBy="ca-h">
          <SectionIntro
            id="ca-h"
            eyebrow="Outside the ABA list"
            title="California schools by State Bar classification"
          >
            <p>
              California lets people qualify for its bar through some schools the ABA does not
              approve. This is the State Bar of California&rsquo;s own grouping, copied as published
              (read {new Date(california[0]!.retrieved_at).toISOString().slice(0, 10)}). It is not a
              ranking, but the groups differ in what they mean for taking the bar exam, so check the
              State Bar&rsquo;s rules before enrolling.
            </p>
          </SectionIntro>
          {Object.entries(STATE_BAR_LABELS).map(([cat, label]) => {
            const group = california.filter((c) => c.category === cat);
            if (!group.length) return null;
            return (
              <div key={cat} className="mt-8">
                <h3 className="font-bold">{label.replace("California: ", "")}</h3>
                <ul className="border-border bg-surface mt-3 divide-y overflow-hidden rounded-lg border">
                  {group.map((c) => {
                    const site = safeExternalUrl(c.website_url);
                    return (
                      <li
                        key={c.id}
                        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3.5"
                      >
                        <span>
                          {c.wikidata_id ? (
                            <Link
                              href={`/world/school/${c.wikidata_id}`}
                              className="link font-bold"
                            >
                              {c.name}
                            </Link>
                          ) : (
                            <span className="font-bold">{c.name}</span>
                          )}
                          {c.branch_note ? (
                            <span className="text-fg-muted"> {c.branch_note}</span>
                          ) : null}
                          {c.marker_note ? (
                            <span className="text-fg-muted block text-sm">{c.marker_note}</span>
                          ) : null}
                        </span>
                        <span className="text-fg-muted flex items-center gap-3 text-sm">
                          {c.city}
                          {site ? (
                            <a
                              href={site}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="link"
                            >
                              Website
                            </a>
                          ) : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          <p className="text-fg-muted mt-6 text-sm">
            Source:{" "}
            <a
              href={california[0]!.source_url}
              className="link"
              target="_blank"
              rel="noopener noreferrer"
            >
              State Bar of California, Law Schools in California
            </a>
            .
          </p>
        </Band>
      ) : null}
    </div>
  );
}
