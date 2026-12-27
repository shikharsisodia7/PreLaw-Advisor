import { sql } from "drizzle-orm";
import type { Queryable } from "@/lib/db/client";

/**
 * The one-row counter behind the public-page cache (migration 0042). Kept apart from
 * `public-cache.ts`, which is server-only, so the data CLI can bump it after a job writes.
 */

/** The current version, or null when the table is missing (migration not applied yet). */
export async function readPublicDataVersion(db: Queryable): Promise<string | null> {
  const rows = (
    await db.execute<{ v: string }>(
      sql`select version::text as v from public_data_version where id = 1`,
    )
  ).rows;
  return rows[0]?.v ?? null;
}

/** Tell every server instance that public data changed. Never throws: a stale page is not fatal. */
export async function bumpPublicDataVersion(db: Queryable): Promise<boolean> {
  try {
    await db.execute(sql`
      insert into public_data_version (id, version, bumped_at) values (1, 1, now())
      on conflict (id) do update
        set version = public_data_version.version + 1, bumped_at = now()`);
    return true;
  } catch (err) {
    console.warn(
      `Could not mark public data as changed; cached pages refresh within a day. ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return false;
  }
}
