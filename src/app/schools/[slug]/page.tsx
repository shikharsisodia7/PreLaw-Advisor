import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, MapPin } from "lucide-react";
import { stateName } from "@/lib/geo";
import { getSessionUser } from "@/lib/session";
import {
  getSchoolBySlug,
  SCHOOL_TABS,
  type SchoolTab,
  userContextForSchool,
} from "@/server/school";
import { AccreditationBadge } from "@/components/schools/accreditation-badge";
import { SaveButton } from "@/components/schools/save-button";
import { CompareToggle, CompareTray } from "@/components/schools/compare-store";
import { safeExternalUrl } from "@/components/data/source";
import { Badge } from "@/components/ui/badge";
import { OverviewTab } from "@/components/school-tabs/overview";
import { AdmissionsTab } from "@/components/school-tabs/admissions";
import { RequirementsTab } from "@/components/school-tabs/requirements";
import { CostsTab } from "@/components/school-tabs/costs";
import { OutcomesTab } from "@/components/school-tabs/outcomes";
import { BarTab } from "@/components/school-tabs/bar";
import { ProgramsTab } from "@/components/school-tabs/programs";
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
  const user = await getSessionUser();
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="text-fg-muted mb-4 text-sm">
        <Link href="/schools" className="hover:text-fg hover:underline">
          Schools
        </Link>{" "}
        <span aria-hidden>/</span> <span className="text-fg">{school.name}</span>
      </nav>

      <header className="border-border mb-6 flex flex-col gap-4 border-b pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-1.5">
            <AccreditationBadge status={school.accreditationStatus} />
            {school.institutionType ? (
              <Badge>{school.institutionType === "public" ? "Public" : "Private"}</Badge>
            ) : null}
            {school.offersPartTime ? <Badge>Part-time program</Badge> : null}
            {school.offersDistanceJd ? <Badge>Distance-education J.D.</Badge> : null}
            {school.directoryStatus === "needs_review" ? (
              <Badge tone="warning">Listing under review</Badge>
            ) : null}
          </div>
          <h1 className="text-3xl font-semibold sm:text-4xl">{school.name}</h1>
          <p className="text-fg-muted mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-4 w-4" aria-hidden />
              {[school.city, stateName(school.state)].filter(Boolean).join(", ") ||
                "Location not published in the school's ABA report"}
            </span>
            {school.approvalYear ? <span>ABA approved {school.approvalYear}</span> : null}
            {website ? (
              <a
                href={website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary inline-flex items-center gap-1 hover:underline"
              >
                Official website <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            ) : null}
          </p>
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
            className="bg-primary text-on-primary hover:bg-primary-strong inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium"
          >
            {ctx?.applications.length ? "View my application" : "Add to my applications"}
          </Link>
        </div>
      </header>

      <nav aria-label="School sections" className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="border-border flex min-w-max gap-1 border-b">
          {SCHOOL_TABS.map((t) => (
            <li key={t.key}>
              <Link
                href={tabHref(t.key)}
                aria-current={tab === t.key ? "page" : undefined}
                className="text-fg-muted hover:text-fg aria-[current=page]:border-primary aria-[current=page]:text-fg inline-block border-b-2 border-transparent px-3 py-2.5 text-sm font-medium"
              >
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {tab === "overview" && <OverviewTab {...common} />}
      {tab === "admissions" && <AdmissionsTab {...common} />}
      {tab === "requirements" && <RequirementsTab {...common} />}
      {tab === "costs" && <CostsTab {...common} />}
      {tab === "outcomes" && <OutcomesTab {...common} />}
      {tab === "bar" && <BarTab {...common} />}
      {tab === "programs" && <ProgramsTab {...common} />}
      {tab === "application" && <ApplicationTab {...common} />}
      {tab === "sources" && <SourcesTab {...common} />}
      <CompareTray />
    </div>
  );
}
