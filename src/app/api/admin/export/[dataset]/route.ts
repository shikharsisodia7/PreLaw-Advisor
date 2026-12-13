import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { csvDownload, jsonDownload, toCsv } from "@/lib/csv";
import { checkAdmin } from "@/lib/session";
import { buildExport, exportRecords, isExportDataset } from "@/server/admin-exports";

export const runtime = "nodejs";

/**
 * GET /api/admin/export/{issues|audit|changes}?format=csv|json — issue reports, the audit log
 * or the review queue (candidate changes) as a download. Issues and changes take the same
 * `status` filter as their pages. Administrators only; anyone else gets a 404.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/admin/export/[dataset]">) {
  const res = await checkAdmin();
  if (!res.ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { dataset } = await ctx.params;
  if (!isExportDataset(dataset)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const params = req.nextUrl.searchParams;
  const table = await buildExport(getDb(), dataset, params);
  const name = `prelaw-${dataset}-${new Date().toISOString().slice(0, 10)}`;
  if (params.get("format") === "json") return jsonDownload(`${name}.json`, exportRecords(table));
  return csvDownload(`${name}.csv`, toCsv(table.headers, table.rows));
}
