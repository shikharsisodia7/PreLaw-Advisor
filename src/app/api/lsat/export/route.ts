import { NextResponse } from "next/server";
import { buildLsatCsv } from "@/lib/lsat/csv";
import { todayIn } from "@/lib/deadlines";
import { getSessionUser } from "@/lib/session";
import { loadAttemptsAndSections } from "@/server/lsat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/lsat/export — the signed-in student's own LSAT attempts and section results as CSV.
 * Rows are read through withUserScope, so row-level security returns only this student's data.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { attempts, sections } = await loadAttemptsAndSections(user.id);
  const csv = buildLsatCsv(attempts, sections);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lsat-history-${todayIn()}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
