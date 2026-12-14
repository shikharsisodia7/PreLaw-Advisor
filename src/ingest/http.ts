/**
 * Polite HTTP client for ingestion and crawling.
 *
 * - identifies itself with a descriptive User-Agent
 * - enforces a minimum interval between requests to the same host
 * - bounds concurrency globally
 * - times out, retries transient failures with exponential backoff (never 4xx other than 429),
 *   waiting at least Retry-After and giving up when a server asks for more than a minute
 * - honors robots.txt Crawl-delay (capped at 30s)
 * - checks content type and size before returning a body
 * - consults robots.txt for crawl targets (structured official APIs are called explicitly)
 *
 * - optionally keeps a local page cache (CRAWL_CACHE_DIR) so a re-parse does not re-request
 *   pages a school already served within CRAWL_CACHE_TTL_HOURS
 *
 * A failed fetch is returned as a typed failure — callers must record it as an ingestion
 * error, never as evidence that data does not exist.
 */

import { isLineTerminator } from "@/lib/linear-text";
import { createHash, randomInt } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const USER_AGENT =
  process.env.CRAWLER_USER_AGENT ||
  "PreLawAdvisorBot/1.0 (educational research; polite crawler; honors robots.txt)";

export type FetchSuccess = {
  ok: true;
  url: string;
  finalUrl: string;
  status: number;
  contentType: string;
  body: Buffer;
  retrievedAt: Date;
};

export type FetchFailure = {
  ok: false;
  url: string;
  status: number | null;
  code:
    | "timeout"
    | "network"
    | "http_error"
    | "content_type"
    | "too_large"
    | "robots_disallowed"
    | "invalid_url";
  message: string;
};

export type FetchResult = FetchSuccess | FetchFailure;

export type FetchOptions = {
  timeoutMs?: number;
  retries?: number;
  maxBytes?: number;
  accept?: RegExp; // allowed content types
  respectRobots?: boolean;
  minHostIntervalMs?: number;
  headers?: Record<string, string>;
  /**
   * Reuse a cached copy of this URL when one is fresh. Only honoured when CRAWL_CACHE_DIR is
   * set. "refresh" ignores any cached copy but still stores the new response.
   */
  cache?: boolean | "refresh";
};

// ── page cache ──────────────────────────────────────────────────────────────

type CacheMeta = {
  url: string;
  finalUrl: string;
  status: number;
  contentType: string;
  retrievedAt: string;
};

function cachePaths(url: string): { meta: string; body: string } | null {
  const dir = process.env.CRAWL_CACHE_DIR;
  if (!dir) return null;
  const key = createHash("sha256").update(url).digest("hex");
  const base = path.join(dir, key.slice(0, 2), key);
  return { meta: `${base}.json`, body: `${base}.bin` };
}

async function readCache(url: string): Promise<FetchSuccess | null> {
  const p = cachePaths(url);
  if (!p) return null;
  try {
    const meta = JSON.parse(await fs.readFile(p.meta, "utf8")) as CacheMeta;
    const ttlMs = Number(process.env.CRAWL_CACHE_TTL_HOURS || 72) * 3_600_000;
    const retrievedAt = new Date(meta.retrievedAt);
    if (Date.now() - retrievedAt.getTime() > ttlMs) return null;
    return {
      ok: true,
      url,
      finalUrl: meta.finalUrl,
      status: meta.status,
      contentType: meta.contentType,
      body: await fs.readFile(p.body),
      // The time the page was actually retrieved, not the time the cache was read.
      retrievedAt,
    };
  } catch {
    return null;
  }
}

async function writeCache(res: FetchSuccess): Promise<void> {
  const p = cachePaths(res.url);
  if (!p) return;
  try {
    await fs.mkdir(path.dirname(p.meta), { recursive: true });
    await fs.writeFile(p.body, res.body);
    const meta: CacheMeta = {
      url: res.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      retrievedAt: res.retrievedAt.toISOString(),
    };
    await fs.writeFile(p.meta, JSON.stringify(meta));
  } catch {
    // A cache that cannot be written is only a missed optimisation.
  }
}

const hostLastRequest = new Map<string, number>();
const robotsCache = new Map<string, Promise<RobotsRules>>();
let active = 0;
const waiters: (() => void)[] = [];
const MAX_CONCURRENCY = Number(process.env.CRAWLER_CONCURRENCY || 4);

async function acquire(): Promise<void> {
  if (active < MAX_CONCURRENCY) {
    active++;
    return;
  }
  await new Promise<void>((resolve) => waiters.push(resolve));
  active++;
}

function release(): void {
  active--;
  waiters.shift()?.();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const RETRY_AFTER_CAP_MS = 60_000;

/** Parse a Retry-After header (delta-seconds or HTTP-date) into milliseconds; 0 when absent. */
export function retryAfterMs(header: string | null, now = Date.now()): number {
  if (!header) return 0;
  const v = header.trim();
  if (/^\d+$/.test(v)) return Number(v) * 1000;
  const at = Date.parse(v);
  return Number.isNaN(at) ? 0 : Math.max(0, at - now);
}

async function throttleHost(host: string, minIntervalMs: number): Promise<void> {
  const last = hostLastRequest.get(host) ?? 0;
  const wait = last + minIntervalMs - Date.now();
  hostLastRequest.set(host, Math.max(Date.now(), last + minIntervalMs));
  if (wait > 0) await sleep(wait);
}

// ── robots.txt ──────────────────────────────────────────────────────────────

export type RobotsRules = {
  allow: string[];
  disallow: string[];
  crawlDelayMs: number | null;
  /** Set when robots.txt could not be read and everything is refused for this run. */
  unreadable?: string;
};

type RobotsGroup = { agents: string[]; allow: string[]; disallow: string[]; delay: number | null };

/** Apply one non-agent robots.txt line to the group it belongs to. */
function applyRobotsRule(group: RobotsGroup, field: string, value: string) {
  if (field === "allow" && value) group.allow.push(value);
  else if (field === "disallow" && value) group.disallow.push(value);
  else if (field === "crawl-delay") {
    const n = Number(value);
    if (Number.isFinite(n) && n >= 0) group.delay = n * 1000;
  }
}

/**
 * A robots.txt line without its comment: `line.replace(/#.*$/, "")`, which cuts at the first
 * "#" after the last line terminator (a "." never crosses one).
 */
export function withoutComment(line: string): string {
  let last = -1;
  for (let i = 0; i < line.length; i++) if (isLineTerminator(line[i])) last = i;
  const hash = line.indexOf("#", last + 1);
  return hash < 0 ? line : line.slice(0, hash);
}

/** Parse robots.txt, returning the rules that apply to our agent (or `*`). */
export function parseRobots(text: string, agentToken = "prelawadvisorbot"): RobotsRules {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = withoutComment(rawLine).trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], allow: [], disallow: [], delay: null };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (current) applyRobotsRule(current, field, value);
  }
  // RFC 9309 §2.2.1: every group that names our agent applies, combined into one; only when
  // none does, every `*` group applies, combined.
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && agentToken.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
  if (!chosen.length) return { allow: [], disallow: [], crawlDelayMs: null };
  const delays = chosen.map((g) => g.delay).filter((d): d is number => d !== null);
  return {
    allow: chosen.flatMap((g) => g.allow),
    disallow: chosen.flatMap((g) => g.disallow),
    crawlDelayMs: delays.length ? Math.max(...delays) : null,
  };
}

function patternToRegex(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, String.raw`\$&`))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

/** Longest-match semantics (RFC 9309): the most specific matching rule wins; ties allow. */
export function isPathAllowed(rules: RobotsRules, pathWithQuery: string): boolean {
  let best: { len: number; allow: boolean } | null = null;
  for (const [list, allow] of [
    [rules.allow, true],
    [rules.disallow, false],
  ] as const) {
    for (const p of list) {
      if (patternToRegex(p).test(pathWithQuery)) {
        const len = p.length;
        if (!best || len > best.len || (len === best.len && allow)) best = { len, allow };
      }
    }
  }
  return best ? best.allow : true;
}

const refuseAll: RobotsRules = { allow: [], disallow: ["/"], crawlDelayMs: null };

/** The most specific code a failed fetch carries, such as SELF_SIGNED_CERT_IN_CHAIN. */
function fetchErrorCode(err: unknown): string {
  const e = err as { name?: string; cause?: { code?: string } };
  return e?.cause?.code ?? e?.name ?? "network error";
}

async function getRobots(origin: string): Promise<RobotsRules> {
  let p = robotsCache.get(origin);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(`${origin}/robots.txt`, {
          headers: { "User-Agent": USER_AGENT },
          signal: AbortSignal.timeout(10_000),
        });
        // 4xx → no restrictions (RFC 9309); 5xx/network → be conservative for this run.
        if (res.status >= 500)
          return { ...refuseAll, unreadable: `robots.txt answered HTTP ${res.status}` };
        if (!res.ok) return { allow: [], disallow: [], crawlDelayMs: null };
        return parseRobots(await res.text());
      } catch (err) {
        return {
          ...refuseAll,
          unreadable: `robots.txt could not be fetched (${fetchErrorCode(err)})`,
        };
      }
    })();
    robotsCache.set(origin, p);
  }
  return p;
}

export async function robotsAllows(url: string): Promise<boolean> {
  const u = new URL(url);
  const rules = await getRobots(u.origin);
  return isPathAllowed(rules, u.pathname + u.search);
}

// ── fetch ───────────────────────────────────────────────────────────────────

/**
 * Check robots.txt for the URL. Returns the failure to report when it is disallowed, else the
 * host interval to use (raised to the site's crawl-delay, capped at 30 s).
 */
async function robotsGate(
  parsed: URL,
  url: string,
  minHostIntervalMs: number,
): Promise<FetchFailure | number> {
  const rules = await getRobots(parsed.origin);
  if (!isPathAllowed(rules, parsed.pathname + parsed.search)) {
    return {
      ok: false,
      url,
      status: null,
      code: "robots_disallowed",
      // A robots.txt that could not be read refuses everything, but it is not the site's rule.
      message: rules.unreadable ? `Not fetched: ${rules.unreadable}` : "Disallowed by robots.txt",
    };
  }
  if (rules.crawlDelayMs) return Math.max(minHostIntervalMs, Math.min(rules.crawlDelayMs, 30_000));
  return minHostIntervalMs;
}

/** A non-2xx response: the failure, the server's Retry-After, and whether to try again. */
async function httpFailure(
  res: Response,
  url: string,
): Promise<{ failure: FetchFailure; retryAfter: number; retry: boolean }> {
  const failure: FetchFailure = {
    ok: false,
    url,
    status: res.status,
    code: "http_error",
    message: `HTTP ${res.status} ${res.statusText}`,
  };
  await res.body?.cancel();
  const retryAfter = retryAfterMs(res.headers.get("retry-after"));
  // A server asking for a long pause is respected by giving up, not by hammering sooner.
  if (retryAfter > RETRY_AFTER_CAP_MS) return { failure, retryAfter, retry: false };
  return { failure, retryAfter, retry: res.status === 429 || res.status >= 500 };
}

/** Read a 2xx response body, enforcing the expected content type and the size limit. */
async function readResponse(
  res: Response,
  url: string,
  opts: { accept: RegExp | undefined; maxBytes: number; cache: FetchOptions["cache"] },
): Promise<FetchResult> {
  const { accept, maxBytes, cache } = opts;
  const contentType = res.headers.get("content-type") ?? "";
  if (accept && !accept.test(contentType)) {
    await res.body?.cancel();
    return {
      ok: false,
      url,
      status: res.status,
      code: "content_type",
      message: `Unexpected content type "${contentType}"`,
    };
  }
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > maxBytes) {
    await res.body?.cancel();
    return {
      ok: false,
      url,
      status: res.status,
      code: "too_large",
      message: `Body ${declared} > ${maxBytes}`,
    };
  }
  const body = Buffer.from(await res.arrayBuffer());
  if (body.byteLength > maxBytes) {
    return {
      ok: false,
      url,
      status: res.status,
      code: "too_large",
      message: `Body exceeds ${maxBytes}`,
    };
  }
  const success: FetchSuccess = {
    ok: true,
    url,
    finalUrl: res.url || url,
    status: res.status,
    contentType,
    body,
    retrievedAt: new Date(),
  };
  if (cache) await writeCache(success);
  return success;
}

function thrownFailure(err: unknown, url: string): FetchFailure {
  const isTimeout =
    err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
  return {
    ok: false,
    url,
    status: null,
    code: isTimeout ? "timeout" : "network",
    message: err instanceof Error ? err.message : String(err),
  };
}

/** The per-host interval (robots.txt may lengthen it), or the failure when robots disallows. */
async function hostIntervalFor(
  parsed: URL,
  url: string,
  respectRobots: boolean,
  minHostIntervalMs: number,
): Promise<FetchFailure | number> {
  if (!respectRobots) return minHostIntervalMs;
  return robotsGate(parsed, url, minHostIntervalMs);
}

/** Exponential backoff with jitter, never shorter than the server's Retry-After. */
function retryDelayMs(attempt: number, retryAfter: number): number {
  return Math.max(retryAfter, Math.min(1_000 * 2 ** attempt, 20_000) + randomInt(500));
}

/** The URL parsed, when it is an absolute http(s) URL. */
function httpUrl(url: string): URL | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed : null;
  } catch {
    return null;
  }
}

/** A fresh cached copy whose content type is acceptable, or null. */
async function acceptableCacheHit(
  url: string,
  accept: RegExp | undefined,
): Promise<FetchSuccess | null> {
  const hit = await readCache(url);
  return hit && (!accept || accept.test(hit.contentType)) ? hit : null;
}

export async function politeFetch(url: string, opts: FetchOptions = {}): Promise<FetchResult> {
  const {
    timeoutMs = 45_000,
    retries = 3,
    maxBytes = 25 * 1024 * 1024,
    accept,
    respectRobots = false,
    minHostIntervalMs = 1_000,
    headers = {},
    cache = false,
  } = opts;

  const parsed = httpUrl(url);
  if (!parsed) {
    return { ok: false, url, status: null, code: "invalid_url", message: `Invalid URL: ${url}` };
  }

  const hostInterval = await hostIntervalFor(parsed, url, respectRobots, minHostIntervalMs);
  if (typeof hostInterval !== "number") return hostInterval;

  if (cache === true) {
    const hit = await acceptableCacheHit(url, accept);
    if (hit) return hit;
  }

  let lastFailure: FetchFailure | null = null;
  let retryAfter = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(retryDelayMs(attempt, retryAfter));
    await acquire();
    try {
      await throttleHost(parsed.host, hostInterval);
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "*/*", ...headers },
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const outcome = await httpFailure(res, url);
        lastFailure = outcome.failure;
        retryAfter = outcome.retryAfter;
        if (outcome.retry) continue;
        return lastFailure;
      }
      return await readResponse(res, url, { accept, maxBytes, cache });
    } catch (err) {
      lastFailure = thrownFailure(err, url);
    } finally {
      release();
    }
  }
  return (
    lastFailure ?? { ok: false, url, status: null, code: "network", message: "Unknown failure" }
  );
}
