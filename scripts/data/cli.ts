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
 *                              --force-refresh --max-pages 14]
 *   npm run data:area-links [-- --school <slug> --area <slug> --dry-run]
 *   npm run data:verify
 *   npm run data:refresh   (schools + latest 509/employment/bar + verify)
 *   npm run data:coverage  [-- --json <file> --md <file>]
 *
 * One school failing never aborts a batch: failures are recorded as ingestion errors and
 * summarised at the end.
 */
import { loadEnv } from "../lib/load-env";

loadEnv();
// Crawled pages are cached on disk so a re-parse does not re-request them from the school.
process.env.CRAWL_CACHE_DIR ??= ".data/crawl-cache";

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
  const cmd = args._[0];
  const { getDb, getPool } = await import("@/lib/db/client");
  const { startRun, finishRun } = await import("@/ingest/store");
  const db = getDb();
  const dryRun = !!args.flags["dry-run"];
  const school = typeof args.flags.school === "string" ? args.flags.school : undefined;
  const flag = (k: string) =>
    typeof args.flags[k] === "string" ? String(args.flags[k]) : undefined;
  const limit = args.flags.limit ? Number(args.flags.limit) : undefined;
  const started = Date.now();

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

  const now = new Date().getFullYear();
  try {
    switch (cmd) {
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
          json:
            typeof args.flags.json === "string" ? args.flags.json : "docs/coverage/coverage.json",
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
      default:
        console.error(`Unknown command "${cmd ?? ""}". See scripts/data/cli.ts for usage.`);
        process.exitCode = 2;
    }
  } finally {
    console.info(
      `Finished in ${((Date.now() - started) / 1000).toFixed(1)}s (report year default: latest ≤ ${now})`,
    );
    await getPool().end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack : err);
  process.exit(1);
});
