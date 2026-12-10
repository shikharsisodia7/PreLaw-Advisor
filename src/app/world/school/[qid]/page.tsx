import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { countrySlug, getWorldSchool, STATE_BAR_LABELS } from "@/server/world";
import { PageMasthead } from "@/components/editorial/layout";
import { Panel } from "@/components/ui/panel";
import { DataFreshness, MetadataRow, SourceBlock } from "@/components/editorial/data";
import { ButtonLink } from "@/components/ui/button";
import { safeExternalUrl } from "@/components/data/source";

export const dynamic = "force-dynamic";

const FACT_LABELS: Record<string, string> = {
  entry_qualification: "Entry qualification",
  admission_test: "Admission test",
  language_requirement: "Language requirement",
  recommendation_letters: "Recommendation letters",
  application_deadline: "Application deadline",
  application_fee: "Application fee",
  degree_awarded: "Degree awarded",
  programme_length: "Length of programme",
  application_route: "How to apply",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ qid: string }>;
}): Promise<Metadata> {
  const { qid } = await params;
  const found = await getWorldSchool(qid);
  if (!found) notFound();
  return { title: `${found.school.name}, ${found.school.country_name}` };
}

export default async function WorldSchoolPage({ params }: { params: Promise<{ qid: string }> }) {
  const { qid } = await params;
  const found = await getWorldSchool(qid);
  if (!found) notFound();
  const { school, facts } = found;
  const website = safeExternalUrl(school.website_url);
  const place = [school.city, school.country_name].filter(Boolean).join(", ");

  return (
    <div className="bg-band pb-20">
      <PageMasthead
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/world", label: "World" },
          { href: `/world/${countrySlug(school.country_name)}`, label: school.country_name },
          { label: school.name },
        ]}
        eyebrow={place}
        title={school.name}
        actions={
          <>
            {website ? (
              <ButtonLink
                href={website}
                variant="inverse"
                target="_blank"
                rel="noopener noreferrer"
              >
                Official website
                <ExternalLink className="h-4 w-4" aria-hidden />
                <span className="sr-only"> (opens in a new tab)</span>
              </ButtonLink>
            ) : null}
            {school.matched_slug ? (
              <ButtonLink href={`/schools/${school.matched_slug}`} variant="secondary">
                Full ABA-based profile
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <div className="page-x space-y-6 pt-8">
        <Panel id="about" title="What the record says" description="About this entry">
          <MetadataRow
            className="max-w-3xl border-y-0!"
            items={[
              { label: "Country", value: school.country_name },
              { label: "City or area", value: school.city ?? "Not stated in the source" },
              { label: "Founded", value: school.inception_year ?? "Not stated in the source" },
              ...(school.dissolved_year ? [{ label: "Closed", value: school.dissolved_year }] : []),
              { label: "Part of", value: school.parent_name ?? "Not stated in the source" },
              {
                label: "Official website",
                value: website ? (
                  <a href={website} target="_blank" rel="noopener noreferrer" className="link">
                    {website}
                  </a>
                ) : (
                  "Not stated in the source"
                ),
              },
              {
                label: "ABA list",
                value: school.matched_slug
                  ? `On the ABA Council's list of approved schools (${school.matched_name})`
                  : school.country_name === "United States"
                    ? "Not matched to a school on the ABA Council's current list"
                    : "Not applicable outside the United States",
              },
              ...(school.state_bar_category
                ? [
                    {
                      label: "State Bar",
                      value: (
                        <>
                          {STATE_BAR_LABELS[school.state_bar_category]}
                          {school.state_bar_note ? `. ${school.state_bar_note}` : ""}{" "}
                          {safeExternalUrl(school.state_bar_source) ? (
                            <a
                              href={safeExternalUrl(school.state_bar_source)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="link"
                            >
                              (State Bar of California)
                            </a>
                          ) : null}
                        </>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </Panel>

        <Panel
          id="adm"
          title="What this school says about applying"
          description="Facts appear here only when a reviewer has read them on the school’s own page and recorded the sentence that states them."
          flush={facts.length > 0}
        >
          {facts.length ? (
            <dl>
              {facts.map((f) => (
                <div
                  key={f.fact_key}
                  className="border-border grid gap-1 border-b px-5 py-4 last:border-b-0 sm:grid-cols-[13rem_1fr] sm:gap-6"
                >
                  <dt className="font-bold">{FACT_LABELS[f.fact_key] ?? f.fact_key}</dt>
                  <dd>
                    <p>{f.value}</p>
                    <blockquote className="text-fg-muted border-border mt-2 border-l-2 pl-3 text-sm">
                      “{f.evidence}”
                    </blockquote>
                    <a
                      href={safeExternalUrl(f.source_url) ?? "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link mt-1 inline-block text-sm"
                    >
                      School page
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-fg-muted max-w-3xl">
              Not recorded. This school&rsquo;s admissions page has not been read into the record
              yet, and nothing is filled in from elsewhere.{" "}
              {website ? (
                <>
                  Use the{" "}
                  <a href={website} target="_blank" rel="noopener noreferrer" className="link">
                    school&rsquo;s own website
                  </a>{" "}
                  for current requirements.
                </>
              ) : null}
            </p>
          )}
        </Panel>

        <div className="pt-4">
          <SourceBlock
            title="Sources"
            sources={[
              {
                organization: "Wikimedia Foundation",
                title: `Wikidata ${school.wikidata_id}`,
                url: school.source_url,
                retrieved: school.retrieved_at,
                note: `Released under ${school.source_license}. Lists that the school exists and where it is.`,
              },
              ...(website
                ? [
                    {
                      organization: school.name,
                      title: "Official website",
                      url: website,
                      note: "Linked from the Wikidata record.",
                    },
                  ]
                : []),
            ]}
          />
          <DataFreshness className="mt-6 max-w-3xl">
            Being listed says nothing about accreditation or quality, and PreLaw Advisor does not
            rank schools.{" "}
            <Link href="/methodology" className="link">
              How the data is gathered
            </Link>
            .
          </DataFreshness>
        </div>
      </div>
    </div>
  );
}
