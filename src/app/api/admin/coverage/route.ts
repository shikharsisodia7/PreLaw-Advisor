import { NextResponse, type NextRequest } from "next/server";
import { buildCoverageReport, COVERAGE_DIMENSIONS, DIMENSION_LABELS } from "@/ingest/coverage";
import { COVERAGE_STATE_LABELS } from "@/ingest/coverage-states";
import { getDb } from "@/lib/db/client";
import { csvDownload, jsonDownload, toCsv } from "@/lib/csv";
import { checkAdmin } from "@/lib/session";

export const runtime = "nodejs";

/**
 * GET /api/admin/coverage?format=csv|json — the live coverage report for administrators.
 * The CSV has one row per school and dimension with the state, its reason and, where the state
 * is stored, its source URL and when and by whom it was determined, so a
 * spreadsheet shows exactly what is verified, explained or still missing.
 */
export async function GET(req: NextRequest) {
  const res = await checkAdmin();
  if (!res.ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const report = await buildCoverageReport(getDb());
  const stamp = report.generatedAt.slice(0, 10);
  if (req.nextUrl.searchParams.get("format") === "json")
    return jsonDownload(`prelaw-coverage-${stamp}.json`, report);
  const headers = [
    "school",
    "slug",
    "state",
    "accreditation",
    "dimension",
    "coverage_state",
    "reason",
    "source_url",
    "determined_at",
    "determined_by",
  ];
  const rows = report.schools.flatMap((s) =>
    COVERAGE_DIMENSIONS.map((d) => {
      const st = s.states[d];
      return [
        s.name,
        s.slug,
        s.state,
        s.accreditationStatus,
        DIMENSION_LABELS[d],
        st === "unresolved" ? "Unresolved" : COVERAGE_STATE_LABELS[st],
        s.reasons[d],
        s.evidence[d]?.sourceUrl,
        s.evidence[d]?.determinedAt,
        s.evidence[d]?.determinedBy,
      ];
    }),
  );
  return csvDownload(`prelaw-coverage-${stamp}.csv`, toCsv(headers, rows));
}
