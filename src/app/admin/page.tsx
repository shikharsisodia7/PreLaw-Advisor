import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { buildCoverageReport, COVERAGE_DIMENSIONS, DIMENSION_LABELS } from "@/ingest/coverage";
import { StatTile } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  await requireAdminPage("/admin");
  const db = getDb();
  const [coverage, counts, runs] = await Promise.all([
    buildCoverageReport(db),
    db.execute<{
      pending: number;
      errors: number;
      overrides: number;
      snapshots: number;
      stale: number;
    }>(sql`
      select (select count(*)::int from candidate_changes where status = 'pending') as pending,
        (select count(*)::int from ingestion_errors where resolved_at is null and run_id in (select distinct on (job) id from ingestion_runs order by job, started_at desc)) as errors,
        (select count(*)::int from manual_overrides where revoked_at is null) as overrides,
        (select count(*)::int from source_snapshots) as snapshots,
        (select count(*)::int from ingestion_errors e where e.code = 'stale_school_data' and e.run_id = (select id from ingestion_runs where job = 'verify' order by started_at desc limit 1)) as stale`),
    db.execute<{
      id: string;
      job: string;
      status: string;
      started_at: string;
      finished_at: string | null;
      error_count: number;
      records_inserted: number;
      candidates_created: number;
    }>(sql`
      select id, job, status, started_at::text, finished_at::text, error_count, records_inserted, candidates_created from ingestion_runs order by started_at desc limit 8`),
  ]);
  const c = counts.rows[0]!;
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Active schools" value={coverage.schoolCount} />
        <StatTile
          label="Pending review"
          value={
            <Link href="/admin/changes" className="hover:underline">
              {c.pending.toLocaleString()}
            </Link>
          }
        />
        <StatTile
          label="Open errors (latest runs)"
          value={
            <Link href="/admin/runs" className="hover:underline">
              {c.errors}
            </Link>
          }
        />
        <StatTile label="Stale schools" value={c.stale} sub="from latest verify run" />
        <StatTile label="Source snapshots" value={c.snapshots.toLocaleString()} />
      </div>
      <section>
        <h2 className="mb-3 text-xl font-semibold">Dataset coverage — cycle {coverage.cycle}</h2>
        <div className="border-border bg-surface overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <caption className="sr-only">Coverage by dimension</caption>
            <tbody className="divide-border divide-y">
              {COVERAGE_DIMENSIONS.map((d) => (
                <tr key={d}>
                  <th scope="row" className="px-4 py-2.5 text-left font-normal">
                    {DIMENSION_LABELS[d]}
                  </th>
                  <td className="w-2/5 px-4 py-2.5">
                    <div
                      className="bg-surface-muted h-2 rounded-sm"
                      role="progressbar"
                      aria-valuenow={coverage.percentages[d]}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={DIMENSION_LABELS[d]}
                    >
                      <div
                        className={`h-2 rounded-sm ${coverage.percentages[d] >= 99 ? "bg-success" : coverage.percentages[d] >= 50 ? "bg-warning" : "bg-danger"}`}
                        style={{ width: `${coverage.percentages[d]}%` }}
                      />
                    </div>
                  </td>
                  <td className="num w-20 px-4 py-2.5 text-right font-semibold">
                    {coverage.percentages[d].toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-fg-muted mt-2 text-xs">
          Latest verified years: 509 {coverage.latestYears.aba509 ?? "—"}, employment{" "}
          {coverage.latestYears.employment ?? "—"}, bar {coverage.latestYears.bar ?? "—"}, tuition{" "}
          {coverage.latestYears.tuitionAcademicYear ?? "—"}.{" "}
          {coverage.complete
            ? "All dimensions meet the 99% bar."
            : "Coverage is incomplete on at least one dimension."}{" "}
          Full per-school table:{" "}
          <Link href="/admin/health" className="link">
            Data health
          </Link>
          .
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-xl font-semibold">Recent ingestion runs</h2>
        <ul className="divide-border border-border bg-surface divide-y rounded-xl border text-sm">
          {runs.rows.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
            >
              <span className="font-medium">{r.job}</span>
              <span className="text-fg-muted">
                {new Date(r.started_at).toLocaleString("en-US")}
              </span>
              <span className="text-fg-muted text-xs">
                {r.records_inserted} inserted · {r.candidates_created} candidates · {r.error_count}{" "}
                errors
              </span>
              <Badge
                tone={
                  r.status === "succeeded"
                    ? "success"
                    : r.status === "partial"
                      ? "warning"
                      : r.status === "running"
                        ? "info"
                        : "danger"
                }
              >
                {r.status}
              </Badge>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
