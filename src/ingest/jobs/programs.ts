import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { lawSchools, programs } from "@/db/schema";
import { PROGRAM_TYPE_KEYS } from "@/lib/taxonomy/program-types";
import { politeFetch, type FetchFailure } from "../http";
import {
  extractPrograms,
  PARSER_VERSION_PROGRAMS,
  scoreProgramLinks,
  withinSchoolSite,
  type ProgramFinding,
  type ProgramLink,
} from "../programs/extract";
import { SOURCES } from "../sources";
import {
  applyRecord,
  ensureDataSource,
  recordError,
  saveSnapshot,
  type RunContext,
} from "../store";
import { setCoverageState } from "../coverage-states";
import type { CheckResult } from "../validate";

export type ProgramsOptions = {
  school?: string;
  /** Exactly these school slugs. */
  slugs?: string[];
  state?: string;
  /** Only propose programs of this type (a program_types key). */
  kind?: string;
  limit?: number;
  /** Re-request pages even when a fresh cached copy exists. */
  forceRefresh?: boolean;
  /** Pages fetched per school, homepage included. */
  maxPages?: number;
  /**
   * Extra pages to start from, per school slug, for a school whose homepage does not link to
   * its program lists. Only pages inside the school's own site are read.
   */
  starts?: Record<string, string[]>;
};

/** Crawled values always require human review before publication. */
const REVIEW: CheckResult = {
  rule: "crawled_value_requires_admin_review",
  passed: false,
  message: "Extracted from a school web page",
};

const MAX_PER_KIND = 40;

type School = {
  id: string;
  slug: string;
  name: string;
  website: string | null;
  state: string | null;
};

type Found = ProgramFinding & { pageUrl: string; snapshotId: string | null; pageTitle: string };

export async function runProgramsJob(ctx: RunContext, opts: ProgramsOptions = {}) {
  if (opts.kind && !PROGRAM_TYPE_KEYS.has(opts.kind))
    throw new Error(`Unknown program type "${opts.kind}"`);
  const src = await ensureDataSource(ctx.db, SOURCES.schoolPrograms);
  const all = await ctx.db
    .select({
      id: lawSchools.id,
      slug: lawSchools.slug,
      name: lawSchools.name,
      website: lawSchools.websiteUrl,
      state: lawSchools.state,
    })
    .from(lawSchools)
    .where(and(eq(lawSchools.directoryStatus, "active"), isNotNull(lawSchools.websiteUrl)));
  const targets = all
    .filter((s) => !opts.school || s.slug.includes(opts.school))
    .filter((s) => !opts.slugs || opts.slugs.includes(s.slug))
    .filter((s) => !opts.state || s.state === opts.state.toUpperCase())
    .slice(0, opts.limit ?? Infinity);

  const stats = {
    schools: targets.length,
    reachable: 0,
    blocked: 0,
    unreachable: 0,
    pagesFetched: 0,
    programsFound: 0,
    candidates: 0,
    schoolsWithPrograms: 0,
    byKind: {} as Record<string, number>,
  };

  const lanes = 4;
  const queues: School[][] = Array.from({ length: lanes }, () => []);
  targets.forEach((s, i) => queues[i % lanes]!.push(s));
  await Promise.all(
    queues.map(async (batch) => {
      for (const s of batch) {
        try {
          await crawlSchool(ctx, s, src, opts, stats);
        } catch (err) {
          await recordError(ctx, {
            stage: "fetch",
            code: "program_crawl_failed",
            message: err instanceof Error ? err.message : String(err),
            lawSchoolId: s.id,
            sourceUrl: s.website,
          });
        }
      }
    }),
  );
  return stats;
}

function blocked(f: FetchFailure): boolean {
  return (
    f.code === "robots_disallowed" ||
    f.status === 401 ||
    f.status === 403 ||
    f.status === 406 ||
    f.status === 429 ||
    f.status === 503
  );
}

type CrawlStats = {
  reachable: number;
  blocked: number;
  unreachable: number;
  pagesFetched: number;
  programsFound: number;
  candidates: number;
  schoolsWithPrograms: number;
  byKind: Record<string, number>;
};

/** Count, record and explain a homepage that could not be fetched. */
async function recordHomepageFailure(
  ctx: RunContext,
  s: School,
  home: FetchFailure,
  stats: CrawlStats,
) {
  const isBlocked = blocked(home);
  if (isBlocked) stats.blocked++;
  else stats.unreachable++;
  await recordError(ctx, {
    stage: "fetch",
    code: `programs_homepage_${home.code}`,
    message: home.message,
    lawSchoolId: s.id,
    sourceUrl: s.website,
    httpStatus: home.status,
  });
  const status = home.status ? ` ${home.status}` : "";
  await setCoverageState(ctx, {
    lawSchoolId: s.id,
    dimension: "programOfferings",
    state: "retrieval_blocked",
    reason: isBlocked
      ? `The school's site refused automated retrieval (${home.code}${status}).`
      : `The school's site could not be reached (${home.code}: ${home.message.slice(0, 120)}).`,
    sourceUrl: s.website,
    keepVerified: true,
  });
}

/** Reviewer-named start pages inside the school's own site, read before anything else. */
export function startLinks(urls: string[] | undefined, site: string): ProgramLink[] {
  return (urls ?? [])
    .filter((u) => withinSchoolSite(u, site))
    .map((url) => ({ url, text: "start page", score: 99 }));
}

/** Queue the strongest list links found on an index page that are not already seen or queued. */
function enqueueListLinks(queue: ProgramLink[], seen: Set<string>, links: ProgramLink[]) {
  for (const next of links.filter((l) => l.score >= 5).slice(0, 6)) {
    if (!seen.has(next.url.replace(/\/$/, "")) && !queue.some((q) => q.url === next.url))
      queue.push(next);
  }
}

/** One finding per (kind, name), preferring the most confident sighting, capped per kind. */
function keepBestFindings(found: Found[], onlyKind: string | undefined): Found[] {
  const best = new Map<string, Found>();
  for (const f of found) {
    if (onlyKind && f.kind !== onlyKind) continue;
    if (!PROGRAM_TYPE_KEYS.has(f.kind)) continue;
    const key = `${f.kind}|${f.name.toLowerCase()}`;
    const prev = best.get(key);
    if (!prev || f.confidence > prev.confidence) best.set(key, f);
  }
  const perKind = new Map<string, number>();
  return [...best.values()]
    .sort((a, b) => b.confidence - a.confidence)
    .filter((f) => {
      const n = (perKind.get(f.kind) ?? 0) + 1;
      perKind.set(f.kind, n);
      return n <= MAX_PER_KIND;
    });
}

/** Send each kept finding through applyRecord (always to review), one at a time. */
async function proposePrograms(ctx: RunContext, s: School, kept: Found[], stats: CrawlStats) {
  for (const f of kept) {
    stats.byKind[f.kind] = (stats.byKind[f.kind] ?? 0) + 1;
    const res = await applyRecord(ctx, {
      table: programs,
      tableName: "programs",
      key: { lawSchoolId: s.id, kind: f.kind, name: f.name },
      values: {
        description: null,
        partnerDegree: f.partnerDegree,
        degreePairing: f.degreePairing,
        url: f.url,
        sourceUrl: f.pageUrl,
        evidenceExcerpt: f.evidence.slice(0, 500),
        status: "active",
      },
      lawSchoolId: s.id,
      snapshotId: f.snapshotId,
      parserVersion: PARSER_VERSION_PROGRAMS,
      checks: [REVIEW],
      confidence: f.confidence,
      evidence: `${f.evidence} — on “${f.pageTitle}” (${f.pageUrl})`,
    });
    if (res.action === "pending") stats.candidates++;
  }
}

async function crawlSchool(
  ctx: RunContext,
  s: School,
  src: string,
  opts: ProgramsOptions,
  stats: CrawlStats,
) {
  const fetchOpts = {
    accept: /html/i,
    respectRobots: true,
    minHostIntervalMs: 1500,
    retries: 1,
    timeoutMs: 30_000,
    maxBytes: 4_000_000,
    cache: opts.forceRefresh ? ("refresh" as const) : true,
  };
  const home = await politeFetch(s.website!, fetchOpts);
  if (!home.ok) {
    await recordHomepageFailure(ctx, s, home, stats);
    return;
  }
  stats.reachable++;
  stats.pagesFetched++;

  // The site the school itself serves after redirects is the boundary for everything read.
  const site = home.finalUrl;
  const maxPages = opts.maxPages ?? 14;
  const seen = new Set<string>([home.finalUrl.replace(/\/$/, "")]);
  const queue = scoreProgramLinks(home.body.toString("utf8"), home.finalUrl, site).slice(0, 12);
  queue.unshift(...startLinks(opts.starts?.[s.slug], site));
  const found: Found[] = [];
  let pages = 1;

  const read = (html: string, url: string, snapshotId: string | null) => {
    const { page, findings } = extractPrograms(html, url, site);
    // Only the law school's own site is an official source for its programs.
    if (!withinSchoolSite(url, site)) return page;
    for (const f of findings)
      found.push({ ...f, pageUrl: url, snapshotId, pageTitle: page.h1 || page.title });
    return page;
  };

  // The homepage's own navigation often names clinics and centers directly.
  const homeSnapshot = await saveSnapshot(ctx, {
    dataSourceId: src,
    fetched: home,
    title: `${s.name} — home page`,
    lawSchoolId: s.id,
    parserVersion: PARSER_VERSION_PROGRAMS,
  });
  read(home.body.toString("utf8"), home.finalUrl, homeSnapshot);

  for (let i = 0; i < queue.length && pages < maxPages; i++) {
    const cand = queue[i]!;
    const key = cand.url.replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const res = await politeFetch(cand.url, fetchOpts);
    if (!res.ok) continue;
    pages++;
    stats.pagesFetched++;
    const html = res.body.toString("utf8");
    const snapshotId = await saveSnapshot(ctx, {
      dataSourceId: src,
      fetched: res,
      title: `${s.name} — ${cand.text || "program page"}`,
      lawSchoolId: s.id,
      parserVersion: PARSER_VERSION_PROGRAMS,
    });
    const page = read(html, res.finalUrl, snapshotId);
    // Index pages ("Academics", "Centers & Programs") lead to the lists themselves.
    if (i < 8 && (page.topic !== null || cand.score >= 5)) {
      enqueueListLinks(queue, seen, scoreProgramLinks(html, res.finalUrl, site));
    }
  }

  const kept = keepBestFindings(found, opts.kind);

  stats.programsFound += kept.length;
  if (kept.length) stats.schoolsWithPrograms++;
  const now = new Date();
  await proposePrograms(ctx, s, kept, stats);

  if (!ctx.dryRun) await markSeen(ctx, s.id, kept, now);

  await setCoverageState(ctx, {
    lawSchoolId: s.id,
    dimension: "programOfferings",
    state: kept.length ? "pending_review" : "parse_failed",
    reason: kept.length
      ? `${kept.length} program(s) read from ${pages} official page(s); awaiting review.`
      : `${pages} official page(s) were retrieved but no program names could be read from them.`,
    sourceUrl: home.finalUrl,
    snapshotId: homeSnapshot,
    keepVerified: true,
  });
}

/**
 * Refresh `last_seen_at` on published programs the crawl saw again. A published program the
 * crawl did NOT see is left untouched: one missed page is not evidence of removal, and
 * removal is a reviewed change (see proposeRemovals).
 */
async function markSeen(ctx: RunContext, lawSchoolId: string, kept: Found[], now: Date) {
  if (!kept.length) return;
  const names = kept.map((k) => k.name);
  await ctx.db
    .update(programs)
    .set({ lastSeenAt: now })
    .where(
      and(
        eq(programs.lawSchoolId, lawSchoolId),
        eq(programs.verificationStatus, "verified"),
        inArray(programs.name, names),
      ),
    );
}

/**
 * Published programs not seen for `staleDays` become removal candidates for review. Nothing
 * is removed automatically, and a removed program is kept with status "removed".
 */
export async function proposeRemovals(ctx: RunContext, staleDays = 120): Promise<number> {
  const stale = await ctx.db
    .select()
    .from(programs)
    .where(
      and(
        eq(programs.verificationStatus, "verified"),
        eq(programs.status, "active"),
        sql`${programs.lastSeenAt} < now() - make_interval(days => ${staleDays})`,
      ),
    );
  let n = 0;
  for (const p of stale) {
    const res = await applyRecord(ctx, {
      table: programs,
      tableName: "programs",
      key: { lawSchoolId: p.lawSchoolId, kind: p.kind, name: p.name },
      values: { status: "removed", removedAt: new Date() },
      lawSchoolId: p.lawSchoolId,
      snapshotId: p.snapshotId,
      parserVersion: PARSER_VERSION_PROGRAMS,
      checks: [
        {
          rule: "program_removal_requires_admin_review",
          passed: false,
          message: `Not seen on the school's site since ${p.lastSeenAt?.toISOString().slice(0, 10)}`,
        },
      ],
      confidence: 0.5,
      evidence: `“${p.name}” was last seen on ${p.sourceUrl ?? "the school's site"} on ${p.lastSeenAt?.toISOString().slice(0, 10)}.`,
    });
    if (res.action === "pending") n++;
  }
  return n;
}
