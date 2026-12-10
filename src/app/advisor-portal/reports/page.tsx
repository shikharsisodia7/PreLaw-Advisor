import type { Metadata } from "next";
import { ROLE_LABELS, labelOf } from "@/lib/advising/labels";
import { SUPPRESSED_LABEL, SUPPRESSION_K } from "@/lib/advising/suppression";
import { getAdvisorReport, getInstitutionReport, requireAdvisorPage } from "@/server/advising";
import { ReportTables } from "@/components/advising/advising-ui";
import { PortalHeader } from "@/components/advising/portal-header";
import { buttonClass } from "@/components/ui/button";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

const PATH = "/advisor-portal/reports";

function InstitutionReportUnavailable({ isAdminRole }: Readonly<{ isAdminRole: boolean }>) {
  if (isAdminRole) {
    return (
      <p className="text-fg-muted text-sm">
        Not available yet: your profile has no institution. A PreLaw Advisor administrator sets the
        institution that defines this report.
      </p>
    );
  }
  return <p className="text-fg-muted text-sm">This report is not available for your role.</p>;
}

export default async function AdvisorReportsPage() {
  const { user, profile } = await requireAdvisorPage(PATH);
  const [cohort, institution] = await Promise.all([
    getAdvisorReport(user.id),
    getInstitutionReport(profile),
  ]);
  const isAdminRole = profile.role === "faculty_administrator";

  return (
    <div className="space-y-10">
      <PortalHeader
        title="Reports"
        description={`Counts of students only, never names. Every count below ${SUPPRESSION_K} (including zero) is shown as “${SUPPRESSED_LABEL}”, and when only one value in a table would be hidden, the next smallest is hidden too so it cannot be worked out by subtraction.`}
      />

      <WorkspaceSection
        id="cohort"
        title="Your students"
        description="Computed only from what your connected students chose to share with you. LSAT and application counts include only students who share that category."
        action={
          <a
            className={buttonClass("secondary", "sm")}
            href="/advisor-portal/reports/export?scope=cohort"
            download
          >
            Download CSV
          </a>
        }
      >
        <ReportTables sections={cohort} idPrefix="cohort" />
      </WorkspaceSection>

      <WorkspaceSection
        id="institution"
        title="Institution report"
        description={
          isAdminRole
            ? `Aggregates across every active advisor whose institution is ${profile.institution ?? "not set"}, from data students shared with one of those advisors.`
            : `Available to faculty administrators only. Your role is ${labelOf(ROLE_LABELS, profile.role)}.`
        }
        action={
          institution ? (
            <a
              className={buttonClass("secondary", "sm")}
              href="/advisor-portal/reports/export?scope=institution"
              download
            >
              Download CSV
            </a>
          ) : undefined
        }
      >
        {institution ? (
          <ReportTables sections={institution} idPrefix="institution" />
        ) : (
          <InstitutionReportUnavailable isAdminRole={isAdminRole} />
        )}
      </WorkspaceSection>
    </div>
  );
}
