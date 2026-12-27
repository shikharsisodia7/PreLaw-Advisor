import "server-only";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { getDb } from "@/lib/db/client";
import { bumpPublicDataVersion, readPublicDataVersion } from "@/lib/public-data-version";

/**
 * Cache for public, non-personal reads (school profiles, the directory, guides).
 *
 * Every public page reads the session, so whole pages cannot be cached at the edge. Crawlers
 * still request them thousands of times a day, and each render used to read the database again:
 * in December 2026 that used up the free database plan's monthly network transfer.
 *
 * Results are kept in this server instance's memory, not in Vercel's data cache, because the
 * data cache is billed per read and write and the free allowance has no room for it. Fluid
 * compute reuses an instance across many requests, so most repeat reads are served from memory.
 * Each instance checks the one-row `public_data_version` table at most every 30 seconds and drops
 * everything when the number has changed. Admin publish actions and data jobs that write bump it.
 *
 * Rules:
 * - Only wrap reads that are the same for every visitor. Never wrap anything that takes a user
 *   id or reads through `withUserScope`.
 * - Arguments become part of the cache key, so pass plain values (ids, years, filters).
 * - Entries also expire after `PUBLIC_DATA_TTL` seconds. A failed reload keeps serving the last
 *   good value, so a page that was already cached stays up while the database is unreachable.
 * - Admin actions that publish or retract public data call `refreshPublicData()`.
 */
export const PUBLIC_DATA_TTL = 24 * 60 * 60;
/** How often an instance asks the database whether public data changed. */
export const VERSION_CHECK_MS = 30_000;
/** Upper bound on cached JSON per instance, in characters. */
const MAX_CACHED_CHARS = 48_000_000;

type Encoded =
  | { __pc: "date"; v: string }
  | { __pc: "map"; v: [unknown, unknown][] }
  | { __pc: "set"; v: unknown[] };

/** JSON with Dates, Maps and Sets kept. Entries are stored as text so every caller gets its own copy. */
export function encodeCached(value: unknown): string {
  return JSON.stringify(value, function (this: Record<string, unknown>, key, v: unknown) {
    const raw = this[key];
    if (raw instanceof Date) return { __pc: "date", v: raw.toISOString() } satisfies Encoded;
    if (raw instanceof Map) return { __pc: "map", v: [...raw.entries()] } satisfies Encoded;
    if (raw instanceof Set) return { __pc: "set", v: [...raw] } satisfies Encoded;
    return v;
  });
}

export function decodeCached<T>(text: string): T {
  return JSON.parse(text, (_key, v: unknown) => {
    if (v && typeof v === "object" && "__pc" in v) {
      const e = v as Encoded;
      if (e.__pc === "date") return new Date(e.v);
      if (e.__pc === "map") return new Map(e.v);
      if (e.__pc === "set") return new Set(e.v);
    }
    return v;
  }) as T;
}

type Entry = { text: string; at: number; version: string | null };

const store = new Map<string, Entry>();
const loading = new Map<string, Promise<string>>();
let storedChars = 0;
const known: { version: string | null; checkedAt: number } = { version: null, checkedAt: 0 };

/** The version this instance last saw, re-read from the database at most every 30 seconds. */
async function currentVersion(): Promise<string | null> {
  const now = Date.now();
  if (now - known.checkedAt < VERSION_CHECK_MS) return known.version;
  known.checkedAt = now;
  try {
    known.version = await readPublicDataVersion(getDb());
  } catch {
    // Database unreachable: keep the last known version and serve what is cached.
  }
  return known.version;
}

function remember(key: string, entry: Entry): void {
  const old = store.get(key);
  if (old) storedChars -= old.text.length;
  store.delete(key);
  store.set(key, entry);
  storedChars += entry.text.length;
  // Map order is insertion order, and hits are re-inserted, so the first key is the least recent.
  for (const [k, e] of store) {
    if (storedChars <= MAX_CACHED_CHARS || k === key) break;
    store.delete(k);
    storedChars -= e.text.length;
  }
}

/** Read `key` from memory, or run `load` once (shared by concurrent callers) and keep the result. */
export async function cachedRead<R>(key: string, ttl: number, load: () => Promise<R>): Promise<R> {
  const version = await currentVersion();
  const hit = store.get(key);
  if (hit && hit.version === version && Date.now() - hit.at < ttl * 1000) {
    remember(key, hit);
    return decodeCached<R>(hit.text);
  }
  let pending = loading.get(key);
  if (!pending) {
    pending = (async () => {
      const text = encodeCached(await load());
      remember(key, { text, at: Date.now(), version });
      return text;
    })();
    loading.set(key, pending);
    pending.then(
      () => loading.delete(key),
      () => loading.delete(key),
    );
  }
  try {
    return decodeCached<R>(await pending);
  } catch (err) {
    if (hit) return decodeCached<R>(hit.text);
    throw err;
  }
}

/** Forget everything cached in this instance. Tests use it; so does `refreshPublicData`. */
export function clearPublicCache(): void {
  store.clear();
  storedChars = 0;
  known.checkedAt = 0;
}

/**
 * Wrap a public loader. `name` must be unique per loader: it is the cache key prefix.
 * Outside the Next.js server (CLI scripts, unit and integration tests) the loader runs
 * directly.
 */
export function publicCached<A extends unknown[], R>(
  name: string,
  load: (...args: A) => Promise<R>,
  ttl: number = PUBLIC_DATA_TTL,
): (...args: A) => Promise<R> {
  return async (...args: A) => {
    if (!process.env.NEXT_RUNTIME) return load(...args);
    return cachedRead(`fn:${name}:${encodeCached(args)}`, ttl, () => load(...args));
  };
}

const dialect = new PgDialect();

/**
 * `getDb().execute(query)` for a public raw-SQL read, through the cache. Only `rows` is kept.
 * The compiled statement and its parameters are the cache key.
 */
export async function publicExecute<T extends Record<string, unknown>>(
  query: SQL,
  ttl: number = PUBLIC_DATA_TTL,
): Promise<{ rows: T[] }> {
  const run = async () => (await getDb().execute<T>(query)).rows as T[];
  if (!process.env.NEXT_RUNTIME) return { rows: await run() };
  const { sql: text, params } = dialect.sqlToQuery(query);
  return { rows: await cachedRead(`sql:${text}:${encodeCached(params)}`, ttl, run) };
}

type BuiltQuery<R> = PromiseLike<R> & { toSQL(): { sql: string; params: unknown[] } };

/** A public Drizzle query-builder read (`getDb().select()...`), through the cache. */
export async function publicQuery<R>(
  query: BuiltQuery<R>,
  ttl: number = PUBLIC_DATA_TTL,
): Promise<R> {
  if (!process.env.NEXT_RUNTIME) return query;
  const { sql: text, params } = query.toSQL();
  return cachedRead(`query:${text}:${encodeCached(params)}`, ttl, async () => query);
}

/**
 * Drop cached public reads everywhere: this instance at once, and every other instance at its
 * next version check (within 30 seconds). Call it after publishing or retracting public data.
 */
export async function refreshPublicData(): Promise<void> {
  clearPublicCache();
  await bumpPublicDataVersion(getDb());
}
