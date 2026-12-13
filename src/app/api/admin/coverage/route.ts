import { NextResponse, type NextRequest } from "next/server";
import { buildCoverageReport, COVERAGE_DIMENSIONS, DIMENSION_LABELS } from "@/ingest/coverage";
import { COVERAGE_STATE_LABELS } from "@/ingest/coverage-states";
import { getDb } from "@/lib/db/client";
import { checkAdmin } from "@/lib/session";

export const runtime = "nodejs";

function quoteCsv(s: string): string {
  // Neutralise spreadsheet formulas and quote every cell.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replaceAll('"', '""')}"`;
}

function csvCell(v: string | null | undefined): string {
  return quoteCsv(v ?? "");
}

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
  if (req.nextUrl.searchParams.get("format") === "json") {
    return new NextResponse(JSON.stringify(report, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="prelaw-coverage-${stamp}.json"`,
        "cache-control": "no-store",
      },
    });
  }
  const lines = [
    [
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
    ]
      .map(csvCell)
      .join(","),
  ];
  for (const s of report.schools) {
    for (const d of COVERAGE_DIMENSIONS) {
      const st = s.states[d];
      lines.push(
        [
          s.name,
          s.slug,
          s.state,
          s.accreditationStatus,
          DIMENSION_LABELS[d],
          st === "unresolved" ? "Unresolved" : COVERAGE_STATE_LABELS[st],
          s.reasons[d] ?? "",
          s.evidence[d]?.sourceUrl ?? "",
          s.evidence[d]?.determinedAt ?? "",
          s.evidence[d]?.determinedBy ?? "",
        ]
          .map(csvCell)
          .join(","),
      );
    }
  }
  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="prelaw-coverage-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
