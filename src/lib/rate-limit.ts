import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";

/**
 * Atomic fixed-window rate limiting in Postgres (safe across serverless instances).
 * `last_request` stores the start of the current window. One statement both checks and
 * increments, so concurrent requests cannot all pass on a stale read.
 */
export async function consumeRateLimit(
  key: string,
  rule: { window: number; max: number },
): Promise<{ allowed: boolean; retryAfter: number | null }> {
  const now = Date.now();
  const windowMs = rule.window * 1000;
  const res = await getDb().execute<{ count: number; last_request: string }>(sql`
    insert into rate_limits (key, count, last_request) values (${key}, 1, ${now})
    on conflict (key) do update set
      count = case when rate_limits.last_request < ${now - windowMs} then 1 else rate_limits.count + 1 end,
      last_request = case when rate_limits.last_request < ${now - windowMs} then ${now} else rate_limits.last_request end
    returning count, last_request`);
  const row = res.rows[0]!;
  const count = Number(row.count);
  if (count <= rule.max) return { allowed: true, retryAfter: null };
  const retryAfter = Math.max(1, Math.ceil((Number(row.last_request) + windowMs - now) / 1000));
  return { allowed: false, retryAfter };
}

/** Throws a user-safe error when the limit is exceeded. */
export async function enforceRateLimit(
  key: string,
  rule: { window: number; max: number },
): Promise<void> {
  const r = await consumeRateLimit(key, rule);
  if (!r.allowed) {
    throw new RateLimitError(r.retryAfter ?? rule.window);
  }
}

export class RateLimitError extends Error {
  constructor(public readonly retryAfter: number) {
    super(`Too many requests. Try again in ${retryAfter} seconds.`);
    this.name = "RateLimitError";
  }
}
