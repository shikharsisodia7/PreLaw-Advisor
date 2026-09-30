import { requireAdminPage } from "@/lib/session";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import type { CoverageState } from "@/db/schema";
import { COVERAGE_STATE_LABELS } from "@/ingest/coverage-states";
import { humanize } from "@/lib/status";
import { safeExternalUrl } from "@/components/data/source";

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
      slug: string | null;
      name: string | null;
      job: string;
      code: string;
      message: string;
      source_url: string | null;
      http_status: number | null;
      created_at: string;
    }>(sql`
      select s.slug, s.name, r.job, e.code, e.message, e.source_url, e.http_status, e.created_at::text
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
      <a href={href} target="_blank" rel="noopener noreferrer" className="link break-all">
        {href.replace(/^https?:\/\//, "").slice(0, 70)}
      </a>
    ) : (
      "—"
    );
  };

  return (
    <div className="space-y-12">
      <section aria-labelledby="states-h">
        <h2 id="states-h" className="t-h3 border-rule border-b pb-2">
          Blocked, unreadable and out-of-date ({states.rows.length})
        </h2>
        <p className="text-fg-muted mt-3 max-w-3xl text-sm">
          A blocked or failed retrieval is never treated as evidence that a school publishes
          nothing. These items stay unresolved until a reviewer checks the school&rsquo;s page.
        </p>
        {states.rows.length ? (
          <div className="relative mt-4 overflow-x-auto">
            <table className="w-full min-w-[52rem] text-sm">
              <caption className="sr-only">Coverage states that need attention</caption>
              <thead className="text-left">
                <tr className="border-border-strong border-b">
                  {["School", "Dimension", "State", "Reason", "Source", "Determined"].map((h) => (
                    <th
                      key={h}
                      scope="col"
                      className="t-eyebrow text-fg-muted px-2 py-2 font-semibold"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {states.rows.map((r) => (
                  <tr key={`${r.slug}-${r.dimension}`} className="border-border border-b align-top">
                    <th scope="row" className="px-2 py-2 text-left font-normal">
                      <Link href={`/admin/health/${r.slug}`} className="link">
                        {r.name}
                      </Link>
                    </th>
                    <td className="px-2 py-2">{humanize(r.dimension)}</td>
                    <td className="px-2 py-2 font-semibold">{COVERAGE_STATE_LABELS[r.state]}</td>
                    <td className="text-fg-muted px-2 py-2 text-xs">{r.reason}</td>
                    <td className="px-2 py-2 text-xs">{ext(r.source_url)}</td>
                    <td className="num px-2 py-2 text-xs">{date(r.determined_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-fg-muted mt-4 text-sm">Nothing needs attention.</p>
        )}
      </section>

      <section aria-labelledby="fail-h">
        <h2 id="fail-h" className="t-h3 border-rule border-b pb-2">
          Fetch failures in the latest runs ({failures.rows.length})
        </h2>
        {failures.rows.length ? (
          <div className="relative mt-4 overflow-x-auto">
            <table className="w-full min-w-[52rem] text-sm">
              <caption className="sr-only">Fetch failures</caption>
              <thead className="text-left">
                <tr className="border-border-strong border-b">
                  {["Job", "School", "Code", "HTTP", "Message", "URL"].map((h) => (
                    <th
                      key={h}
                      scope="col"
                      className="t-eyebrow text-fg-muted px-2 py-2 font-semibold"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {failures.rows.map((r, i) => (
                  <tr key={i} className="border-border border-b align-top">
                    <td className="px-2 py-2">{humanize(r.job)}</td>
                    <td className="px-2 py-2">
                      {r.slug ? (
                        <Link href={`/admin/health/${r.slug}`} className="link">
                          {r.name}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-2 py-2 font-mono text-xs">{r.code}</td>
                    <td className="num px-2 py-2">{r.http_status ?? "—"}</td>
                    <td className="text-fg-muted px-2 py-2 text-xs">{r.message.slice(0, 160)}</td>
                    <td className="px-2 py-2 text-xs">{ext(r.source_url)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-fg-muted mt-4 text-sm">No fetch failures in the latest runs.</p>
        )}
      </section>

      <section aria-labelledby="stale-h">
        <h2 id="stale-h" className="t-h3 border-rule border-b pb-2">
          Published programs not seen for {STALE_DAYS} days ({stalePrograms.rows.length})
        </h2>
        <p className="text-fg-muted mt-3 max-w-3xl text-sm">
          A program is never removed automatically. Removal is proposed for review, and a removed
          program is kept with its history.
        </p>
        {stalePrograms.rows.length ? (
          <ul className="divide-border border-border mt-4 divide-y border-y text-sm">
            {stalePrograms.rows.map((r, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-3 py-2">
                <span>
                  <Link href={`/admin/health/${r.slug}`} className="link">
                    {r.name}
                  </Link>
                  : {r.program} <span className="text-fg-muted">({humanize(r.kind)})</span>
                </span>
                <span className="num text-fg-muted text-xs">last seen {date(r.last_seen)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted mt-4 text-sm">
            Every published program has been seen recently.
          </p>
        )}
      </section>

      <section aria-labelledby="targets-h">
        <h2 id="targets-h" className="t-h3 border-rule border-b pb-2">
          Admissions pages without a recent successful fetch ({staleTargets.rows.length})
        </h2>
        {staleTargets.rows.length ? (
          <ul className="divide-border border-border mt-4 divide-y border-y text-sm">
            {staleTargets.rows.map((r, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-3 py-2">
                <span className="min-w-0">
                  <Link href={`/admin/health/${r.slug}`} className="link">
                    {r.name}
                  </Link>
                  <span className="block text-xs">{ext(r.url)}</span>
                </span>
                <span className="num text-fg-muted text-xs">
                  last success {date(r.last_success)} · {r.failures} consecutive failure
                  {r.failures === 1 ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted mt-4 text-sm">All monitored pages were fetched recently.</p>
        )}
      </section>
    </div>
  );
}
