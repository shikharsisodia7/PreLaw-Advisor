import { sql } from "drizzle-orm";
import { politeFetch } from "../http";
import { recordError, type RunContext } from "../store";

/**
 * Checks the official links the public site shows: school websites, program pages and the
 * pages cited for current-cycle requirements. Run with `npm run data:links`.
 *
 * Only a definite answer from the site counts as broken (404 or 410). A refusal (403, 429,
 * robots.txt) or a timeout is recorded as "could not check", because a blocked fetch is not
 * evidence that a page is gone. Results are ingestion errors on this run, which the admin
 * dashboard reads; nothing is changed or unpublished automatically.
 */
export type LinkCheckOptions = { school?: string; limit?: number };

export type LinkVerdict = "ok" | "broken" | "blocked" | "unreachable";

export function classifyLinkResult(
  r: { ok: true; status: number } | { ok: false; status: number | null; code: string },
): LinkVerdict {
  if (r.ok) return "ok";
  if (r.status === 404 || r.status === 410) return "broken";
  if (r.code === "robots_disallowed" || r.status === 401 || r.status === 403 || r.status === 429)
    return "blocked";
  // A page that answered with HTML we refused (wrong type, too large) still exists.
  if (r.code === "content_type" || r.code === "too_large") return "ok";
  return "unreachable";
}

function linkErrorCode(verdict: LinkVerdict): string {
  if (verdict === "broken") return "broken_source_link";
  return verdict === "blocked" ? "source_link_blocked" : "source_link_unreachable";
}

export async function runLinkCheckJob(ctx: RunContext, opts: LinkCheckOptions = {}) {
  const f = opts.school?.toLowerCase();
  const slugPattern = `%${f}%`;
  const slugFilter = f ? sql`and slug like ${slugPattern}` : sql``;
  const rows = await ctx.db.execute<{ url: string; school_id: string; slug: string; what: string }>(
    sql`
    with links as (
      select s.website_url as url, s.id as school_id, s.slug, 'school website' as what
        from law_schools s where s.directory_status = 'active' and s.website_url is not null
      union
      select coalesce(p.url, p.source_url), p.law_school_id, s.slug, 'program: ' || p.name
        from programs p join law_schools s on s.id = p.law_school_id
        where p.verification_status = 'verified' and p.status = 'active'
          and coalesce(p.url, p.source_url) is not null
      union
      select r.source_url, r.law_school_id, s.slug, 'admissions requirements'
        from admissions_requirements r join law_schools s on s.id = r.law_school_id
        where r.verification_status = 'verified' and r.source_url is not null
      union
      select d.source_url, d.law_school_id, s.slug, 'application deadline'
        from application_deadlines d join law_schools s on s.id = d.law_school_id
        where d.verification_status = 'verified' and d.source_url is not null
    )
    select distinct on (url) url, school_id, slug, what from links
    where url ~* '^https?://' ${slugFilter}
    order by url, what`,
  );
  const links = interleaveByHost(opts.limit ? rows.rows.slice(0, opts.limit) : rows.rows);
  ctx.log(`Checking ${links.length} distinct official links`);
  const tally: Record<LinkVerdict, number> = { ok: 0, broken: 0, blocked: 0, unreachable: 0 };
  const queue = [...links];
  const worker = async () => {
    for (let l = queue.shift(); l; l = queue.shift()) {
      ctx.counters.seen++;
      const res = await politeFetch(l.url, {
        respectRobots: true,
        retries: 1,
        timeoutMs: 25_000,
        maxBytes: 4 * 1024 * 1024,
        cache: true,
      });
      let verdict = classifyLinkResult(
        res.ok
          ? { ok: true, status: res.status }
          : { ok: false, status: res.status, code: res.code },
      );
      // Some sites answer every automated request with 404, home page included. A 404 is only
      // evidence that a page is gone when the same site's home page answers normally.
      if (verdict === "broken" && !(await siteAnswers(l.url))) verdict = "blocked";
      tally[verdict]++;
      if (verdict === "ok") continue;
      await recordError(ctx, {
        stage: "fetch",
        code: linkErrorCode(verdict),
        message: `${l.what} (${l.slug}): ${res.ok ? "" : res.message}`.slice(0, 500),
        lawSchoolId: l.school_id,
        sourceUrl: l.url,
        httpStatus: res.status,
      });
    }
  };
  // politeFetch spaces requests per host (honouring Crawl-delay). Interleaving hosts lets the
  // workers fetch from different schools at once instead of queuing behind one slow site.
  await Promise.all(Array.from({ length: 8 }, worker));
  return { checked: links.length, ...tally };
}

/** Round-robin by host so consecutive links come from different sites. */
export function interleaveByHost<T extends { url: string }>(links: T[]): T[] {
  const byHost = new Map<string, T[]>();
  for (const l of links) {
    let host = "";
    try {
      host = new URL(l.url).host;
    } catch {
      host = l.url;
    }
    byHost.set(host, [...(byHost.get(host) ?? []), l]);
  }
  const queues = [...byHost.values()];
  const out: T[] = [];
  const rounds = Math.max(0, ...queues.map((q) => q.length));
  for (let i = 0; i < rounds; i++) for (const q of queues) if (q[i]) out.push(q[i]!);
  return out;
}

const homeChecks = new Map<string, Promise<boolean>>();

/** Whether the link's host serves its home page to this crawler (cached per host per run). */
function siteAnswers(url: string): Promise<boolean> {
  let origin: string;
  try {
    origin = new URL(url).origin;
  } catch {
    return Promise.resolve(false);
  }
  let p = homeChecks.get(origin);
  if (!p) {
    p = politeFetch(`${origin}/`, {
      respectRobots: true,
      retries: 1,
      timeoutMs: 25_000,
      cache: true,
    }).then((r) => r.ok);
    homeChecks.set(origin, p);
  }
  return p;
}
