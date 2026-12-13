/**
 * PreLaw Advisor data CLI.
 *
 *   npm run data:schools   [-- --school <code|name> --council-html-dir <dir> --no-browser]
 *   npm run data:aba509    [-- --year 2025 | --years 2017-2025 --school <code|name> --dry-run]
 *   npm run data:employment [-- --year 2025 | --years 2011-2025]
 *   npm run data:bar       [-- --year 2026 | --years 2018-2026]
 *   npm run data:admissions [-- --school <slug> --limit 20 --dry-run]
 *   npm run data:world-schools [-- --dry-run]
 *   npm run data:state-bar-schools [-- --dry-run]
 *   npm run data:majors    [-- --file <CIPCode2020.csv> --dry-run]
 *   npm run data:practice-areas [-- --dry-run]           (publishes the taxonomy catalog)
 *   npm run data:programs  [-- --school <slug> --state CA --kind clinic --limit 20 --dry-run
 *                              --force-refresh --max-pages 14 --slugs a,b --starts starts.json]
 *   npm run data:area-links [-- --school <slug> --area <slug> --dry-run]
 *   npm run data:verify
 *   npm run data:refresh   (schools + latest 509/employment/bar + verify)
 *   npm run data:coverage  [-- --json <file> --md <file>]
 *   npm run data:links     [-- --school <slug> --limit 50]   (checks public official links)
 *   npm run data:reconcile509 -- --year 2025 [--school <slug>]   (compares 509 PDFs with imports)
 *   npm run data:queue     [-- --max 10]   (runs data jobs requested from the admin console)
 *   npm run data:careers                    (publishes the legal careers catalog)
 *   npm run data:opportunities -- discover|reverify [--source <id> --limit N]
 *                                           (creates review candidates; never publishes)
 *   npm run data:bar-jurisdictions          (publishes verified bar admission authorities)
 *   npm run data:interview-questions        (publishes the interview practice bank)
 *   npm run data:scholarships [-- reverify [--limit N --slug s] | expire] [--dry-run]
 *                                           (loads the scholarship seed as pending review;
 *                                            reverify re-reads provider pages; expire flags
 *                                            past deadlines. --publish-reviewed is the site
 *                                            owner's explicit opt-in to list seed records)
 *   npm run data:resources [-- check [--slug <slug> --limit N]]
 *                                           (loads the Resource Library seed; "check" re-checks
 *                                            every link and flags moved/broken ones for review)
 *
 * One school failing never aborts a batch: failures are recorded as ingestion errors and
 * summarised at the end.
 */
import fs from "node:fs";
import { sql } from "drizzle-orm";
import { loadEnv } from "../lib/load-env";

loadEnv();
// Crawled pages are cached on disk so a re-parse does not re-request them from the school.
process.env.CRAWL_CACHE_DIR ||= ".data/crawl-cache";

type Args = { _: string[]; flags: Record<string, string | boolean> };

function parseArgs(argv: string[]): Args {
  const out: Args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2) as [string, string | undefined];
      if (v !== undefined) out.flags[k] = v;
      else if (argv[i + 1] && !argv[i + 1]!.startsWith("--")) out.flags[k] = argv[++i]!;
      else out.flags[k] = true;
    } else out._.push(a);
  }
  return out;
}

function years(flags: Args["flags"], fallback: number[]): number[] {
  if (typeof flags.year === "string") return [Number(flags.year)];
  if (typeof flags.years === "string") {
    const m = /^(\d{4})-(\d{4})$/.exec(flags.years);
    if (!m) throw new Error("--years must look like 2017-2025");
    const out: number[] = [];
    for (let y = Number(m[1]); y <= Number(m[2]); y++) out.push(y);
    return out;
  }
  return fallback;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { getPool } = await import("@/lib/db/client");
  const started = Date.now();
  const now = new Date().getFullYear();
  try {
    if (args._[0] === "queue") await drainQueue(args);
    else await exec(args._[0], args);
  } finally {
    console.info(
      `Finished in ${((Date.now() - started) / 1000).toFixed(1)}s (report year default: latest ≤ ${now})`,
    );
    await getPool().end();
  }
}

/**
 * Runs data jobs an administrator requested from the console (`ingestion_job_requests`), oldest
 * first. Web requests only queue work; this trusted CLI does it.
 */
async function drainQueue(args: Args) {
  const { getDb } = await import("@/lib/db/client");
  const { ingestionJobRequests, lawSchools } = await import("@/db/schema");
  const { eq } = await import("drizzle-orm");
  const db = getDb();
  const max = Number(args.flags.max ?? 10);
  for (let i = 0; i < max; i++) {
    // Claim one request atomically so two workers never run the same job.
    const claimed = await db.execute<{ id: string }>(sql`
      update ingestion_job_requests set status = 'running', started_at = now()
      where id = (select id from ingestion_job_requests where status = 'queued'
                  order by created_at limit 1 for update skip locked)
      returning id`);
    const id = claimed.rows[0]?.id;
    if (!id) {
      console.info(i === 0 ? "No queued data jobs." : `Queue empty after ${i} job(s).`);
      return;
    }
    const [req] = await db
      .select({ r: ingestionJobRequests, slug: lawSchools.slug })
      .from(ingestionJobRequests)
      .leftJoin(lawSchools, eq(lawSchools.id, ingestionJobRequests.lawSchoolId))
      .where(eq(ingestionJobRequests.id, id));
    const r = req!.r;
    const flags: Args["flags"] = { ...r.args };
    if (req!.slug) flags.school = req!.slug;
    const forSchool = req!.slug ? ` for ${req!.slug}` : "";
    console.info(`▷ queued request ${id}: ${r.job}${forSchool}`);
    await runQueuedRequest(id, r.job, flags);
  }
}

/** Run one claimed request and record how it ended on the request row. */
async function runQueuedRequest(id: string, job: string, flags: Args["flags"]) {
  const { getDb } = await import("@/lib/db/client");
  const { ingestionJobRequests, ingestionRuns } = await import("@/db/schema");
  const { desc, eq, gte } = await import("drizzle-orm");
  const db = getDb();
  const startedAt = new Date();
  try {
    await exec(job, { _: [job], flags });
    const [run] = await db
      .select({ id: ingestionRuns.id, status: ingestionRuns.status })
      .from(ingestionRuns)
      .where(gte(ingestionRuns.startedAt, startedAt))
      .orderBy(desc(ingestionRuns.startedAt))
      .limit(1);
    await db
      .update(ingestionJobRequests)
      .set({
        status: run?.status === "failed" ? "failed" : "succeeded",
        runId: run?.id ?? null,
        finishedAt: new Date(),
      })
      .where(eq(ingestionJobRequests.id, id));
  } catch (err) {
    await db
      .update(ingestionJobRequests)
      .set({
        status: "failed",
        error: (err instanceof Error ? err.message : String(err)).slice(0, 2000),
        finishedAt: new Date(),
      })
      .where(eq(ingestionJobRequests.id, id));
  }
}

async function exec(cmd: string | undefined, args: Args) {
  const { getDb } = await import("@/lib/db/client");
  const { startRun, finishRun } = await import("@/ingest/store");
  const db = getDb();
  const dryRun = !!args.flags["dry-run"];
  const school = typeof args.flags.school === "string" ? args.flags.school : undefined;
  const flag = (k: string) =>
    typeof args.flags[k] === "string" ? String(args.flags[k]) : undefined;
  const limit = args.flags.limit ? Number(args.flags.limit) : undefined;

  const run = async <T>(
    job: Parameters<typeof startRun>[1],
    fn: (ctx: Awaited<ReturnType<typeof startRun>>) => Promise<T>,
  ) => {
    const ctx = await startRun(db, job, { ...args.flags, argv: args._ }, { dryRun });
    console.info(`▶ ${job}${dryRun ? " (dry run)" : ""} — run ${ctx.runId}`);
    try {
      const summary = await fn(ctx);
      const status = await finishRun(ctx, summary as Record<string, unknown>);
      const c = ctx.counters;
      console.info(
        `✔ ${job} ${status}: seen ${c.seen}, inserted ${c.inserted}, updated ${c.updated}, unchanged ${c.unchanged}, candidate changes ${c.candidates}, errors ${c.errors}`,
      );
      console.info(JSON.stringify(summary, null, 2).slice(0, 4000));
      return summary;
    } catch (err) {
      await finishRun(ctx, { fatal: err instanceof Error ? err.message : String(err) }, true);
      throw err;
    }
  };

  switch (cmd) {
    case "careers": {
      const { runCareersJob } = await import("@/ingest/jobs/careers");
      await run("careers", (ctx) => runCareersJob(ctx));
      break;
    }
    case "opportunities": {
      // npm run data:opportunities -- discover --seed-registry | discover [--source <id>]
      //   [--limit N] | reverify [--limit N]
      const { runOpportunitiesJob } = await import("@/ingest/jobs/opportunities");
      const mode = args._[1] === "reverify" ? "reverify" : "discover";
      await run("opportunities", (ctx) =>
        runOpportunitiesJob(ctx, {
          mode,
          source: flag("source"),
          limit,
          seedRegistry: mode === "discover" && args.flags["seed-registry"] === true,
        }),
      );
      break;
    }
    case "scholarships": {
      // npm run data:scholarships [-- reverify [--limit N] [--slug s] | expire] [--dry-run]
      const { runScholarshipsJob } = await import("@/ingest/jobs/scholarships");
      const sub = args._[1];
      const mode = sub === "reverify" || sub === "expire" ? sub : "load";
      await run("scholarships", (ctx) =>
        runScholarshipsJob(ctx, {
          mode,
          limit,
          slug: flag("slug"),
          publish: args.flags["publish-reviewed"] === true,
        }),
      );
      break;
    }
    case "bar-jurisdictions": {
      const { runBarJurisdictionsJob } = await import("@/ingest/jobs/bar-jurisdictions");
      await run("bar_jurisdictions", (ctx) => runBarJurisdictionsJob(ctx));
      break;
    }
    case "interview-questions": {
      const { runInterviewQuestionsJob } = await import("@/ingest/jobs/interview-questions");
      await run("interview_questions", (ctx) => runInterviewQuestionsJob(ctx));
      break;
    }
    case "resources": {
      const jobs = await import("@/ingest/jobs/resources");
      if (args._[1] === "check")
        await run("resources", (ctx) =>
          jobs.runResourcesCheckJob(ctx, { limit, slug: flag("slug") }),
        );
      else await run("resources", (ctx) => jobs.runResourcesLoadJob(ctx));
      break;
    }
    case "schools": {
      const { runSchoolsJob } = await import("@/ingest/jobs/schools");
      await run("schools", (ctx) =>
        runSchoolsJob(ctx, {
          school,
          councilHtmlDir:
            typeof args.flags["council-html-dir"] === "string"
              ? args.flags["council-html-dir"]
              : undefined,
          browser: !args.flags["no-browser"],
        }),
      );
      break;
    }
    case "aba509": {
      const { runAba509Job } = await import("@/ingest/jobs/aba509");
      await run("aba509", (ctx) => runAba509Job(ctx, { years: years(args.flags, []), school }));
      break;
    }
    case "employment": {
      const { runEmploymentJob } = await import("@/ingest/jobs/outcomes");
      await run("employment", (ctx) =>
        runEmploymentJob(ctx, { years: years(args.flags, []), school }),
      );
      break;
    }
    case "bar": {
      const { runBarJob } = await import("@/ingest/jobs/outcomes");
      await run("bar", (ctx) => runBarJob(ctx, { years: years(args.flags, []), school }));
      break;
    }
    case "admissions": {
      const { runAdmissionsJob } = await import("@/ingest/jobs/admissions");
      await run("admissions", (ctx) =>
        runAdmissionsJob(ctx, {
          school,
          state: flag("state"),
          limit,
          skipCrawl: !!args.flags["skip-crawl"],
          forceRefresh: !!args.flags["force-refresh"],
        }),
      );
      break;
    }
    case "world-schools": {
      const { runWorldSchoolsJob } = await import("@/ingest/jobs/world-schools");
      await run("world_schools", (ctx) => runWorldSchoolsJob(ctx));
      break;
    }
    case "state-bar-schools": {
      const { runStateBarSchoolsJob } = await import("@/ingest/jobs/state-bar-schools");
      await run("state_bar_schools", (ctx) => runStateBarSchoolsJob(ctx));
      break;
    }
    case "majors": {
      const { runMajorsJob } = await import("@/ingest/jobs/majors");
      await run("majors", (ctx) => runMajorsJob(ctx, { file: flag("file") }));
      break;
    }
    case "practice-areas": {
      const { runTaxonomyJob } = await import("@/ingest/jobs/taxonomy");
      await run("practice_areas", (ctx) => runTaxonomyJob(ctx));
      break;
    }
    case "programs": {
      const { runProgramsJob } = await import("@/ingest/jobs/programs");
      await run("programs", (ctx) =>
        runProgramsJob(ctx, {
          school,
          state: flag("state"),
          kind: flag("kind"),
          limit,
          forceRefresh: !!args.flags["force-refresh"],
          maxPages: args.flags["max-pages"] ? Number(args.flags["max-pages"]) : undefined,
          slugs: flag("slugs")?.split(",").filter(Boolean),
          starts: flag("starts")
            ? (JSON.parse(fs.readFileSync(flag("starts")!, "utf8")) as Record<string, string[]>)
            : undefined,
        }),
      );
      break;
    }
    case "area-links": {
      const { runAreaLinksJob } = await import("@/ingest/jobs/practice-area-links");
      await run("practice_areas", (ctx) => runAreaLinksJob(ctx, { school, area: flag("area") }));
      break;
    }
    case "verify": {
      const { runVerifyJob } = await import("@/ingest/jobs/verify");
      await run("verify", (ctx) => runVerifyJob(ctx));
      break;
    }
    case "coverage": {
      const { buildCoverageReport, writeCoverageFiles } = await import("@/ingest/coverage");
      const report = await buildCoverageReport(db);
      const files = await writeCoverageFiles(report, {
        json: typeof args.flags.json === "string" ? args.flags.json : "docs/coverage/coverage.json",
        md: typeof args.flags.md === "string" ? args.flags.md : "docs/coverage/COVERAGE.md",
      });
      console.info(report.summaryText);
      console.info(`Wrote ${files.join(", ")}`);
      break;
    }
    case "refresh": {
      const { runSchoolsJob } = await import("@/ingest/jobs/schools");
      const { runAba509Job } = await import("@/ingest/jobs/aba509");
      const { runEmploymentJob, runBarJob } = await import("@/ingest/jobs/outcomes");
      const { runVerifyJob } = await import("@/ingest/jobs/verify");
      await run("schools", (ctx) => runSchoolsJob(ctx, { browser: !args.flags["no-browser"] }));
      await run("aba509", (ctx) => runAba509Job(ctx, { years: [] }));
      await run("employment", (ctx) => runEmploymentJob(ctx, { years: [] }));
      await run("bar", (ctx) => runBarJob(ctx, { years: [] }));
      await run("verify", (ctx) => runVerifyJob(ctx));
      break;
    }
    case "reconcile509": {
      const { runReconcile509Job } = await import("@/ingest/jobs/reconcile509");
      const y = typeof args.flags.year === "string" ? Number(args.flags.year) : Number.NaN;
      if (!Number.isInteger(y)) throw new Error("reconcile509 needs --year, e.g. --year 2025");
      await run("verify", (ctx) => runReconcile509Job(ctx, { year: y, school, limit }));
      break;
    }
    case "links": {
      const { runLinkCheckJob } = await import("@/ingest/jobs/links");
      await run("verify", (ctx) => runLinkCheckJob(ctx, { school, limit }));
      break;
    }
    default:
      console.error(`Unknown command "${cmd ?? ""}". See scripts/data/cli.ts for usage.`);
      process.exitCode = 2;
  }
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.stack : err);
  process.exit(1);
}
