import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { getDb } from "@/lib/db/client";
import { stateName } from "@/lib/geo";
import { getSessionUser } from "@/lib/session";
import {
  getSchoolBySlug,
  SCHOOL_TABS,
  type SchoolTab,
  userContextForSchool,
} from "@/server/school";
import { accreditationText } from "@/components/schools/accreditation-badge";
import { SaveButton } from "@/components/schools/save-button";
import { CompareToggle, CompareTray } from "@/components/schools/compare-store";
import { safeExternalUrl } from "@/components/data/source";
import { ReportIssueLink } from "@/components/data/report-issue";
import { fmt, Missing } from "@/components/data/value";
import { Breadcrumbs } from "@/components/editorial/layout";
import { StatStrip } from "@/components/editorial/data";
import { OverviewTab } from "@/components/school-tabs/overview";
import { AdmissionsTab } from "@/components/school-tabs/admissions";
import { RequirementsTab } from "@/components/school-tabs/requirements";
import { CostsTab } from "@/components/school-tabs/costs";
import { OutcomesTab } from "@/components/school-tabs/outcomes";
import { BarTab } from "@/components/school-tabs/bar";
import { ProgramsTab } from "@/components/school-tabs/programs";
import { AreasTab } from "@/components/school-tabs/areas";
import { ApplicationTab } from "@/components/school-tabs/application";
import { SourcesTab } from "@/components/school-tabs/sources";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const school = await getSchoolBySlug(slug);
  // Runs before streaming starts, so unknown slugs get a real 404 status.
  if (!school) notFound();
  const loc = [school.city, stateName(school.state)].filter(Boolean).join(", ");
  return {
    title: school.name,
    description: `Official ABA-reported admissions statistics, costs, employment and bar-passage outcomes for ${school.name}${loc ? ` (${loc})` : ""}, with sources.`,
  };
}

type Key = {
  stats_year: number | null;
  lsat_50: number | null;
  gpa_50: string | null;
  first_year_enrollment: number | null;
  ft_resident_tuition: string | null;
  ft_resident_per_credit: string | null;
  tuition_year: string | null;
  first_time_pass_pct: string | null;
  bar_class: number | null;
  bar_req_ft_lt_pct: string | null;
  employment_class: number | null;
};

export default async function SchoolPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SP;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const school = await getSchoolBySlug(slug);
  if (!school) notFound();
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const tabParam = one("tab");
  const tab: SchoolTab = SCHOOL_TABS.some((t) => t.key === tabParam)
    ? (tabParam as SchoolTab)
    : "overview";
  const [user, keyRows] = await Promise.all([
    getSessionUser(),
    getDb().execute<Key>(sql`
      select stats_year, lsat_50, gpa_50, first_year_enrollment, ft_resident_tuition,
        ft_resident_per_credit, tuition_year, first_time_pass_pct, bar_class, bar_req_ft_lt_pct,
        employment_class
      from school_directory where id = ${school.id}`),
  ]);
  const k = keyRows.rows[0];
  const ctx = user ? await userContextForSchool(user.id, school.id) : null;
  const website = safeExternalUrl(school.websiteUrl);
  const tabHref = (t: string) => `/schools/${school.slug}${t === "overview" ? "" : `?tab=${t}`}`;
  const common = {
    school,
    sp: {
      year: one("year"),
      cycle: one("cycle"),
      empYear: one("empYear"),
      barYear: one("barYear"),
    },
    ctx,
    signedIn: !!user,
  };
  const location = [school.city, stateName(school.state)].filter(Boolean).join(", ");
  const formats = [
    school.offersFullTime ? "Full-time" : null,
    school.offersPartTime ? "Part-time" : null,
    school.offersDistanceJd ? "Distance education" : null,
  ].filter(Boolean);
  const none = <Missing reason="not_published" className="text-base" />;

  return (
    <div className="pb-20">
      <header className="field-hero masthead">
        <div className="page-x pt-8 pb-8 sm:pt-10">
          <Breadcrumbs
            items={[
              { href: "/", label: "Home" },
              { href: "/schools", label: "Law schools" },
              { label: school.name },
            ]}
          />
          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div className="min-w-0">
              <p className="t-eyebrow text-field-accent">
                {location || "Location not published in the school’s ABA report"}
              </p>
              <h1 className="t-h1 mt-3">{school.name}</h1>
              <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-[0.9375rem]">
                <div>
                  <dt className="sr-only">Accreditation</dt>
                  <dd>
                    {accreditationText(school.accreditationStatus)}
                    {school.approvalYear ? ` since ${school.approvalYear}` : ""}
                  </dd>
                </div>
                {school.institutionType ? (
                  <div>
                    <dt className="sr-only">Institution type</dt>
                    <dd>{school.institutionType === "public" ? "Public" : "Private"}</dd>
                  </div>
                ) : null}
                {formats.length ? (
                  <div>
                    <dt className="sr-only">J.D. formats</dt>
                    <dd>{formats.join(" and ")} J.D.</dd>
                  </div>
                ) : null}
                {school.directoryStatus === "needs_review" ? (
                  <div>
                    <dt className="sr-only">Listing status</dt>
                    <dd>Listing under review</dd>
                  </div>
                ) : null}
                {website ? (
                  <div>
                    <dt className="sr-only">Website</dt>
                    <dd>
                      <a
                        href={website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold underline underline-offset-4"
                      >
                        Official website
                        <ExternalLink className="ml-1 inline h-3.5 w-3.5" aria-hidden />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>
            <div className="flex flex-wrap gap-2">
              <SaveButton
                slug={school.slug}
                schoolName={school.name}
                initialSaved={!!ctx?.saved}
                signedIn={!!user}
              />
              <CompareToggle slug={school.slug} name={school.name} />
              <Link
                href={`/schools/${school.slug}?tab=application`}
                className="pill-dark inline-flex h-10 items-center rounded-md px-5 text-sm font-bold hover:opacity-90"
              >
                {ctx?.applications.length ? "View my application" : "Add to my applications"}
              </Link>
            </div>
          </div>

          <StatStrip
            className="mt-10"
            stats={[
              {
                label: "Median LSAT",
                value: k?.lsat_50 ?? none,
                note: k?.stats_year ? `Fall ${k.stats_year} entering class` : undefined,
              },
              {
                label: "Median GPA",
                value: k?.gpa_50 ? Number(k.gpa_50).toFixed(2) : none,
                note: k?.stats_year ? `Fall ${k.stats_year} entering class` : undefined,
              },
              {
                label: "Resident tuition",
                value: k?.ft_resident_tuition ? (
                  fmt.usd(Number(k.ft_resident_tuition))
                ) : k?.ft_resident_per_credit ? (
                  <>
                    {fmt.usd(Number(k.ft_resident_per_credit))}
                    <span className="text-fg-muted text-base"> / credit</span>
                  </>
                ) : (
                  none
                ),
                note: k?.tuition_year ? `Full-time, ${k.tuition_year}` : undefined,
              },
              {
                label: "First-year class",
                value: k?.first_year_enrollment ? fmt.int(k.first_year_enrollment) : none,
                note: k?.stats_year ? `Enrolled fall ${k.stats_year}` : undefined,
              },
              {
                label: "Bar-required jobs",
                value: k?.bar_req_ft_lt_pct ? fmt.pct(Number(k.bar_req_ft_lt_pct)) : none,
                note: k?.employment_class
                  ? `Class of ${k.employment_class}, full-time long-term`
                  : undefined,
              },
              {
                label: "First-time bar passage",
                value: k?.first_time_pass_pct ? fmt.pct(Number(k.first_time_pass_pct)) : none,
                note: k?.bar_class ? `${k.bar_class} graduates` : undefined,
              },
            ]}
          />
          <p className="t-meta mt-4 max-w-4xl">
            Latest verified values from ABA required disclosures. Each dataset describes a different
            class, as labelled. The job share is PreLaw Advisor&rsquo;s arithmetic (full-time,
            long-term bar-passage-required positions ÷ total graduates), not an ABA-published
            figure.
          </p>
        </div>
      </header>

      <nav
        aria-label="School sections"
        className="bg-bg border-border-strong sticky top-[calc(var(--header-h,4rem)+0.25rem)] z-30 border-b [--header-h:4rem] lg:[--header-h:4.5rem]"
      >
        <div className="page-x relative overflow-x-auto">
          <ul className="flex min-w-max gap-x-7">
            {SCHOOL_TABS.map((t) => (
              <li key={t.key}>
                <Link
                  href={tabHref(t.key)}
                  aria-current={tab === t.key ? "page" : undefined}
                  className="text-fg-muted hover:text-fg aria-[current=page]:border-primary aria-[current=page]:text-fg inline-block border-b-[3px] border-transparent py-3.5 text-[0.9375rem] font-semibold"
                >
                  {t.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <div className="page-x pt-10">
        {tab === "overview" && <OverviewTab {...common} />}
        {tab === "admissions" && <AdmissionsTab {...common} />}
        {tab === "requirements" && <RequirementsTab {...common} />}
        {tab === "costs" && <CostsTab {...common} />}
        {tab === "outcomes" && <OutcomesTab {...common} />}
        {tab === "bar" && <BarTab {...common} />}
        {tab === "programs" && <ProgramsTab {...common} />}
        {tab === "areas" && <AreasTab {...common} />}
        {tab === "application" && <ApplicationTab {...common} />}
        {tab === "sources" && <SourcesTab {...common} />}
        <aside
          aria-label="Report a problem with this section"
          className="border-border bg-surface-muted mt-14 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-5 py-4"
        >
          <p className="text-fg-muted text-sm">
            See something wrong or out of date in this section? A reviewer checks every report
            against the official source.
          </p>
          <ReportIssueLink
            school={school.slug}
            section={tab}
            page={tabHref(tab)}
            label="Report an issue with this section"
            className="text-fg text-sm"
          />
        </aside>
      </div>
      <CompareTray />
    </div>
  );
}
