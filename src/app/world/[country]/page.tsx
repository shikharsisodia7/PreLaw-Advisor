import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { schoolsInCountry } from "@/server/world";
import { Band, PageMasthead } from "@/components/editorial/layout";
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

export default async function CountryPage({
  params,
  searchParams,
}: {
  params: Promise<{ country: string }>;
  searchParams: Promise<{ list?: string }>;
}) {
  const { country } = await params;
  const { list } = await searchParams;
  const found = await schoolsInCountry(country);
  if (!found) notFound();
  const isUs = found.country.country_code === "US";
  const view = isUs && (list === "aba" || list === "other") ? list : "all";
  const schools = found.schools.filter((s) =>
    view === "aba" ? s.matched_slug : view === "other" ? !s.matched_slug : true,
  );
  const base = `/world/${found.country.slug}`;

  return (
    <div>
      <PageMasthead
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/world", label: "World" },
          { label: found.country.country_name },
        ]}
        eyebrow="Law schools by country"
        title={found.country.country_name}
        lead={`${schools.length} ${schools.length === 1 ? "school is" : "schools are"} listed for this country, ${found.country.with_website} with an official website.`}
      />
      <Band tone="plain">
        <DataFreshness className="max-w-3xl">
          {isUs
            ? "Schools marked “ABA list” are matched to a school on the ABA Council's current list and have a full profile in the directory. A school without the mark was not matched. It may be a school outside the ABA list, a closed school, or a school listed under a different name, and this page does not say whether another body accredits it."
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
                className="border-border-strong hover:border-fg aria-[current=page]:border-primary aria-[current=page]:bg-primary-soft rounded-md border px-3.5 py-1.5 text-sm font-semibold"
              >
                {label} <span className="text-fg-muted num">{n as number}</span>
              </Link>
            ))}
          </nav>
        ) : null}
        <ul className="border-border bg-surface mt-8 divide-y overflow-hidden rounded-xl border">
          {schools.map((s) => (
            <li key={s.id}>
              <Link
                href={`/world/school/${s.wikidata_id}`}
                className="hover:bg-band flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3.5"
              >
                <span className="font-bold">{s.name}</span>
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  {s.matched_slug ? <Badge tone="primary">ABA list</Badge> : null}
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
    </div>
  );
}
