/**
 * PreLaw Advisor data CLI.
 *
 *   npm run data:schools   [-- --school <code|name> --council-html-dir <dir> --no-browser]
 *   npm run data:aba509    [-- --year 2025 | --years 2017-2025 --school <code|name> --dry-run]
 *   npm run data:employment [-- --year 2025 | --years 2011-2025]
 *   npm run data:bar       [-- --year 2026 | --years 2018-2026]
 *   npm run data:admissions [-- --school <slug> --limit 20 --dry-run]
 *                           [--contacts-only]   admissions email + financial-aid page only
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
 *   npm run data:opportunities -- expire    (closes listings whose fixed deadline passed; daily)
 *   npm run data:opportunities -- curated [--file <path>] [--publish] [--actor <email>]
 *                                           (loads human-read curated files through review)
 *   npm run data:bar-jurisdictions          (publishes verified bar admission authorities)
 *   npm run data:bar-requirements [-- --check | --check-html-dir <dir>]
 *                                           (publishes the reviewed NCBE requirement facts;
 *                                            --check re-reads NCBE's charts and reports drift)
 *   npm run data:interview-questions        (publishes the interview practice bank)
 *   npm run data:scholarships [-- reverify [--limit N --slug s] | expire] [--dry-run]
 *                                           (loads the scholarship seed as pending review;
 *                                            reverify re-reads provider pages; expire flags
 *                                            past deadlines. --publish-reviewed is the site
 *                                            owner's explicit opt-in to list seed records)
 *   npm run data:trim-snapshots [-- --since 2026-09-01]
 *                                           (keeps stored page bytes only where published or
 *                                            pending data cites them, as the scheduled jobs do;
 *                                            URL, hash and size stay on every snapshot)
 *   npm run data:resources [-- check [--slug <slug> --limit N]]
 *                                           (loads the Resource Library seed; "check" re-checks
 *                                            every link and flags moved/broken ones for review)
 *
 * One school failing never aborts a batch: failures are recorded as ingestion errors and
 * summarised at the end.
 */
import fs from "node:fs";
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
 * first. Web requests only queue work; this trusted CLI does it (scheduled by
 * `.github/workflows/data-jobs.yml`). Claiming, stale recovery, argument filtering and outcome
 * recording live in `src/ingest/job-queue.ts`.
 */
async function drainQueue(args: Args) {
  const { getDb } = await import("@/lib/db/client");
  const { drainJobQueue } = await import("@/ingest/job-queue");
  const max = Number(args.flags.max ?? 10);
  const res = await drainJobQueue(getDb(), {
    max: Number.isFinite(max) ? max : 10,
    log: (line) => console.info(line),
    execute: async (job, flags) => {
      const runIds: string[] = [];
      let failed = false;
      try {
        await exec(
          job,
          { _: [job], flags },
          {
            onRun: (id) => runIds.push(id),
            onStatus: (status) => {
              if (status === "failed") failed = true;
            },
          },
        );
      } catch (err) {
        // Keep the run ids so the request links to the run that failed.
        throw Object.assign(err instanceof Error ? err : new Error(String(err)), { runIds });
      }
      return { runIds, failed };
    },
  });
  if (res.processed.some((p) => p.status === "failed")) process.exitCode = 1;
}

/** `data:scholarships` runs "reverify" or "expire" when named, and loads the seed otherwise. */
function scholarshipsMode(sub: string | undefined): "load" | "reverify" | "expire" {
  return sub === "reverify" || sub === "expire" ? sub : "load";
}

type ExecHooks = { onRun?: (runId: string) => void; onStatus?: (status: string) => void };

async function exec(cmd: string | undefined, args: Args, hooks: ExecHooks = {}) {
  const { getDb } = await import("@/lib/db/client");
  const { startRun, finishRun, trimSnapshotArchive } = await import("@/ingest/store");
  const { bumpPublicDataVersion } = await import("@/lib/public-data-version");
  const { sql } = await import("drizzle-orm");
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
    // The database's clock, because snapshot `created_at` is set by the database.
    const since = new Date(
      (await db.execute<{ t: string }>(sql`select now()::text as t`)).rows[0]!.t,
    );
    const ctx = await startRun(db, job, { ...args.flags, argv: args._ }, { dryRun });
    hooks.onRun?.(ctx.runId);
    console.info(`▶ ${job}${dryRun ? " (dry run)" : ""} — run ${ctx.runId}`);
    try {
      const summary = await fn(ctx);
      const status = await finishRun(ctx, summary as Record<string, unknown>);
      hooks.onStatus?.(status);
      const c = ctx.counters;
      console.info(
        `✔ ${job} ${status}: seen ${c.seen}, inserted ${c.inserted}, updated ${c.updated}, unchanged ${c.unchanged}, candidate changes ${c.candidates}, errors ${c.errors}`,
      );
      console.info(JSON.stringify(summary, null, 2).slice(0, 4000));
      return summary;
    } catch (err) {
      await finishRun(ctx, { fatal: err instanceof Error ? err.message : String(err) }, true);
      hooks.onStatus?.("failed");
      throw err;
    } finally {
      // Scheduled jobs write straight to the hosted database; keep only cited page bytes there.
      if (!dryRun && process.env.SNAPSHOT_RETENTION === "cited") {
        const trimmed = await trimSnapshotArchive(db, since);
        if (trimmed) console.info(`Trimmed stored bytes from ${trimmed} uncited snapshot(s).`);
      }
      // Public pages cache reads in memory until this number changes (src/lib/public-cache.ts).
      if (!dryRun) await bumpPublicDataVersion(db);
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
      //   [--limit N] | reverify [--limit N] | expire | curated [--file F] [--publish]
      const { runOpportunitiesJob } = await import("@/ingest/jobs/opportunities");
      const modes = ["reverify", "expire", "curated"] as const;
      const mode = modes.find((m) => m === args._[1]) ?? "discover";
      await run("opportunities", (ctx) =>
        runOpportunitiesJob(ctx, {
          mode,
          source: flag("source"),
          limit,
          seedRegistry: mode === "discover" && args.flags["seed-registry"] === true,
          files: flag("file") ? [flag("file")!] : undefined,
          publish: args.flags.publish === true,
          actorEmail: flag("actor"),
        }),
      );
      break;
    }
    case "scholarships": {
      // npm run data:scholarships [-- reverify [--limit N] [--slug s] | expire] [--dry-run]
      const { runScholarshipsJob } = await import("@/ingest/jobs/scholarships");
      const mode = scholarshipsMode(args._[1]);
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
    case "bar-requirements": {
      // npm run data:bar-requirements [-- --check | --check-html-dir <dir>]
      const { runBarRequirementsJob } = await import("@/ingest/jobs/bar-requirements");
      await run("bar_requirements", (ctx) =>
        runBarRequirementsJob(ctx, {
          checkLive: args.flags.check === true,
          checkHtmlDir: flag("check-html-dir"),
        }),
      );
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
          contactsOnly: !!args.flags["contacts-only"],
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
    case "trim-snapshots": {
      // One-off: apply the hosted retention rule to snapshots written before it existed.
      const since = flag("since") ?? "1970-01-01";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error("--since must look like 2026-09-01");
      if (dryRun) {
        console.info("Dry run: nothing trimmed.");
        break;
      }
      const trimmed = await trimSnapshotArchive(db, new Date(`${since}T00:00:00Z`));
      console.info(`Trimmed stored bytes from ${trimmed} snapshot(s) created since ${since}.`);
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
