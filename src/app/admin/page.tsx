import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { buildCoverageReport, COVERAGE_DIMENSIONS, DIMENSION_LABELS } from "@/ingest/coverage";
import { StatTile } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

const ACCREDITATION_LABELS: Record<string, string> = {
  aba_approved: "ABA approved",
  aba_provisional: "Provisionally approved",
  aba_probation: "On probation",
  aba_teach_out: "Teach-out",
};

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="bg-surface-muted h-2 rounded-sm"
      role="progressbar"
      aria-valuenow={Math.round(value * 10) / 10}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className={`h-2 rounded-sm ${value >= 99 ? "bg-success" : value >= 50 ? "bg-warning" : "bg-danger"}`}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}

export default async function AdminOverview() {
  await requireAdminPage("/admin");
  const db = getDb();
  const [coverage, counts, runs, freshness, problems] = await Promise.all([
    buildCoverageReport(db),
    db.execute<{
      pending: number;
      errors: number;
      overrides: number;
      snapshots: number;
      stale: number;
      issues_new: number;
      issues_open: number;
      jobs_queued: number;
    }>(sql`
      select (select count(*)::int from candidate_changes where status = 'pending') as pending,
        (select count(*)::int from ingestion_errors where resolved_at is null and run_id in (select distinct on (job) id from ingestion_runs order by job, started_at desc)) as errors,
        (select count(*)::int from manual_overrides where revoked_at is null) as overrides,
        (select count(*)::int from source_snapshots) as snapshots,
        (select count(*)::int from ingestion_errors e where e.code = 'stale_school_data' and e.run_id = (select id from ingestion_runs where job = 'verify' and not (params->'argv' ? 'links') order by started_at desc limit 1)) as stale,
        (select count(*)::int from issue_reports where status = 'new') as issues_new,
        (select count(*)::int from issue_reports where status in ('new','under_review')) as issues_open,
        (select count(*)::int from ingestion_job_requests where status = 'queued') as jobs_queued`),
    db.execute<{
      id: string;
      job: string;
      status: string;
      started_at: string;
      error_count: number;
      records_inserted: number;
      candidates_created: number;
    }>(sql`
      select id, job, status, started_at::text, error_count, records_inserted, candidates_created
      from ingestion_runs order by started_at desc limit 8`),
    // Last run of each job that finished without a fatal error, and the last run of any kind.
    db.execute<{ job: string; last_ok: string | null; last_any: string; last_status: string }>(sql`
      select job,
        max(finished_at) filter (where status in ('succeeded','partial') and not dry_run)::text as last_ok,
        max(started_at)::text as last_any,
        (array_agg(status order by started_at desc))[1]::text as last_status
      from ingestion_runs group by job order by job`),
    db.execute<{ kind: string; n: number }>(sql`
      with latest_links as (
        select id from ingestion_runs where job = 'verify' and params->'argv' ? 'links'
        order by started_at desc limit 1
      ), latest as (
        select distinct on (job) id from ingestion_runs order by job, started_at desc
      )
      select 'broken_links' as kind, count(*)::int as n from ingestion_errors
        where code = 'broken_source_link' and run_id in (select id from latest_links)
      union all
      select 'blocked_links', count(*)::int from ingestion_errors
        where code in ('source_link_blocked','source_link_unreachable') and run_id in (select id from latest_links)
      union all
      select 'parse_failures', count(*)::int from ingestion_errors
        where stage = 'parse' and resolved_at is null and run_id in (select id from latest)
      union all
      select 'schema_changed', count(*)::int from ingestion_errors
        where code = 'schema_changed' and resolved_at is null and run_id in (select id from latest)
      union all
      select 'crawl_blocked', count(distinct law_school_id)::int from crawl_targets
        where consecutive_failures > 0`),
  ]);
  const c = counts.rows[0]!;
  const p = Object.fromEntries(problems.rows.map((r) => [r.kind, r.n]));
  const hasRuns = freshness.rows.length > 0;
  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <StatTile label="Tracked schools" value={coverage.schoolCount} sub="active ABA list" />
        <StatTile
          label="Pending review"
          value={
            <Link href="/admin/changes" className="hover:underline">
              {c.pending.toLocaleString()}
            </Link>
          }
        />
        <StatTile
          label="New issue reports"
          value={
            <Link href="/admin/issues" className="hover:underline">
              {c.issues_new}
            </Link>
          }
          sub={`${c.issues_open} open`}
        />
        <StatTile
          label="Queued data jobs"
          value={
            <Link href="/admin/jobs" className="hover:underline">
              {c.jobs_queued}
            </Link>
          }
        />
        <StatTile
          label="Open errors"
          value={
            <Link href="/admin/runs" className="hover:underline">
              {c.errors}
            </Link>
          }
          sub="latest run of each job"
        />
        <StatTile
          label="Broken source links"
          value={p.broken_links ?? 0}
          sub={`${p.blocked_links ?? 0} could not be checked`}
        />
        <StatTile
          label="Parser failures"
          value={p.parse_failures ?? 0}
          sub={`${p.schema_changed ?? 0} ABA schema changes`}
        />
        <StatTile label="Stale schools" value={c.stale} sub="from latest verify run" />
      </div>

      <section aria-labelledby="accr-h">
        <h2 id="accr-h" className="mb-3 text-xl font-semibold">
          Schools by accreditation status
        </h2>
        <ul className="flex flex-wrap gap-2 text-sm">
          {Object.entries(coverage.byStatus).map(([k, n]) => (
            <li key={k}>
              <Badge tone={k === "aba_approved" ? "success" : "warning"}>
                {ACCREDITATION_LABELS[k] ?? humanize(k)}: {n}
              </Badge>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="cov-h">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="cov-h" className="text-xl font-semibold">
            Dataset coverage — cycle {coverage.cycle}
          </h2>
          <p className="text-sm">
            Export:{" "}
            <a className="link" href="/api/admin/coverage?format=csv">
              CSV (per school)
            </a>{" "}
            ·{" "}
            <a className="link" href="/api/admin/coverage?format=json">
              JSON
            </a>
          </p>
        </div>
        <p className="text-fg-muted mb-3 max-w-3xl text-sm">
          Every percentage is over all {coverage.schoolCount} active schools; no school is left out
          of the denominator. <strong>Value</strong> is a verified figure. <strong>Resolved</strong>{" "}
          adds verified explanations (not applicable, not published, rolling admission). The gap
          between the two is not missing data; the gap to 100% is.
        </p>
        <div className="border-border bg-surface overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Coverage by dimension</caption>
            <thead className="bg-surface-muted text-left">
              <tr>
                <th scope="col" className="px-4 py-2">
                  Dimension
                </th>
                <th scope="col" className="px-4 py-2">
                  Verified value
                </th>
                <th scope="col" className="px-4 py-2 text-right">
                  Value
                </th>
                <th scope="col" className="px-4 py-2 text-right">
                  Resolved
                </th>
                <th scope="col" className="px-4 py-2 text-right">
                  Unresolved
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {COVERAGE_DIMENSIONS.map((d) => {
                const unresolved = coverage.unresolved.filter((u) => u.dimension === d).length;
                return (
                  <tr key={d}>
                    <th scope="row" className="px-4 py-2.5 text-left font-normal">
                      {DIMENSION_LABELS[d]}
                    </th>
                    <td className="w-1/4 px-4 py-2.5">
                      <Bar value={coverage.percentages[d]} label={DIMENSION_LABELS[d]} />
                    </td>
                    <td className="num px-4 py-2.5 text-right font-semibold">
                      {coverage.percentages[d].toFixed(1)}%
                    </td>
                    <td className="num px-4 py-2.5 text-right">
                      {coverage.resolved[d].toFixed(1)}%
                    </td>
                    <td className="num px-4 py-2.5 text-right">
                      {unresolved ? (
                        <Link className="link" href={`/admin/health?missing=${d}`}>
                          {unresolved}
                        </Link>
                      ) : (
                        0
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-fg-muted mt-2 text-xs">
          Latest verified years: 509 {coverage.latestYears.aba509 ?? "—"}, employment{" "}
          {coverage.latestYears.employment ?? "—"}, bar {coverage.latestYears.bar ?? "—"}, tuition{" "}
          {coverage.latestYears.tuitionAcademicYear ?? "—"}. Unresolved school/dimension pairs:{" "}
          {coverage.unresolved.length}. Per-school drill-down:{" "}
          <Link href="/admin/health" className="link">
            Coverage
          </Link>
          .
        </p>
      </section>

      <section aria-labelledby="fresh-h">
        <h2 id="fresh-h" className="mb-3 text-xl font-semibold">
          Data freshness
        </h2>
        {hasRuns ? (
          <div className="border-border overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[560px] text-sm">
              <caption className="sr-only">Last successful run of each data job</caption>
              <thead className="bg-surface-muted text-left">
                <tr>
                  <th scope="col" className="px-4 py-2">
                    Job
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Last successful refresh
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Last run
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {freshness.rows.map((f) => {
                  const days = f.last_ok ? daysSince(f.last_ok) : null;
                  return (
                    <tr key={f.job}>
                      <th scope="row" className="px-4 py-2 text-left font-normal">
                        {humanize(f.job)}
                      </th>
                      <td className="px-4 py-2">
                        {f.last_ok ? (
                          <>
                            {new Date(f.last_ok).toLocaleDateString("en-US")}{" "}
                            {days !== null && days > 45 ? (
                              <Badge tone="warning">{days} days ago</Badge>
                            ) : (
                              <span className="text-fg-muted text-xs">({days} days ago)</span>
                            )}
                          </>
                        ) : (
                          <Badge tone="danger">Never</Badge>
                        )}
                      </td>
                      <td className="text-fg-muted px-4 py-2">
                        {new Date(f.last_any).toLocaleDateString("en-US")} ·{" "}
                        {humanize(f.last_status)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-fg-muted text-sm">No runs recorded yet.</p>
        )}
      </section>

      <section aria-labelledby="runs-h">
        <h2 id="runs-h" className="mb-3 text-xl font-semibold">
          Recent ingestion runs
        </h2>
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
