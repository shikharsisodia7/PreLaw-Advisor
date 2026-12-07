import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getCareer } from "@/server/careers";
import { findCareer } from "@/lib/careers/catalog";
import {
  EDUCATION_LABELS,
  familyLabel,
  PATHWAY_LABELS,
  REQUIRES_JD_LABELS,
  REQUIRES_LICENSE_LABELS,
} from "@/lib/careers/labels";
import { careerSettingLabel } from "@/lib/taxonomy/career-settings";
import { ButtonLink } from "@/components/ui/button";
import { Band, PageMasthead } from "@/components/editorial/layout";
import {
  DataFreshness,
  formatMonthYear,
  MetadataRow,
  PracticeAreaLink,
  SourceBlock,
} from "@/components/editorial/data";
import { NoLaborFigure, OutlookFigure, WageFigure } from "@/components/careers/labor";
import { RequirementBadges } from "@/components/careers/requirements";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCareer(slug);
  // Runs before streaming starts, so unknown slugs get a real 404 status.
  if (!data) notFound();
  return {
    title: `${data.career.title} — legal careers`,
    description: `${data.career.short_description} What the work involves, the education and licensing it needs, and verified official figures.`,
  };
}

function Section({
  id,
  title,
  children,
  wide = false,
}: {
  id: string;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={wide ? undefined : "max-w-[44rem]"}>
      <h2 id={`${id}-h`} className="t-h2">
        {title}
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function RuledList({ items, empty }: { items: string[]; empty: string }) {
  if (!items.length) return <p className="text-fg-muted text-[0.9375rem]">{empty}</p>;
  return (
    <ul className="rule-top">
      {items.map((w) => (
        <li key={w} className="border-border border-b py-3 text-[1.0625rem]">
          {w}
        </li>
      ))}
    </ul>
  );
}

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "responsibilities", label: "Responsibilities" },
  { id: "day", label: "An example day" },
  { id: "employers", label: "Employers and settings" },
  { id: "education", label: "Education" },
  { id: "licensing", label: "Licensing" },
  { id: "majors", label: "Undergraduate majors" },
  { id: "courses", label: "Law school courses" },
  { id: "clinics", label: "Clinics" },
  { id: "internships", label: "Internships" },
  { id: "skills", label: "Skills" },
  { id: "progression", label: "Career progression" },
  { id: "salary", label: "Salary" },
  { id: "outlook", label: "Job outlook" },
  { id: "areas", label: "Areas of law and schools" },
  { id: "related", label: "Related careers" },
  { id: "sources", label: "Official sources" },
];

export default async function CareerPage({ params }: { params: Params }) {
  const { slug } = await params;
  const data = await getCareer(slug);
  if (!data) notFound();
  const { career: c, aliases, areas, related, sources, labor, schools, schoolTotal } = data;
  const mapped = !!findCareer(c.slug)?.soc;
  const lawPath = c.requires_jd !== "not_required";

  return (
    <div>
      <PageMasthead
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/careers", label: "Legal careers" },
          { label: c.title },
        ]}
        eyebrow={familyLabel(c.family)}
        title={c.title}
        lead={c.short_description}
        actions={
          <>
            <ButtonLink href={`/careers/compare?c=${c.slug}`}>Compare with others</ButtonLink>
            <ButtonLink href="/careers" variant="secondary">
              All legal careers
            </ButtonLink>
          </>
        }
      />

      <Band flush innerClassName="py-10 sm:py-14">
        <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav
            aria-label="On this page"
            className="hidden lg:sticky lg:top-28 lg:block lg:self-start"
          >
            <p className="t-eyebrow text-fg border-rule border-b pb-2">On this page</p>
            <ul className="mt-3 space-y-1.5 text-[0.9375rem]">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-fg-muted hover:text-primary">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <article className="min-w-0 space-y-14">
            <section aria-label="Requirements at a glance" className="max-w-[44rem]">
              <RequirementBadges
                requiresJd={c.requires_jd}
                requiresLicense={c.requires_license}
                educationMinimum={c.education_minimum}
              />
              <MetadataRow
                className="mt-5"
                items={[
                  { label: "Pathway", value: PATHWAY_LABELS[c.pathway] },
                  { label: "J.D.", value: REQUIRES_JD_LABELS[c.requires_jd] },
                  {
                    label: "Law license (bar admission)",
                    value: REQUIRES_LICENSE_LABELS[c.requires_license],
                  },
                  {
                    label: "Typical minimum education",
                    value: EDUCATION_LABELS[c.education_minimum],
                  },
                  ...(c.certification
                    ? [
                        {
                          label: "Other credential",
                          value: (
                            <a href="#licensing" className="link">
                              Yes, see licensing and credentials
                            </a>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </section>

            <Section id="overview" title="Overview">
              <p className="text-[1.125rem] leading-[1.7]">{c.overview}</p>
              {aliases.length ? (
                <p className="t-meta mt-4">Also called: {aliases.join(", ")}.</p>
              ) : null}
            </Section>

            <Section id="responsibilities" title="Typical responsibilities">
              <RuledList items={c.responsibilities} empty="Not described yet." />
            </Section>

            <Section id="day" title="An example day">
              {c.example_day ? (
                <figure className="border-border-strong border-l-2 pl-4">
                  <figcaption className="t-eyebrow text-fg-muted">
                    Illustrative, not a real person
                  </figcaption>
                  <p className="mt-2 text-[1.0625rem] leading-[1.7]">{c.example_day}</p>
                </figure>
              ) : (
                <p className="text-fg-muted">Not described yet.</p>
              )}
              <p className="t-meta mt-3">
                Days vary widely by employer, seniority and the matters at hand.
              </p>
            </Section>

            <Section id="employers" title="Employers, settings and industries">
              <h3 className="t-h3">Typical employers</h3>
              <RuledList items={c.employers} empty="Not described yet." />
              <h3 className="t-h3 mt-8">Career settings</h3>
              {c.career_settings.length ? (
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[0.9375rem]">
                  {c.career_settings.map((s) => (
                    <li key={s}>
                      <Link href={`/careers?setting=${s}`} className="link">
                        {careerSettingLabel(s)}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-fg-muted mt-3">Not described yet.</p>
              )}
              <h3 className="t-h3 mt-8">Industries</h3>
              <p className="mt-3 text-[0.9375rem]">
                {c.industries.length ? c.industries.join(" · ") : "Not described yet."}
              </p>
              <p className="t-meta mt-4">
                A setting is where someone works; an industry is the part of the economy the
                employer belongs to. Neither is listed in any order of preference.
              </p>
            </Section>

            <Section id="education" title="Education">
              <p className="text-[1.0625rem] leading-[1.7]">
                {c.education_notes ?? "Not described yet."}
              </p>
              {c.other_degree ? (
                <p className="mt-4 text-[1.0625rem] leading-[1.7]">{c.other_degree}</p>
              ) : null}
              {c.experience ? (
                <p className="mt-4 text-[1.0625rem] leading-[1.7]">{c.experience}</p>
              ) : null}
              <p className="t-meta mt-4">
                An LL.M., a master&rsquo;s in legal studies (M.L.S., M.S.L. or J.M.) or another
                degree does not by itself qualify anyone to practise law.{" "}
                <Link href="/careers/pathways" className="link">
                  Pathways explained
                </Link>
              </p>
            </Section>

            <Section id="licensing" title="Licensing and credentials">
              <p className="text-[1.0625rem] leading-[1.7]">
                {c.licensing_notes ?? "Not described yet."}
              </p>
              {c.certification ? (
                <p className="mt-4 text-[1.0625rem] leading-[1.7]">{c.certification}</p>
              ) : null}
              {c.requires_license !== "not_required" ? (
                <p className="t-meta mt-4">
                  Bar admission rules differ by jurisdiction. Check the bar admission agency where
                  you plan to practise.
                </p>
              ) : null}
            </Section>

            <Section id="majors" title="Undergraduate majors">
              <p className="text-[1.0625rem] leading-[1.7]">
                {c.majors_note ?? "No particular major is listed as a prerequisite."}
              </p>
              <p className="t-meta mt-3">
                PreLaw Advisor never weighs or ranks an applicant by major.
              </p>
            </Section>

            <Section id="courses" title="Relevant law school courses">
              <RuledList
                items={c.law_courses}
                empty="Not applicable: this role does not go through law school."
              />
              {c.law_courses.length ? (
                <p className="t-meta mt-3">
                  Generic course names. Each school titles and schedules its courses differently.
                  {lawPath ? "" : " A J.D. is not required for this role."}
                </p>
              ) : null}
            </Section>

            <Section id="clinics" title="Clinics and experiential learning">
              <RuledList
                items={c.clinics}
                empty="Not applicable: law school clinics are not a usual route into this role."
              />
            </Section>

            <Section id="internships" title="Internships">
              <RuledList items={c.internships} empty="Not described yet." />
            </Section>

            <Section id="skills" title="Skills">
              <RuledList items={c.skills} empty="Not described yet." />
            </Section>

            <Section id="progression" title="Career progression">
              {c.progression.length ? (
                <ol className="rule-top">
                  {c.progression.map((p, i) => (
                    <li
                      key={p}
                      className="border-border grid grid-cols-[2rem_1fr] border-b py-3 text-[1.0625rem]"
                    >
                      <span className="num text-fg-muted">{i + 1}.</span>
                      <span>{p}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-fg-muted">Not described yet.</p>
              )}
              <p className="t-meta mt-3">One common sequence. Many people take other routes.</p>
            </Section>

            <Section id="salary" title="Salary">
              {labor ? (
                <WageFigure labor={labor} />
              ) : (
                <NoLaborFigure title={c.title} mapped={mapped} />
              )}
            </Section>

            <Section id="outlook" title="Job outlook">
              {labor ? (
                <OutlookFigure labor={labor} />
              ) : (
                <NoLaborFigure title={c.title} mapped={mapped} />
              )}
            </Section>

            <Section id="areas" title="Related areas of law and schools" wide>
              {areas.length ? (
                <div className="grid gap-x-10 sm:grid-cols-2">
                  {areas.map((a) => (
                    <PracticeAreaLink
                      key={a.slug}
                      slug={a.slug}
                      name={a.name}
                      description={a.short_description}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-fg-muted">No area of law is linked yet.</p>
              )}
              <h3 className="t-h3 mt-10">Schools with verified programs in these areas</h3>
              <p className="text-fg-muted mt-2 max-w-[44rem] text-[0.9375rem]">
                Listed only where a school&rsquo;s own website names a concentration, certificate,
                clinic, center or field placement in one of these areas, and a reviewer verified it.
                Alphabetical, not a ranking. A program is not required for this career.
              </p>
              {schools.length ? (
                <>
                  <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
                    {schools.map((s) => (
                      <li key={s.school_slug} className="border-border border-t py-3">
                        <Link href={`/schools/${s.school_slug}`} className="link font-semibold">
                          {s.school_name}
                        </Link>
                        <span className="t-meta block">
                          {[s.city, s.state].filter(Boolean).join(", ")}
                          {s.city || s.state ? " · " : ""}
                          {s.areas.join(", ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {schoolTotal > schools.length ? (
                    <p className="t-meta mt-3">
                      Showing {schools.length} of {schoolTotal} schools. See each area of law for
                      the full list.
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="border-border bg-band-warm mt-4 max-w-[44rem] rounded-lg border px-5 py-5">
                  <p className="font-semibold">No verified school programs yet</p>
                  <p className="text-fg-muted mt-1 text-sm">
                    No school program has been verified in these areas so far. That reflects what
                    has been reviewed, not what schools offer.
                  </p>
                </div>
              )}
            </Section>

            <Section id="related" title="Related careers" wide>
              {related.length ? (
                <ul className="grid gap-x-10 sm:grid-cols-2">
                  {related.map((r) => (
                    <li key={r.slug} className="border-border border-t py-4">
                      <Link
                        href={`/careers/${r.slug}`}
                        className="hover:text-primary font-serif text-[1.1875rem]"
                      >
                        {r.title}
                      </Link>
                      <span className="text-fg-muted mt-1 block text-sm">
                        {r.short_description}
                      </span>
                      <span className="t-meta mt-1 block">{REQUIRES_JD_LABELS[r.requires_jd]}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-fg-muted">No related careers are listed.</p>
              )}
            </Section>

            <div id="sources" className="max-w-[44rem]">
              <SourceBlock
                id="official-sources"
                title="Official sources"
                sources={sources.map((s) => ({
                  organization: s.organization,
                  title: s.title,
                  url: s.url,
                  retrieved: s.retrieved_on,
                }))}
              >
                Requirement notes repeat only what these official pages state. Descriptions, example
                days and course lists are PreLaw Advisor&rsquo;s own general writing.
              </SourceBlock>
              {!sources.length ? (
                <p className="text-fg-muted text-sm">No official source is recorded.</p>
              ) : null}
              <DataFreshness className="mt-6">
                Profile reviewed {formatMonthYear(sources[0]?.retrieved_on ?? c.updated_at)}.
              </DataFreshness>
            </div>
          </article>
        </div>
      </Band>
    </div>
  );
}
