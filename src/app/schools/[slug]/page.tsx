import type { Metadata } from "next";
import { RelatedResources } from "@/components/resources/related-resources";
import type { ResourceCategory } from "@/lib/resources/labels";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { publicExecute } from "@/lib/public-cache";
import { stateName } from "@/lib/geo";
import { getSessionUser } from "@/lib/session";
import {
  getSchoolBySlug,
  keyFactSources,
  SCHOOL_TABS,
  type SchoolTab,
  userContextForSchool,
} from "@/server/school";
import { AccreditationBadge } from "@/components/schools/accreditation-badge";
import { KeyFacts, ProfileBand, ProfileTabs } from "@/components/schools/profile-header";
import { SaveButton } from "@/components/schools/save-button";
import { CompareToggle, CompareTray } from "@/components/schools/compare-store";
import { safeExternalUrl } from "@/components/data/source";
import { ReportIssueLink } from "@/components/data/report-issue";
import { fmt } from "@/components/data/value";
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
import type { TabProps } from "@/components/school-tabs/shared";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const school = await getSchoolBySlug(slug);
  // Runs before streaming starts, so unknown slugs get a real 404 status.
  if (!school) notFound();
  const loc = [school.city, stateName(school.state)].filter(Boolean).join(", ");
  const where = loc ? ` (${loc})` : "";
  return {
    title: school.name,
    description: `Official ABA-reported admissions statistics, costs, employment and bar-passage outcomes for ${school.name}${where}, with sources.`,
  };
}

type Key = {
  stats_year: number | null;
  lsat_25: number | null;
  lsat_50: number | null;
  lsat_75: number | null;
  gpa_25: string | null;
  gpa_50: string | null;
  gpa_75: string | null;
  first_year_enrollment: number | null;
  ft_resident_tuition: string | null;
  ft_resident_per_credit: string | null;
  tuition_year: string | null;
  first_time_pass_pct: string | null;
  bar_class: number | null;
  bar_req_ft_lt_pct: string | null;
  employment_class: number | null;
};

type School = NonNullable<Awaited<ReturnType<typeof getSchoolBySlug>>>;
type Sources = Awaited<ReturnType<typeof keyFactSources>>;

function schoolTabHref(slug: string, t: string): string {
  const query = t === "overview" ? "" : `?tab=${t}`;
  return `/schools/${slug}${query}`;
}

const gpa = (v: string | null) => (v === null ? null : Number(v).toFixed(2));
const range = (lo: string | number | null, hi: string | number | null) =>
  lo !== null && hi !== null ? `25th–75th: ${lo}–${hi}` : undefined;

/** Full-time resident tuition, or the per-credit rate when only that is published. */
function tuitionValue(k: Key | undefined): ReactNode {
  if (k?.ft_resident_tuition) return fmt.usd(Number(k.ft_resident_tuition));
  if (k?.ft_resident_per_credit)
    return (
      <>
        {fmt.usd(Number(k.ft_resident_per_credit))}
        <span className="text-fg-muted text-sm font-semibold"> / credit</span>
      </>
    );
  return null;
}

/** The headline figures, each labelled with its class and source. */
function keyFactItems(k: Key | undefined, sources: Sources) {
  const classNote = k?.stats_year ? `Fall ${k.stats_year} entering class` : undefined;
  return [
    {
      label: "Median LSAT",
      value: k?.lsat_50 ?? null,
      detail: range(k?.lsat_25 ?? null, k?.lsat_75 ?? null),
      note: classNote,
      source: sources.get("admissions"),
    },
    {
      label: "Median GPA",
      value: gpa(k?.gpa_50 ?? null),
      detail: range(gpa(k?.gpa_25 ?? null), gpa(k?.gpa_75 ?? null)),
      note: classNote,
      source: sources.get("admissions"),
    },
    {
      label: "Resident tuition",
      value: tuitionValue(k),
      note: k?.tuition_year ? `Full-time, ${k.tuition_year}` : undefined,
      source: sources.get("tuition"),
    },
    {
      label: "Bar passage",
      value: k?.first_time_pass_pct ? fmt.pct(Number(k.first_time_pass_pct)) : null,
      note: k?.bar_class ? `First-time takers, ${k.bar_class} graduates` : "First-time takers",
      source: sources.get("bar"),
    },
    {
      label: "Employment",
      value: k?.bar_req_ft_lt_pct ? fmt.pct(Number(k.bar_req_ft_lt_pct)) : null,
      note: k?.employment_class
        ? `Full-time, long-term bar-required jobs, class of ${k.employment_class}`
        : "Full-time, long-term bar-required jobs",
      source: sources.get("employment"),
    },
    {
      label: "First-year class",
      value: k?.first_year_enrollment ? fmt.int(k.first_year_enrollment) : null,
      note: k?.stats_year ? `Enrolled fall ${k.stats_year}` : undefined,
      source: sources.get("admissions"),
    },
  ];
}

/** Accreditation, institution type, J.D. formats and listing status for the profile band. */
function profileFacts(school: School) {
  const formats = [
    school.offersFullTime ? "Full-time" : null,
    school.offersPartTime ? "Part-time" : null,
    school.offersDistanceJd ? "Distance education" : null,
  ].filter(Boolean);
  return [
    {
      label: "Accreditation",
      value: (
        <span className="inline-flex flex-wrap items-center gap-2">
          <AccreditationBadge status={school.accreditationStatus} />
          {school.approvalYear ? <span>since {school.approvalYear}</span> : null}
        </span>
      ),
    },
    ...(school.institutionType
      ? [
          {
            label: "Institution type",
            value: school.institutionType === "public" ? "Public" : "Private",
          },
        ]
      : []),
    ...(formats.length ? [{ label: "J.D. formats", value: `${formats.join(" and ")} J.D.` }] : []),
    ...(school.directoryStatus === "needs_review"
      ? [{ label: "Listing status", value: "Listing under review" }]
      : []),
  ];
}

export default async function SchoolPage({
  params,
  searchParams,
}: Readonly<{
  params: Params;
  searchParams: SP;
}>) {
  const { slug } = await params;
  const sp = await searchParams;
  const school = await getSchoolBySlug(slug);
  if (!school) notFound();
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const tabParam = one("tab");
  const tab: SchoolTab = SCHOOL_TABS.some((t) => t.key === tabParam)
    ? (tabParam as SchoolTab)
    : "overview";
  const [user, keyRows, sources] = await Promise.all([
    getSessionUser(),
    publicExecute<Key>(sql`
      select stats_year, lsat_25, lsat_50, lsat_75, gpa_25, gpa_50, gpa_75, first_year_enrollment, ft_resident_tuition,
        ft_resident_per_credit, tuition_year, first_time_pass_pct, bar_class, bar_req_ft_lt_pct,
        employment_class
      from school_directory where id = ${school.id}`),
    keyFactSources(school.id),
  ]);
  const k = keyRows.rows[0];
  const ctx = user ? await userContextForSchool(user.id, school.id) : null;
  const website = safeExternalUrl(school.websiteUrl);
  const tabHref = (t: string) => schoolTabHref(school.slug, t);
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

  return (
    <div className="pb-20">
      <ProfileBand
        name={school.name}
        location={location || "Location not reported in the school’s ABA report"}
        website={website}
        facts={profileFacts(school)}
        actions={
          <>
            <SaveButton
              slug={school.slug}
              schoolName={school.name}
              initialSaved={!!ctx?.saved}
              signedIn={!!user}
            />
            <CompareToggle slug={school.slug} name={school.name} />
            <Link
              href={`/schools/${school.slug}?tab=application`}
              className="pill-dark inline-flex h-10 items-center rounded-full px-5 text-sm font-bold hover:opacity-90"
            >
              {ctx?.applications.length ? "View my application" : "Add to my applications"}
            </Link>
          </>
        }
      />

      <KeyFacts
        items={keyFactItems(k, sources)}
        footnote={
          <>
            Latest verified values from ABA required disclosures. Each figure describes a different
            class, as labelled, and names its source. The employment share is PreLaw Advisor&rsquo;s
            arithmetic (full-time, long-term bar-passage-required positions ÷ total graduates), not
            an ABA-published figure. Every document behind this profile is listed under{" "}
            <Link href={tabHref("sources")} className="link">
              Sources
            </Link>
            .
          </>
        }
      />

      <ProfileTabs tabs={SCHOOL_TABS} current={tab} href={tabHref} />

      <div className="page-x pt-10">
        <TabBody tab={tab} common={common} />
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

/** The selected tab's content. */
/** Resource Library topics shown under a tab (general guidance, not about this school). */
const TAB_RESOURCES: Partial<Record<SchoolTab, ResourceCategory[]>> = {
  admissions: ["law_school_admissions", "lsat", "gre"],
  requirements: ["lsac_cas", "personal_statements", "recommendations", "supplemental_essays"],
  application: ["lsac_cas", "fee_waivers", "personal_statements"],
  costs: ["financial_aid", "scholarships"],
  bar: ["bar_admission", "character_fitness"],
};

function TabBody({ tab, common }: Readonly<{ tab: SchoolTab; common: TabProps }>) {
  return (
    <>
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
      {TAB_RESOURCES[tab] ? (
        <RelatedResources
          categories={TAB_RESOURCES[tab]}
          title="Official resources for this step"
          className="mt-10"
        />
      ) : null}
    </>
  );
}
