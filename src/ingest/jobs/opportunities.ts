import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import { recordError, fetchFailureToError, type RunContext } from "../store";
import { discoverFromRegistry, reverifyDue } from "../opportunities/pipeline";
import { seedRegistry } from "../opportunities/registry-seed";

/**
 * npm run data:opportunities -- discover --seed-registry   (seed only; fetches nothing)
 * npm run data:opportunities -- discover [--source <id>] [--limit N]
 * npm run data:opportunities -- reverify [--limit N]
 *
 * discover --seed-registry: inserts curated registry sources whose URL is not in the registry
 *   yet (insert-only, idempotent; with --dry-run it only counts them). It fetches nothing,
 *   creates no candidates or listings and marks nothing verified.
 * discover: fetches active sources whose automated access is "allowed" (robots.txt respected)
 *   and records leads as review candidates. It does NOT seed the registry: a source is added
 *   only by an administrator or by an operator running --seed-registry on purpose.
 * reverify: re-checks published listings that are due and records the result.
 *
 * No mode creates, verifies or publishes a listing.
 */
export async function runOpportunitiesJob(
  ctx: RunContext,
  opts: {
    mode: "discover" | "reverify";
    source?: string;
    limit?: number;
    seedRegistry?: boolean;
  },
): Promise<Record<string, unknown>> {
  if (opts.mode === "reverify") {
    const summary = await reverifyDue(ctx.db, {
      today: todayIn(DEFAULT_TIME_ZONE),
      limit: opts.limit,
      dryRun: ctx.dryRun,
      log: ctx.log,
    });
    ctx.counters.seen += summary.due;
    ctx.counters.updated += ctx.dryRun ? 0 : summary.checked;
    return { mode: "reverify", ...summary };
  }

  if (opts.seedRegistry) {
    const seeded = await seedRegistry(ctx.db, { dryRun: ctx.dryRun });
    ctx.log(
      `  + ${seeded} registry source(s) ${ctx.dryRun ? "would be added (dry run)" : "added"}`,
    );
    if (!ctx.dryRun) ctx.counters.inserted += seeded;
    return { mode: "seed-registry", seeded, dryRun: ctx.dryRun };
  }

  if (opts.source && !/^[0-9a-f-]{36}$/i.test(opts.source))
    throw new Error("--source must be an opportunity_sources id (uuid)");
  const summary = await discoverFromRegistry(ctx.db, {
    sourceId: opts.source,
    limit: opts.limit,
    dryRun: ctx.dryRun,
    log: ctx.log,
    onFetchError: (f) => recordError(ctx, fetchFailureToError(f)),
  });
  ctx.counters.seen += summary.leadsFound;
  ctx.counters.candidates += summary.candidatesCreated;
  ctx.counters.unchanged += summary.duplicatesSkipped;
  if (summary.sourcesChecked === 0 && summary.sourcesSkipped.length === 0)
    ctx.log("  No active sources. Add one in the admin registry or run discover --seed-registry.");
  return { mode: "discover", ...summary };
}
