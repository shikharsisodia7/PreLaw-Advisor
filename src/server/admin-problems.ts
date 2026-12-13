import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { getDb } from "@/lib/db/client";

type Db = ReturnType<typeof getDb>;

/**
 * Pipeline problems an administrator acts on, read from `ingestion_errors` of recent runs.
 * The overview counts and the problems list use these same conditions, so a count always
 * matches the list it links to.
 *
 * - broken_link: a source link that answered with an error in the latest link-check run.
 * - parser_failure: an unresolved parse-stage error in the latest run of any job.
 * - schema_change: an ABA file whose columns changed, unresolved, in the latest run of any job.
 */
export const PROBLEM_KINDS = ["broken_link", "parser_failure", "schema_change"] as const;
export type ProblemKind = (typeof PROBLEM_KINDS)[number];

export const PROBLEM_LABELS: Record<ProblemKind, string> = {
  broken_link: "Broken source link",
  parser_failure: "Parser failure",
  schema_change: "ABA schema change",
};

export function isProblemKind(v: string | undefined): v is ProblemKind {
  return (PROBLEM_KINDS as readonly string[]).includes(v ?? "");
}

const LATEST_LINK_CHECK = sql`(select id from ingestion_runs where job = 'verify' and params->'argv' ? 'links' order by started_at desc limit 1)`;
const LATEST_RUN_PER_JOB = sql`(select distinct on (job) id from ingestion_runs order by job, started_at desc)`;

/** The SQL condition on `ingestion_errors e` for one kind. */
function condition(kind: ProblemKind): SQL {
  if (kind === "broken_link")
    return sql`(e.code = 'broken_source_link' and e.run_id in ${LATEST_LINK_CHECK})`;
  if (kind === "parser_failure")
    return sql`(e.stage = 'parse' and e.code <> 'schema_changed' and e.resolved_at is null and e.run_id in ${LATEST_RUN_PER_JOB})`;
  return sql`(e.code = 'schema_changed' and e.resolved_at is null and e.run_id in ${LATEST_RUN_PER_JOB})`;
}

const kindCase = sql.join(
  [sql`case`, ...PROBLEM_KINDS.map((k) => sql`when ${condition(k)} then ${k}`), sql`end`],
  sql` `,
);

/** How many open problems there are of each kind. */
export async function problemCounts(db: Db): Promise<Record<ProblemKind, number>> {
  const res = await db.execute<{ kind: ProblemKind; n: number }>(sql`
    select ${kindCase} as kind, count(*)::int as n from ingestion_errors e
    where ${sql.join(PROBLEM_KINDS.map(condition), sql` or `)}
    group by 1`);
  const out = { broken_link: 0, parser_failure: 0, schema_change: 0 };
  for (const r of res.rows) out[r.kind] = r.n;
  return out;
}

export type ProblemRow = {
  id: string;
  kind: ProblemKind;
  stage: string;
  code: string;
  message: string;
  sourceUrl: string | null;
  httpStatus: number | null;
  createdAt: string;
  runId: string;
  job: string;
  runStartedAt: string;
  school: string | null;
  slug: string | null;
};

export const PROBLEM_PAGE_SIZE = 100;

/** Open problems of one kind (or all three), newest first, one page at a time. */
export async function listProblems(
  db: Db,
  kind: ProblemKind | null,
  page = 1,
): Promise<{ rows: ProblemRow[]; total: number }> {
  const where = kind ? condition(kind) : sql.join(PROBLEM_KINDS.map(condition), sql` or `);
  const offset = (Math.max(1, page) - 1) * PROBLEM_PAGE_SIZE;
  const [rows, total] = await Promise.all([
    db.execute<ProblemRow>(sql`
      select e.id, ${kindCase} as kind, e.stage, e.code, e.message,
        e.source_url as "sourceUrl", e.http_status as "httpStatus", e.created_at::text as "createdAt",
        r.id as "runId", r.job, r.started_at::text as "runStartedAt",
        s.name as school, s.slug
      from ingestion_errors e
      join ingestion_runs r on r.id = e.run_id
      left join law_schools s on s.id = e.law_school_id
      where ${where}
      order by e.created_at desc, e.id
      limit ${PROBLEM_PAGE_SIZE} offset ${offset}`),
    db.execute<{ n: number }>(
      sql`select count(*)::int as n from ingestion_errors e where ${where}`,
    ),
  ]);
  return { rows: rows.rows, total: total.rows[0]?.n ?? 0 };
}
