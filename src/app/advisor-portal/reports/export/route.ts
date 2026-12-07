import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/session";
import { reportCsv } from "@/lib/advising/report";
import { getActiveAdvisor, getAdvisorReport, getInstitutionReport } from "@/server/advising";

export const runtime = "nodejs";

/**
 * GET /advisor-portal/reports/export?scope=cohort|institution
 * The suppressed aggregate table only, as CSV. Re-checks the session and an active advisor
 * profile (the portal layout does not run for route handlers).
 */
export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const profile = await getActiveAdvisor(user.id);
  if (!profile) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const scope = req.nextUrl.searchParams.get("scope") === "institution" ? "institution" : "cohort";
  const sections =
    scope === "institution" ? await getInstitutionReport(profile) : await getAdvisorReport(user.id);
  if (!sections) return NextResponse.json({ error: "Not available." }, { status: 404 });
  return new NextResponse(reportCsv(sections), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="advising-${scope}-report.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
