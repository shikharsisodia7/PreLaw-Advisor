import type { Metadata } from "next";
import Link from "next/link";
import { careerAreaOptions, careerCounts, listCareers } from "@/server/careers";
import {
  groupByFamily,
  hasActiveFilters,
  MAX_COMPARE,
  parseCareerFilters,
  searchCareers,
} from "@/lib/careers/search";
import { EDUCATION_LABELS, PATHWAY_LABELS } from "@/lib/careers/labels";
import { Band, PageMasthead } from "@/components/editorial/layout";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { ConceptExplainer } from "@/components/careers/explainer";
import { CareerFilterForm } from "@/components/careers/filters";
import { RequirementBadges } from "@/components/careers/requirements";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Legal careers",
  description:
    "Roles in and around the law, with and without a J.D.: what each job involves, the education and licensing it needs, and verified official pay and outlook figures.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function CareersPage({ searchParams }: { searchParams: SP }) {
  const filters = parseCareerFilters(await searchParams);
  const [all, areas, counts] = await Promise.all([
    listCareers(),
    careerAreaOptions(),
    careerCounts(),
  ]);
  const results = searchCareers(all, filters);
  const groups = groupByFamily(results);
  const filtered = !!filters.q || hasActiveFilters(filters);

  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Legal careers" }]}
        eyebrow="Explore"
        title="Legal careers"
        lead={
          counts.total
            ? `${counts.total} roles in and around the law. ${counts.non_jd} of them do not require a J.D., and ${counts.no_license} do not require a law license. Each profile explains the work, the education and licensing it needs, and official pay and outlook figures where they exist.`
            : "Roles in and around the law, with and without a J.D."
        }
        actions={
          <>
            <ButtonLink href="/careers/pathways">J.D. and non-J.D. pathways</ButtonLink>
            <ButtonLink href="/careers/compare" variant="secondary">
              Compare careers
            </ButtonLink>
          </>
        }
      />

      <Band flush innerClassName="py-10 sm:py-14">
        <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-28 lg:self-start">
            <CareerFilterForm filters={filters} areas={areas} />
          </aside>

          <div className="min-w-0">
            <ConceptExplainer className="mb-10" />

            {!all.length ? (
              <EmptyState title="The career catalog has not been published yet">
                An administrator needs to run <code>npm run data:careers</code> to load it.
              </EmptyState>
            ) : !results.length ? (
              <EmptyState
                title="No careers match these filters"
                action={
                  <Link href="/careers" className="link text-sm">
                    Clear all filters
                  </Link>
                }
              >
                Try fewer filters or a broader word.
              </EmptyState>
            ) : (
              <form method="get" action="/careers/compare" aria-labelledby="results-h">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <h2 id="results-h" className="t-h3" aria-live="polite">
                    {filtered
                      ? `${results.length} ${results.length === 1 ? "career matches" : "careers match"}`
                      : `All ${results.length} careers`}
                  </h2>
                  <button
                    type="submit"
                    className="border-fg text-fg hover:bg-fg hover:text-bg h-10 rounded-md border px-4 text-sm font-semibold"
                  >
                    Compare selected (up to {MAX_COMPARE})
                  </button>
                </div>
                <p className="t-meta mt-2">
                  {filters.q
                    ? "Ordered by how closely the title and description match your words."
                    : "Grouped by career family. Order within a family is not a ranking."}{" "}
                  Tick up to {MAX_COMPARE} careers to compare them side by side.
                </p>

                {groups.map((g) => (
                  <section key={g.family} aria-labelledby={`fam-${g.family}`} className="mt-10">
                    <h3 id={`fam-${g.family}`} className="t-h2">
                      {g.label}
                    </h3>
                    <p className="text-fg-muted mt-2 text-[0.9375rem]">{g.description}</p>
                    <ul className="mt-4">
                      {g.items.map((c) => (
                        <li
                          key={c.slug}
                          className="border-border grid gap-x-6 gap-y-2 border-t py-5 sm:grid-cols-[minmax(0,1fr)_auto]"
                        >
                          <div className="min-w-0">
                            <h4 className="font-serif text-[1.3125rem] leading-snug">
                              <Link href={`/careers/${c.slug}`} className="hover:text-primary">
                                {c.title}
                              </Link>
                            </h4>
                            <p className="text-fg-muted mt-1 text-[0.9375rem]">
                              {c.shortDescription}
                            </p>
                            <RequirementBadges
                              className="mt-3"
                              requiresJd={c.requiresJd}
                              requiresLicense={c.requiresLicense}
                            />
                            <p className="t-meta mt-2">
                              {PATHWAY_LABELS[c.pathway]} · Typical minimum education:{" "}
                              {EDUCATION_LABELS[c.educationMinimum]}
                            </p>
                          </div>
                          <div className="sm:pt-1">
                            <label className="inline-flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                name="c"
                                value={c.slug}
                                className="accent-primary h-4 w-4"
                              />
                              Compare
                              <span className="sr-only"> {c.title}</span>
                            </label>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </form>
            )}
          </div>
        </div>
      </Band>
    </div>
  );
}
