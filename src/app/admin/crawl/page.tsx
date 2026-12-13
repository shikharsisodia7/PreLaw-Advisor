import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import type { CoverageState } from "@/db/schema";
import { COVERAGE_STATE_LABELS } from "@/ingest/coverage-states";
import { humanize } from "@/lib/status";
import { safeExternalUrl } from "@/components/data/source";
import { AdminHeader } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const dynamic = "force-dynamic";

const STALE_DAYS = 120;

/**
 * Crawl health: sites that refused or failed retrieval, pages that could not be read, and
 * published records that have not been seen on a school's site for a long time.
 */
export default async function CrawlHealthPage() {
  await requireAdminPage("/admin/crawl");
  const db = getDb();
  const [states, failures, stalePrograms, staleTargets] = await Promise.all([
    db.execute<{
      slug: string;
      name: string;
      dimension: string;
      state: CoverageState;
      reason: string;
      source_url: string | null;
      determined_at: string;
    }>(sql`
      select s.slug, s.name, cs.dimension, cs.state, cs.reason, cs.source_url, cs.determined_at::text
      from school_coverage_states cs join law_schools s on s.id = cs.law_school_id
      where cs.state in ('retrieval_blocked','parse_failed','stale') and s.directory_status = 'active'
      order by cs.state, s.name, cs.dimension`),
    db.execute<{
      id: string;
      slug: string | null;
      name: string | null;
      job: string;
      code: string;
      message: string;
      source_url: string | null;
      http_status: number | null;
      created_at: string;
    }>(sql`
      select e.id, s.slug, s.name, r.job, e.code, e.message, e.source_url, e.http_status, e.created_at::text
      from ingestion_errors e
      join ingestion_runs r on r.id = e.run_id
      left join law_schools s on s.id = e.law_school_id
      where e.stage = 'fetch' and e.resolved_at is null
        and r.id in (select distinct on (job) id from ingestion_runs where dry_run = false order by job, started_at desc)
      order by r.job, s.name nulls last
      limit 300`),
    db.execute<{
      slug: string;
      name: string;
      program: string;
      kind: string;
      last_seen: string;
    }>(sql`
      select s.slug, s.name, p.name as program, p.kind, p.last_seen_at::text as last_seen
      from programs p join law_schools s on s.id = p.law_school_id
      where p.verification_status = 'verified' and p.status = 'active'
        and p.last_seen_at < now() - make_interval(days => ${STALE_DAYS})
      order by p.last_seen_at limit 200`),
    db.execute<{
      slug: string;
      name: string;
      url: string;
      last_success: string | null;
      failures: number;
    }>(sql`
      select s.slug, s.name, t.url, t.last_success_at::text as last_success, t.consecutive_failures as failures
      from crawl_targets t join law_schools s on s.id = t.law_school_id
      where t.enabled and (t.last_success_at is null or t.last_success_at < now() - make_interval(days => ${STALE_DAYS}))
        and t.kind <> 'homepage'
      order by t.last_success_at nulls first limit 200`),
  ]);

  const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-US") : "never");
  const ext = (url: string | null) => {
    const href = safeExternalUrl(url);
    return href ? (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="link inline-flex min-h-6 items-center break-all"
      >
        {href.replace(/^https?:\/\//, "").slice(0, 70)}
      </a>
    ) : (
      "—"
    );
  };

  return (
    <div className="space-y-10">
      <AdminHeader
        section="Data health"
        title="Crawl health"
        description="Sites that refused or failed retrieval, pages that could not be read, and published records not seen on a school's site for a long time."
      />
      <WorkspaceSection
        id="states"
        title={`Blocked, unreadable and out-of-date (${states.rows.length})`}
        description="A blocked or failed retrieval is never treated as evidence that a school publishes nothing. These items stay unresolved until a reviewer checks the school's page."
      >
        {states.rows.length ? (
          <DataTable caption="Coverage states that need attention" captionHidden>
            <thead>
              <tr>
                <Th>School</Th>
                <Th>Dimension</Th>
                <Th>State</Th>
                <Th>Reason</Th>
                <Th>Source</Th>
                <Th>Determined</Th>
              </tr>
            </thead>
            <tbody>
              {states.rows.map((r) => (
                <tr key={`${r.slug}-${r.dimension}`} className="hover:bg-surface-muted">
                  <Td>
                    <Link href={`/admin/health/${r.slug}`} className="link font-semibold">
                      {r.name}
                    </Link>
                  </Td>
                  <Td>{humanize(r.dimension)}</Td>
                  <Td>
                    <Badge tone={r.state === "stale" ? "warning" : "danger"}>
                      {COVERAGE_STATE_LABELS[r.state]}
                    </Badge>
                  </Td>
                  <Td className="text-fg-muted text-xs">{r.reason}</Td>
                  <Td className="text-xs">{ext(r.source_url)}</Td>
                  <Td className="num text-xs whitespace-nowrap">{date(r.determined_at)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <p className="text-fg-muted text-sm">Nothing needs attention.</p>
        )}
      </WorkspaceSection>

      <WorkspaceSection
        id="fail"
        title={`Fetch failures in the latest runs (${failures.rows.length})`}
      >
        {failures.rows.length ? (
          <DataTable caption="Fetch failures" captionHidden>
            <thead>
              <tr>
                <Th>Job</Th>
                <Th>School</Th>
                <Th>Code</Th>
                <Th className="text-right">HTTP</Th>
                <Th>Message</Th>
                <Th>URL</Th>
              </tr>
            </thead>
            <tbody>
              {failures.rows.map((r) => (
                <tr key={r.id} className="hover:bg-surface-muted">
                  <Td>{humanize(r.job)}</Td>
                  <Td>
                    {r.slug ? (
                      <Link
                        href={`/admin/health/${r.slug}`}
                        className="link inline-flex min-h-6 items-center"
                      >
                        {r.name}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </Td>
                  <Td className="font-mono text-xs">{r.code}</Td>
                  <TdNum>{r.http_status ?? "—"}</TdNum>
                  <Td className="text-fg-muted text-xs">{r.message.slice(0, 160)}</Td>
                  <Td className="text-xs">{ext(r.source_url)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <p className="text-fg-muted text-sm">No fetch failures in the latest runs.</p>
        )}
      </WorkspaceSection>

      <div className="grid grid-cols-1 gap-10 xl:grid-cols-2">
        <WorkspaceSection
          id="stale"
          title={`Published programs not seen for ${STALE_DAYS} days (${stalePrograms.rows.length})`}
          description="A program is never removed automatically. Removal is proposed for review, and a removed program is kept with its history."
        >
          {stalePrograms.rows.length ? (
            <DataTable caption="Programs not seen recently" captionHidden>
              <thead>
                <tr>
                  <Th>School</Th>
                  <Th>Program</Th>
                  <Th>Last seen</Th>
                </tr>
              </thead>
              <tbody>
                {stalePrograms.rows.map((r) => (
                  <tr key={`${r.slug}|${r.kind}|${r.program}`}>
                    <Td>
                      <Link
                        href={`/admin/health/${r.slug}`}
                        className="link inline-flex min-h-6 items-center"
                      >
                        {r.name}
                      </Link>
                    </Td>
                    <Td>
                      {r.program} <span className="text-fg-muted">({humanize(r.kind)})</span>
                    </Td>
                    <Td className="num text-fg-muted text-xs whitespace-nowrap">
                      {date(r.last_seen)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          ) : (
            <p className="text-fg-muted text-sm">Every published program has been seen recently.</p>
          )}
        </WorkspaceSection>

        <WorkspaceSection
          id="targets"
          title={`Admissions pages without a recent successful fetch (${staleTargets.rows.length})`}
        >
          {staleTargets.rows.length ? (
            <DataTable caption="Admissions pages without a recent successful fetch" captionHidden>
              <thead>
                <tr>
                  <Th>School and page</Th>
                  <Th>Last success</Th>
                  <Th className="text-right">Failures</Th>
                </tr>
              </thead>
              <tbody>
                {staleTargets.rows.map((r) => (
                  <tr key={`${r.slug}|${r.url}`}>
                    <Td className="min-w-0">
                      <Link
                        href={`/admin/health/${r.slug}`}
                        className="link inline-flex min-h-6 items-center"
                      >
                        {r.name}
                      </Link>
                      <span className="block text-xs">{ext(r.url)}</span>
                    </Td>
                    <Td className="num text-fg-muted text-xs whitespace-nowrap">
                      {date(r.last_success)}
                    </Td>
                    <TdNum>
                      {r.failures}
                      <span className="sr-only"> consecutive failures</span>
                    </TdNum>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          ) : (
            <p className="text-fg-muted text-sm">All monitored pages were fetched recently.</p>
          )}
        </WorkspaceSection>
      </div>
    </div>
  );
}
