import { and, eq } from "drizzle-orm";
import { authUser, userRoles } from "@/db/schema";
import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import { recordError, fetchFailureToError, type RunContext } from "../store";
import { loadCurated } from "../opportunities/curated-load";
import { discoverFromRegistry, expireListings, reverifyDue } from "../opportunities/pipeline";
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
 * expire: closes listings whose fixed deadline has passed (availability 'closed', an 'expired'
 *   review action). Publication never changes. Idempotent; meant for a daily scheduler.
 * curated [--file F] [--publish] [--actor email]: loads the human-read curated files in
 *   src/ingest/opportunities/curated through the review pipeline. Each entry's evidence excerpt
 *   is looked for again on the official page; an entry that fails becomes a needs_info candidate.
 *   --publish is the administrator's decision to publish the verified ones.
 *
 * discover, reverify and expire never create, verify or publish a listing.
 */

/** The administrator a delegated review is recorded for (null when none matches). */
async function adminActor(ctx: RunContext, email: string | undefined): Promise<string | null> {
  if (!email) return null;
  const [row] = await ctx.db
    .select({ id: authUser.id })
    .from(authUser)
    .innerJoin(userRoles, eq(userRoles.userId, authUser.id))
    .where(and(eq(authUser.email, email.toLowerCase()), eq(userRoles.role, "admin")))
    .limit(1);
  if (!row) throw new Error(`--actor ${email} is not an administrator in this database`);
  return row.id;
}
/** Load reviewed curated listing files (`--files`), publishing only with `--publish`. */
async function runCurated(
  ctx: RunContext,
  opts: { files?: string[]; publish?: boolean; actorEmail?: string },
  today: string,
): Promise<Record<string, unknown>> {
  const summary = await loadCurated(ctx.db, {
    paths: opts.files,
    publish: !!opts.publish,
    dryRun: ctx.dryRun,
    actorId: await adminActor(ctx, opts.actorEmail),
    today,
    log: ctx.log,
    onProblem: (message) => recordError(ctx, { stage: "validate", code: "curated_file", message }),
  });
  ctx.counters.seen += summary.listings;
  ctx.counters.inserted += ctx.dryRun ? 0 : summary.created + summary.sourcesAdded;
  ctx.counters.unchanged += summary.alreadyPresent;
  ctx.counters.candidates += summary.sentToReview;
  return { mode: "curated", publish: !!opts.publish, ...summary };
}

export async function runOpportunitiesJob(
  ctx: RunContext,
  opts: {
    mode: "discover" | "reverify" | "expire" | "curated";
    source?: string;
    limit?: number;
    seedRegistry?: boolean;
    files?: string[];
    publish?: boolean;
    actorEmail?: string;
  },
): Promise<Record<string, unknown>> {
  const today = todayIn(DEFAULT_TIME_ZONE);
  if (opts.mode === "expire") {
    const summary = await expireListings(ctx.db, { today, dryRun: ctx.dryRun, log: ctx.log });
    ctx.counters.seen += summary.due;
    ctx.counters.updated += summary.expired;
    return { mode: "expire", today, ...summary };
  }
  if (opts.mode === "curated") return runCurated(ctx, opts, today);
  if (opts.mode === "reverify") {
    const summary = await reverifyDue(ctx.db, {
      today,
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
