import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { buildCoverageReport, COVERAGE_DIMENSIONS, DIMENSION_LABELS } from "@/ingest/coverage";
import { StatTile } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";
import { AdminHeader } from "@/components/admin/admin-ui";
import { problemCounts } from "@/server/admin-problems";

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

function barTone(value: number): string {
  if (value >= 99) return "bg-success";
  return value >= 50 ? "bg-warning" : "bg-danger";
}

function runStatusTone(status: string): "success" | "warning" | "info" | "danger" {
  if (status === "succeeded") return "success";
  if (status === "partial") return "warning";
  if (status === "running") return "info";
  return "danger";
}

function Bar({ value, label }: Readonly<{ value: number; label: string }>) {
  return (
    <div
      className="bg-surface-muted h-2 rounded-sm"
      role="progressbar"
      aria-valuenow={Math.round(value * 10) / 10}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className={`h-2 rounded-sm ${barTone(value)}`} style={{ width: `${value}%` }} />
    </div>
  );
}

/** The reported gateway cost; calls without a reported cost are counted, never priced at 0. */
function aiUsageNote(ai: { calls: number; answered: number; priced: number; cost: string | null }) {
  if (ai.calls === 0) return "no model calls";
  const cost =
    ai.cost === null ? "cost not reported" : `$${Number(ai.cost).toFixed(4)} reported cost`;
  const unpriced = ai.calls - ai.priced;
  const note = unpriced > 0 ? ` (${unpriced} without a cost)` : "";
  return `${ai.answered} answered · ${cost}${note}`;
}

export default async function AdminOverview() {
  await requireAdminPage("/admin");
  const db = getDb();
  const [coverage, counts, runs, freshness, blocked, problems, aiUsage] = await Promise.all([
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
    db.execute<{ blocked_links: number }>(sql`
      select count(*)::int as blocked_links from ingestion_errors
      where code in ('source_link_blocked','source_link_unreachable')
        and run_id = (select id from ingestion_runs where job = 'verify' and params->'argv' ? 'links'
          order by started_at desc limit 1)`),
    problemCounts(db),
    db.execute<{ calls: number; answered: number; priced: number; cost: string | null }>(sql`
      select count(*)::int as calls,
        count(*) filter (where outcome = 'answered')::int as answered,
        count(cost_usd)::int as priced,
        sum(cost_usd)::text as cost
      from advisor_usage where created_at > now() - interval '30 days'`),
  ]);
  const ai = aiUsage.rows[0]!;
  const c = counts.rows[0]!;
  const blockedLinks = blocked.rows[0]?.blocked_links ?? 0;
  const hasRuns = freshness.rows.length > 0;
  return (
    <div className="space-y-10">
      <AdminHeader
        section="Overview"
        title="Data administration"
        description="What needs attention across the data pipeline: changes waiting for review, student reports, queued jobs, open errors and coverage. Nothing here changes published data by itself."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <StatTile label="Tracked schools" value={coverage.schoolCount} sub="active ABA list" />
        <StatTile
          label="Pending review"
          value={
            <Link href="/admin/changes" className="hover:text-primary hover:underline">
              {c.pending.toLocaleString()}
            </Link>
          }
          sub="candidate changes"
        />
        <StatTile
          label="New issue reports"
          value={
            <Link href="/admin/issues" className="hover:text-primary hover:underline">
              {c.issues_new}
            </Link>
          }
          sub={`${c.issues_open} open`}
        />
        <StatTile
          label="Queued data jobs"
          value={
            <Link href="/admin/jobs" className="hover:text-primary hover:underline">
              {c.jobs_queued}
            </Link>
          }
          sub="waiting for a trusted machine"
        />
        <StatTile
          label="Open errors"
          value={
            <Link href="/admin/runs" className="hover:text-primary hover:underline">
              {c.errors}
            </Link>
          }
          sub="latest run of each job"
        />
        <StatTile
          label="Broken source links"
          value={
            <Link
              href="/admin/problems?kind=broken_link"
              className="hover:text-primary hover:underline"
            >
              {problems.broken_link}
            </Link>
          }
          sub={`${blockedLinks} could not be checked`}
        />
        <StatTile
          label="Parser failures"
          value={
            <Link
              href="/admin/problems?kind=parser_failure"
              className="hover:text-primary hover:underline"
            >
              {problems.parser_failure}
            </Link>
          }
          sub={
            <Link
              href="/admin/problems?kind=schema_change"
              className="hover:text-primary inline-flex min-h-6 items-center underline"
            >
              {problems.schema_change} ABA schema changes
            </Link>
          }
        />
        <StatTile label="Stale schools" value={c.stale} sub="from latest verify run" />
        <StatTile label="AI advisor, 30 days" value={ai.calls} sub={aiUsageNote(ai)} />
      </div>

      <WorkspaceSection id="accr" title="Schools by accreditation status">
        <ul className="flex flex-wrap gap-2 text-sm">
          {Object.entries(coverage.byStatus).map(([k, n]) => (
            <li key={k}>
              <Badge tone={k === "aba_approved" ? "success" : "warning"}>
                {ACCREDITATION_LABELS[k] ?? humanize(k)}: {n}
              </Badge>
            </li>
          ))}
        </ul>
      </WorkspaceSection>

      <WorkspaceSection
        id="cov"
        title={`Dataset coverage — cycle ${coverage.cycle}`}
        description={
          <>
            Every percentage is over all {coverage.schoolCount} active schools; no school is left
            out of the denominator. <strong>Value</strong> is a verified figure.{" "}
            <strong>Resolved</strong> adds verified explanations (not applicable, not published,
            rolling admission). The gap between the two is not missing data; the gap to 100% is.
          </>
        }
        action={
          <span>
            Export:{" "}
            <a className="link" href="/api/admin/coverage?format=csv">
              CSV (per school)
            </a>{" "}
            ·{" "}
            <a className="link" href="/api/admin/coverage?format=json">
              JSON
            </a>
          </span>
        }
      >
        <DataTable caption="Coverage by dimension" captionHidden>
          <thead>
            <tr>
              <Th>Dimension</Th>
              <Th>Verified value</Th>
              <Th className="text-right">Value</Th>
              <Th className="text-right">Resolved</Th>
              <Th className="text-right">Unresolved</Th>
            </tr>
          </thead>
          <tbody>
            {COVERAGE_DIMENSIONS.map((d) => {
              const unresolved = coverage.unresolved.filter((u) => u.dimension === d).length;
              return (
                <tr key={d} className="hover:bg-surface-muted">
                  <Td>
                    <span className="sr-only">Dimension: </span>
                    {DIMENSION_LABELS[d]}
                  </Td>
                  <Td className="w-1/4 align-middle">
                    <Bar value={coverage.percentages[d]} label={DIMENSION_LABELS[d]} />
                  </Td>
                  <TdNum className="font-semibold">{coverage.percentages[d].toFixed(1)}%</TdNum>
                  <TdNum>{coverage.resolved[d].toFixed(1)}%</TdNum>
                  <TdNum>
                    {unresolved ? (
                      <Link className="link" href={`/admin/unresolved?dimension=${d}`}>
                        {unresolved}
                      </Link>
                    ) : (
                      0
                    )}
                  </TdNum>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
        <p className="t-meta mt-2">
          Latest verified years: 509 {coverage.latestYears.aba509 ?? "—"}, employment{" "}
          {coverage.latestYears.employment ?? "—"}, bar {coverage.latestYears.bar ?? "—"}, tuition{" "}
          {coverage.latestYears.tuitionAcademicYear ?? "—"}. Unresolved school/dimension pairs:{" "}
          {coverage.unresolved.length} (
          <Link href="/admin/unresolved" className="link">
            why each is missing
          </Link>
          ). Per-school drill-down:{" "}
          <Link href="/admin/health" className="link">
            Coverage
          </Link>
          .
        </p>
      </WorkspaceSection>

      <div className="space-y-10">
        <WorkspaceSection id="fresh" title="Data freshness">
          {hasRuns ? (
            <DataTable caption="Last successful run of each data job" captionHidden>
              <thead>
                <tr>
                  <Th>Job</Th>
                  <Th>Last successful refresh</Th>
                  <Th>Last run</Th>
                </tr>
              </thead>
              <tbody>
                {freshness.rows.map((f) => {
                  const days = f.last_ok ? daysSince(f.last_ok) : null;
                  return (
                    <tr key={f.job}>
                      <Td className="font-semibold">{humanize(f.job)}</Td>
                      <Td className="whitespace-nowrap">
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
                      </Td>
                      <Td className="text-fg-muted whitespace-nowrap">
                        {new Date(f.last_any).toLocaleDateString("en-US")} ·{" "}
                        {humanize(f.last_status)}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          ) : (
            <p className="text-fg-muted text-sm">No runs recorded yet.</p>
          )}
        </WorkspaceSection>

        <WorkspaceSection
          id="runs"
          title="Recent ingestion runs"
          action={
            <Link className="link" href="/admin/runs">
              All runs
            </Link>
          }
        >
          {runs.rows.length ? (
            <DataTable caption="The eight most recent ingestion runs" captionHidden>
              <thead>
                <tr>
                  <Th>Job</Th>
                  <Th>Started</Th>
                  <Th className="text-right">Inserted</Th>
                  <Th className="text-right">Candidates</Th>
                  <Th className="text-right">Errors</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {runs.rows.map((r) => (
                  <tr key={r.id}>
                    <Td className="font-semibold">
                      <Link
                        className="hover:text-primary hover:underline"
                        href={`/admin/runs?run=${r.id}`}
                      >
                        {r.job}
                      </Link>
                    </Td>
                    <Td className="text-fg-muted whitespace-nowrap">
                      {new Date(r.started_at).toLocaleString("en-US")}
                    </Td>
                    <TdNum>{r.records_inserted}</TdNum>
                    <TdNum>{r.candidates_created}</TdNum>
                    <TdNum>{r.error_count}</TdNum>
                    <Td>
                      <Badge tone={runStatusTone(r.status)}>{humanize(r.status)}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          ) : (
            <p className="text-fg-muted text-sm">No runs recorded yet.</p>
          )}
        </WorkspaceSection>
      </div>
    </div>
  );
}
