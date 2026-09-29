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

export default async function CountryPage({ params }: { params: Promise<{ country: string }> }) {
  const { country } = await params;
  const found = await schoolsInCountry(country);
  if (!found) notFound();
  const { schools } = found;
  const isUs = found.country.country_code === "US";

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
            ? "Schools marked “ABA list” are approved by the ABA Council and have a full profile in the directory. Schools without the mark are not on the ABA Council's list of approved schools; this page does not say whether another body accredits them."
            : "Entries come from Wikidata, so coverage varies. A school's absence does not mean it does not exist, and being listed says nothing about accreditation."}
        </DataFreshness>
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
