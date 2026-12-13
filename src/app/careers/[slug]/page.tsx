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
import { formatOutlook, formatWage } from "@/lib/careers/format";
import { ButtonLink } from "@/components/ui/button";
import { RelatedResources } from "@/components/resources/related-resources";
import { Panel } from "@/components/ui/panel";
import { DataTable, Td, Th } from "@/components/ui/table";
import { PageMasthead } from "@/components/editorial/layout";
import {
  DataFreshness,
  formatMonthYear,
  MetadataRow,
  PracticeAreaLink,
  SourceBlock,
} from "@/components/editorial/data";
import { LaborFigures, NoLaborFigure } from "@/components/careers/labor";
import { KeyFacts, OnThisPage } from "@/components/explore/explore";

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

/** A subsection inside a panel, with its own anchor. */
function Sub({
  id,
  title,
  children,
  first = false,
}: Readonly<{
  id?: string;
  title: string;
  children: ReactNode;
  first?: boolean;
}>) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-h` : undefined}
      className={first ? "scroll-mt-44" : "border-border mt-6 scroll-mt-44 border-t pt-5"}
    >
      <h3 id={id ? `${id}-h` : undefined} className="text-base font-bold">
        {title}
      </h3>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

function RuledList({
  items,
  empty,
  columns = false,
}: Readonly<{
  items: string[];
  empty: string;
  columns?: boolean;
}>) {
  if (!items.length) return <p className="text-fg-muted text-[0.9375rem]">{empty}</p>;
  return (
    <ul className={columns ? "grid gap-x-8 sm:grid-cols-2" : undefined}>
      {items.map((w) => (
        <li key={w} className="border-border border-b py-2.5 text-[0.9375rem] last:border-b-0">
          {w}
        </li>
      ))}
    </ul>
  );
}

function Para({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="max-w-[46rem] text-[1rem] leading-[1.7]">{children}</p>;
}

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "work", label: "The work" },
  { id: "employers", label: "Employers and settings" },
  { id: "education", label: "Education and licensing" },
  { id: "preparation", label: "Preparing in law school" },
  { id: "skills", label: "Skills and progression" },
  { id: "pay", label: "Salary and job outlook" },
  { id: "areas", label: "Areas of law and schools" },
  { id: "related", label: "Related careers" },
  { id: "organizations", label: "Professional organizations" },
  { id: "sources", label: "Official sources" },
];

type CareerData = NonNullable<Awaited<ReturnType<typeof getCareer>>>;

/** The requirement and pay facts shown beside the masthead. */
function keyFactItems(c: CareerData["career"], labor: CareerData["labor"]) {
  return [
    { label: "J.D. required?", value: REQUIRES_JD_LABELS[c.requires_jd] },
    {
      label: "Bar license required?",
      value: REQUIRES_LICENSE_LABELS[c.requires_license],
    },
    {
      label: "Typical minimum education",
      value: EDUCATION_LABELS[c.education_minimum],
    },
    {
      label: "Median annual wage",
      value: labor ? formatWage(labor.median_annual_wage) : "Not reported",
      note: labor?.median_annual_wage ? `Reference period: ${labor.reference_period}` : undefined,
    },
    {
      label: "Job outlook",
      value: labor ? formatOutlook(labor) : "Not reported",
    },
  ];
}

export default async function CareerPage({ params }: Readonly<{ params: Params }>) {
  const { slug } = await params;
  const data = await getCareer(slug);
  if (!data) notFound();
  const { career: c, aliases, areas, related, sources, labor, schools, schoolTotal } = data;
  const mapped = !!findCareer(c.slug)?.soc;
  const lawPath = c.requires_jd !== "not_required";

  return (
    <div className="bg-band pb-20">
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
        aside={
          <KeyFacts
            title="Requirements at a glance"
            items={keyFactItems(c, labor)}
            footer={
              <a
                href="#pay"
                className="text-primary hover:text-primary-strong font-semibold underline underline-offset-4"
              >
                {labor ? "Source and period for each figure" : "Why no figure is shown"}
              </a>
            }
          />
        }
      />

      <div className="page-x grid gap-x-10 gap-y-6 pt-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <OnThisPage sections={SECTIONS} />

        <article className="min-w-0 space-y-6">
          <Panel id="overview" title="Overview">
            <Para>{c.overview}</Para>
            {aliases.length ? (
              <p className="t-meta mt-3">Also called: {aliases.join(", ")}.</p>
            ) : null}
            <MetadataRow
              className="mt-5"
              items={[
                { label: "Pathway", value: PATHWAY_LABELS[c.pathway] },
                { label: "Career family", value: familyLabel(c.family) },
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
          </Panel>

          <Panel id="work" title="The work">
            <Sub id="responsibilities" title="Typical responsibilities" first>
              <RuledList items={c.responsibilities} empty="Not described yet." columns />
            </Sub>
            <Sub id="day" title="An example day">
              {c.example_day ? (
                <figure className="border-border-strong border-l-2 pl-4">
                  <figcaption className="t-eyebrow text-fg-muted">
                    Illustrative, not a real person
                  </figcaption>
                  <p className="mt-2 max-w-[46rem] text-[1rem] leading-[1.7]">{c.example_day}</p>
                </figure>
              ) : (
                <p className="text-fg-muted">Not described yet.</p>
              )}
              <p className="t-meta mt-3">
                Days vary widely by employer, seniority and the matters at hand.
              </p>
            </Sub>
          </Panel>

          <Panel id="employers" title="Employers, settings and industries">
            <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
              <div>
                <h3 className="text-base font-bold">Typical employers</h3>
                <div className="mt-2">
                  <RuledList items={c.employers} empty="Not described yet." />
                </div>
              </div>
              <div className="space-y-6">
                <SettingsAndIndustries settings={c.career_settings} industries={c.industries} />
              </div>
            </div>
            <p className="t-meta mt-5">
              A setting is where someone works; an industry is the part of the economy the employer
              belongs to. Neither is listed in any order of preference.
            </p>
          </Panel>

          <Panel id="education" title="Education and licensing">
            <Sub title="Education" first>
              <div className="space-y-3">
                <Para>{c.education_notes ?? "Not described yet."}</Para>
                {c.other_degree ? <Para>{c.other_degree}</Para> : null}
                {c.experience ? <Para>{c.experience}</Para> : null}
              </div>
              <p className="t-meta mt-3">
                An LL.M., a master&rsquo;s in legal studies (M.L.S., M.S.L. or J.M.) or another
                degree does not by itself qualify anyone to practise law.{" "}
                <Link href="/careers/pathways" className="link">
                  Pathways explained
                </Link>
              </p>
            </Sub>
            <Sub id="licensing" title="Licensing and credentials">
              <LicensingNotes
                notes={c.licensing_notes}
                certification={c.certification}
                barRequired={c.requires_license !== "not_required"}
              />
            </Sub>
            <Sub id="majors" title="Undergraduate majors">
              <Para>{c.majors_note ?? "No particular major is listed as a prerequisite."}</Para>
              <p className="t-meta mt-2">
                PreLaw Advisor never weighs or ranks an applicant by major.
              </p>
            </Sub>
          </Panel>

          <Panel id="preparation" title="Preparing in law school and beyond">
            <div className="grid gap-x-8 gap-y-6 md:grid-cols-3">
              <section id="courses" aria-labelledby="courses-h" className="scroll-mt-44">
                <h3 id="courses-h" className="text-base font-bold">
                  Relevant law school courses
                </h3>
                <div className="mt-2">
                  <RuledList
                    items={c.law_courses}
                    empty="Not applicable: this role does not go through law school."
                  />
                </div>
                {c.law_courses.length ? <CoursesNote lawPath={lawPath} /> : null}
              </section>
              <section id="clinics" aria-labelledby="clinics-h" className="scroll-mt-44">
                <h3 id="clinics-h" className="text-base font-bold">
                  Clinics and experiential learning
                </h3>
                <div className="mt-2">
                  <RuledList
                    items={c.clinics}
                    empty="Not applicable: law school clinics are not a usual route into this role."
                  />
                </div>
              </section>
              <section id="internships" aria-labelledby="internships-h" className="scroll-mt-44">
                <h3 id="internships-h" className="text-base font-bold">
                  Internships
                </h3>
                <div className="mt-2">
                  <RuledList items={c.internships} empty="Not described yet." />
                </div>
                <p className="t-meta mt-2">
                  <Link href="/experience" className="link">
                    Find verified experiences in the Experience Finder
                  </Link>
                </p>
              </section>
            </div>
          </Panel>

          <Panel id="skills" title="Skills and career progression">
            <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
              <div>
                <h3 className="text-base font-bold">Skills</h3>
                <div className="mt-2">
                  <RuledList items={c.skills} empty="Not described yet." />
                </div>
              </div>
              <div id="progression" className="scroll-mt-44">
                <h3 className="text-base font-bold">Career progression</h3>
                <Progression steps={c.progression} />
                <p className="t-meta mt-2">One common sequence. Many people take other routes.</p>
              </div>
            </div>
          </Panel>

          <Panel
            id="pay"
            title="Salary and job outlook"
            description="Verified figures from the Bureau of Labor Statistics and O*NET only, each with its period and source."
          >
            {labor ? (
              <LaborFigures labor={labor} />
            ) : (
              <NoLaborFigure title={c.title} mapped={mapped} />
            )}
          </Panel>

          <Panel id="areas" title="Related areas of law and schools">
            <AreasAndSchools areas={areas} schools={schools} schoolTotal={schoolTotal} />
          </Panel>

          <Panel id="related" title="Related careers" flush>
            <RelatedCareers related={related} />
          </Panel>

          <div id="organizations" className="scroll-mt-44">
            <RelatedResources
              categories={["legal_careers"]}
              organizationTypes={["professional_association"]}
              limit={8}
              title="Professional organizations"
              description="Bar associations and professional groups from the Resource Library. They serve law students and lawyers generally and are not specific to this role or listed in any order of preference."
            />
          </div>

          <section id="sources" aria-label="Official sources" className="scroll-mt-44 pt-4">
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
          </section>
        </article>
      </div>
    </div>
  );
}

function SettingsAndIndustries({
  settings,
  industries,
}: Readonly<{ settings: CareerData["career"]["career_settings"]; industries: string[] }>) {
  return (
    <>
      <div>
        <h3 className="text-base font-bold">Career settings</h3>
        {settings.length ? (
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-[0.9375rem]">
            {settings.map((s) => (
              <li key={s}>
                <Link href={`/careers?setting=${s}`} className="link">
                  {careerSettingLabel(s)}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted mt-2">Not described yet.</p>
        )}
      </div>
      <div>
        <h3 className="text-base font-bold">Industries</h3>
        <p className="mt-2 text-[0.9375rem]">
          {industries.length ? industries.join(" · ") : "Not described yet."}
        </p>
      </div>
    </>
  );
}

function Progression({ steps }: Readonly<{ steps: string[] }>) {
  return (
    <>
      {steps.length ? (
        <ol className="mt-2">
          {steps.map((p, i) => (
            <li
              key={p}
              className="border-border grid grid-cols-[2rem_1fr] border-b py-2.5 text-[0.9375rem] last:border-b-0"
            >
              <span className="num text-fg-muted">{i + 1}.</span>
              <span>{p}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-fg-muted mt-2">Not described yet.</p>
      )}
    </>
  );
}

function AreasAndSchools({
  areas,
  schools,
  schoolTotal,
}: Readonly<Pick<CareerData, "areas" | "schools" | "schoolTotal">>) {
  return (
    <>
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
      <h3 className="mt-8 text-base font-bold">Schools with verified programs in these areas</h3>
      <p className="text-fg-muted mt-1 max-w-[46rem] text-sm">
        Listed only where a school&rsquo;s own website names a concentration, certificate, clinic,
        center or field placement in one of these areas, and a reviewer verified it. Alphabetical,
        not a ranking. A program is not required for this career.
      </p>
      {schools.length ? (
        <>
          <DataTable
            className="mt-4"
            caption="Schools with verified programs in the related areas, alphabetical."
            captionHidden
          >
            <thead>
              <tr>
                <Th>School</Th>
                <Th>Location</Th>
                <Th>Verified programs in</Th>
              </tr>
            </thead>
            <tbody>
              {schools.map((s) => (
                <tr key={s.school_slug}>
                  <Td>
                    <Link href={`/schools/${s.school_slug}`} className="link font-semibold">
                      {s.school_name}
                    </Link>
                  </Td>
                  <Td>{[s.city, s.state].filter(Boolean).join(", ") || "Not reported"}</Td>
                  <Td>{s.areas.join(", ")}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {schoolTotal > schools.length ? (
            <p className="t-meta mt-3">
              Showing {schools.length} of {schoolTotal} schools. See each area of law for the full
              list.
            </p>
          ) : null}
        </>
      ) : (
        <div className="border-border bg-surface-muted mt-4 rounded-lg border px-5 py-4">
          <p className="font-semibold">No verified school programs yet</p>
          <p className="text-fg-muted mt-1 text-sm">
            No school program has been verified in these areas so far. That reflects what has been
            reviewed, not what schools offer.
          </p>
        </div>
      )}
    </>
  );
}

function RelatedCareers({ related }: Readonly<Pick<CareerData, "related">>) {
  return (
    <>
      {related.length ? (
        <DataTable
          caption="Related careers and whether each needs a J.D."
          captionHidden
          className="border-y-0!"
        >
          <thead>
            <tr>
              <Th>Career</Th>
              <Th>What it is</Th>
              <Th>J.D.</Th>
            </tr>
          </thead>
          <tbody>
            {related.map((r) => (
              <tr key={r.slug}>
                <Td className="min-w-[11rem]">
                  <Link href={`/careers/${r.slug}`} className="link font-semibold">
                    {r.title}
                  </Link>
                </Td>
                <Td className="text-fg-muted">{r.short_description}</Td>
                <Td className="min-w-[9rem]">{REQUIRES_JD_LABELS[r.requires_jd]}</Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      ) : (
        <p className="text-fg-muted px-5 py-4 sm:px-6">No related careers are listed.</p>
      )}
    </>
  );
}

function LicensingNotes({
  notes,
  certification,
  barRequired,
}: Readonly<{ notes: string | null; certification: string | null; barRequired: boolean }>) {
  return (
    <>
      <div className="space-y-3">
        <Para>{notes ?? "Not described yet."}</Para>
        {certification ? <Para>{certification}</Para> : null}
      </div>
      {barRequired ? (
        <p className="t-meta mt-3">
          Bar admission rules differ by jurisdiction. Check the bar admission agency where you plan
          to practise.{" "}
          <Link href="/bar-admission" className="link">
            Bar admission by jurisdiction
          </Link>
        </p>
      ) : null}
    </>
  );
}

function CoursesNote({ lawPath }: Readonly<{ lawPath: boolean }>) {
  return (
    <p className="t-meta mt-2">
      Generic course names. Each school titles and schedules its courses differently.
      {lawPath ? "" : " A J.D. is not required for this role."}
    </p>
  );
}
