import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import { getAdvisorStudent, requireAdvisorPage } from "@/server/advising";
import { ReadinessReport, ReportToolbar } from "@/components/advising/student-report";

export const metadata: Metadata = { title: "Application readiness" };
export const dynamic = "force-dynamic";

const ID = /^[A-Za-z0-9_-]{1,200}$/;

/**
 * A print-ready application-readiness report for one student. Read on every request under the advisor's RLS
 * scope (getAdvisorStudent), so a revoked scope or an ended connection is gone from the next
 * load; without an active connection the page is a 404. "Save as PDF" in the print dialog
 * exports it.
 */
export default async function ReadinessReportPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id: raw } = await params;
  const studentId = decodeURIComponent(raw);
  if (!ID.test(studentId)) notFound();
  const { user, profile } = await requireAdvisorPage(`/advisor-portal/students/${raw}/readiness`);
  const s = await getAdvisorStudent(user.id, studentId);
  if (!s) notFound();
  return (
    <div className="space-y-6">
      <ReportToolbar studentId={studentId} current="readiness" />
      <ReadinessReport
        s={s}
        advisorName={profile.displayName}
        tz={DEFAULT_TIME_ZONE}
        today={todayIn(DEFAULT_TIME_ZONE)}
      />
    </div>
  );
}
