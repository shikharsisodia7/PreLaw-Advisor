import { sql } from "drizzle-orm";
import { JOB_REQUEST_JOBS, type JobRequestJob } from "@/db/schema/pilot";
import type { Database } from "@/lib/db/client";

/*
 * The runner for data jobs an administrator queued from the console
 * (`ingestion_job_requests`). Web requests only insert a row; this code, called from the trusted
 * CLI (`npm run data:queue`, run by `.github/workflows/data-jobs.yml` or an operator), does the
 * work:
 *
 *   queued ──claim (FOR UPDATE SKIP LOCKED)──▶ running ──▶ succeeded | failed
 *   queued ──admin cancels──▶ cancelled
 *   running for longer than STALE_AFTER_HOURS ──▶ failed (the runner died without reporting)
 *
 * Every transition out of `running` is conditional on the row still being `running`, so a
 * recovered or concurrently finished request is never overwritten.
 */

/** A request still `running` after this many hours lost its runner (CI times out at 3 h). */
export const STALE_AFTER_HOURS = 12;

/** Jobs that take a school filter; the others always run over every school. */
export const PER_SCHOOL_JOBS: ReadonlySet<string> = new Set([
  "aba509",
  "employment",
  "bar",
  "admissions",
  "programs",
  "area-links",
]);
const YEAR_JOBS: ReadonlySet<string> = new Set(["aba509", "employment", "bar"]);
const REFETCH_JOBS: ReadonlySet<string> = new Set(["admissions", "programs"]);

export type JobFlags = Record<string, string | boolean>;

export type ClaimedJob = {
  id: string;
  job: string;
  args: Record<string, unknown>;
  slug: string | null;
};

/** What running one job produced: the ingestion runs it started, and whether any failed. */
export type JobOutcome = { runIds: string[]; failed: boolean };

export type JobExecutor = (job: JobRequestJob, flags: JobFlags) => Promise<JobOutcome>;

export function isRequestableJob(job: string): job is JobRequestJob {
  return (JOB_REQUEST_JOBS as readonly string[]).includes(job);
}

/**
 * The CLI flags a stored request may set, and nothing else. The console writes only `year` and
 * `force-refresh`, but the row is data, so an unexpected key (for example an output path) or a
 * malformed value is dropped rather than passed to the job.
 */
export function safeJobFlags(job: string, args: Record<string, unknown>, slug: string | null) {
  const flags: JobFlags = {};
  if (slug && PER_SCHOOL_JOBS.has(job) && /^[a-z0-9-]{1,120}$/.test(slug)) flags.school = slug;
  const year = args.year;
  if (YEAR_JOBS.has(job) && typeof year === "string" && /^\d{4}$/.test(year)) flags.year = year;
  if (REFETCH_JOBS.has(job) && args["force-refresh"] === true) flags["force-refresh"] = true;
  return flags;
}

/** Mark requests whose runner stopped without reporting as failed, with a reason. */
export async function recoverStaleJobRequests(
  db: Database,
  hours: number = STALE_AFTER_HOURS,
): Promise<string[]> {
  const res = await db.execute<{ id: string }>(sql`
    update ingestion_job_requests
       set status = 'failed', finished_at = now(),
           error = ${`The runner stopped without recording a result (still running after ${hours} hours). Queue the job again.`}
     where status = 'running' and started_at < now() - make_interval(hours => ${hours})
    returning id`);
  return res.rows.map((r) => r.id);
}

/**
 * Atomically move the oldest queued request to `running` and return it. `SKIP LOCKED` lets two
 * runners work at once without ever claiming the same row.
 */
export async function claimNextJobRequest(db: Database): Promise<ClaimedJob | null> {
  const res = await db.execute<ClaimedJob>(sql`
    with claimed as (
      update ingestion_job_requests r
         set status = 'running', started_at = now(), error = null
       where r.id = (select id from ingestion_job_requests
                      where status = 'queued'
                      order by created_at, id
                      limit 1
                      for update skip locked)
      returning r.id, r.job, r.args, r.law_school_id
    )
    select c.id, c.job, c.args, s.slug
      from claimed c left join law_schools s on s.id = c.law_school_id`);
  return res.rows[0] ?? null;
}

/** Record how a claimed request ended. Only a request that is still `running` is changed. */
export async function finishJobRequest(
  db: Database,
  id: string,
  result: { outcome: JobOutcome } | { error: string; runIds: string[] },
): Promise<boolean> {
  const failed = "error" in result || result.outcome.failed;
  const runIds = "error" in result ? result.runIds : result.outcome.runIds;
  const error = "error" in result ? result.error.slice(0, 2000) : null;
  // The last run is the one an admin most needs (the one that failed, or the final step).
  const runId = runIds.at(-1) ?? null;
  const res = await db.execute(sql`
    update ingestion_job_requests
       set status = ${failed ? "failed" : "succeeded"}, finished_at = now(),
           run_id = ${runId}::uuid, error = ${error}
     where id = ${id}::uuid and status = 'running'`);
  return (res.rowCount ?? 0) > 0;
}

export type DrainResult = {
  recovered: string[];
  processed: { id: string; job: string; status: "succeeded" | "failed" }[];
};

/**
 * Run one claimed request and store its outcome, or the error it threw, on the request row.
 * Run ids the job reported (or attached to its error) are kept either way.
 */
async function runClaimed(
  db: Database,
  claimed: ClaimedJob,
  job: JobRequestJob,
  execute: JobExecutor,
): Promise<DrainResult["processed"][number]> {
  const runIds: string[] = [];
  try {
    const outcome = await execute(job, safeJobFlags(job, claimed.args ?? {}, claimed.slug));
    runIds.push(...outcome.runIds);
    await finishJobRequest(db, claimed.id, { outcome });
    return { id: claimed.id, job, status: outcome.failed ? "failed" : "succeeded" };
  } catch (err) {
    const runs = (err as { runIds?: unknown })?.runIds;
    if (Array.isArray(runs)) runIds.push(...runs.filter((r): r is string => typeof r === "string"));
    await finishJobRequest(db, claimed.id, {
      error: err instanceof Error ? err.message : String(err),
      runIds,
    });
    return { id: claimed.id, job, status: "failed" };
  }
}

/**
 * Run up to `max` queued requests, oldest first. One failing job never stops the others; its
 * error is stored on the request row.
 */
export async function drainJobQueue(
  db: Database,
  opts: { max: number; execute: JobExecutor; log?: (line: string) => void },
): Promise<DrainResult> {
  const log = opts.log ?? (() => undefined);
  const max = Math.max(0, Math.min(50, Math.trunc(opts.max)));
  const recovered = await recoverStaleJobRequests(db);
  for (const id of recovered)
    log(`! request ${id} was still running after the limit; marked failed`);
  const processed: DrainResult["processed"] = [];
  for (let i = 0; i < max; i++) {
    const claimed = await claimNextJobRequest(db);
    if (!claimed) break;
    const forSchool = claimed.slug ? ` for ${claimed.slug}` : "";
    log(`▷ queued request ${claimed.id}: ${claimed.job}${forSchool}`);
    if (!isRequestableJob(claimed.job)) {
      await finishJobRequest(db, claimed.id, {
        error: `Unknown job "${claimed.job}".`,
        runIds: [],
      });
      processed.push({ id: claimed.id, job: claimed.job, status: "failed" });
      continue;
    }
    processed.push(await runClaimed(db, claimed, claimed.job, opts.execute));
  }
  log(processed.length ? `Ran ${processed.length} queued job(s).` : "No queued data jobs.");
  return { recovered, processed };
}
