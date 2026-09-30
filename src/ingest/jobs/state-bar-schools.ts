import { sql } from "drizzle-orm";
import { stateBarSchools } from "@/db/schema";
import { CALBAR_URL, parseCalBarSchools } from "@/lib/world/calbar";
import { siteHost } from "@/lib/world/wikidata";
import { politeFetch } from "../http";
import { SOURCES } from "../sources";
import { ensureDataSource, fetchFailureToError, recordError, saveSnapshot } from "../store";
import type { RunContext } from "../store";

/** Fewer rows than this means the page changed shape; nothing is written. */
const MIN_EXPECTED = 20;

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Read the State Bar of California's directory of law schools and store how it classifies each
 * school outside the ABA list. The page's robots.txt is respected. Each school is linked to its
 * entry in the world directory only when the website host (or, failing that, the exact name)
 * points at exactly one entry, so a wrong link is never made.
 */
export async function runStateBarSchoolsJob(ctx: RunContext) {
  const sourceId = await ensureDataSource(ctx.db, SOURCES.calBarSchools);
  const res = await politeFetch(CALBAR_URL, { respectRobots: true, retries: 2 });
  if (!res.ok) {
    await recordError(ctx, fetchFailureToError(res));
    return { imported: 0, error: `${res.code}: ${res.message}` };
  }
  const rows = parseCalBarSchools(res.body.toString("utf8"));
  if (rows.length < MIN_EXPECTED) {
    await recordError(ctx, {
      stage: "validate",
      code: "state_bar_schools_too_small",
      message: `Parsed only ${rows.length} schools; refusing to write.`,
      sourceUrl: CALBAR_URL,
    });
    return { imported: 0, parsed: rows.length };
  }
  ctx.counters.seen += rows.length;
  if (ctx.dryRun) return { parsed: rows.length, dryRun: true };

  await saveSnapshot(ctx, {
    dataSourceId: sourceId,
    fetched: res,
    title: "State Bar of California law school directory",
    parserVersion: "calbar-law-schools-v1",
  });

  const world = await ctx.db.execute<{ id: string; name: string; website_url: string | null }>(
    sql`select id, name, website_url from world_law_schools
        where country_code = 'US' and dissolved_year is null`,
  );
  const byHost = new Map<string, string[]>();
  const byName = new Map<string, string[]>();
  for (const w of world.rows) {
    const h = siteHost(w.website_url);
    if (h) byHost.set(h, [...(byHost.get(h) ?? []), w.id]);
    byName.set(norm(w.name), [...(byName.get(norm(w.name)) ?? []), w.id]);
  }
  const hostUse = new Map<string, number>();
  for (const r of rows) {
    const h = siteHost(r.websiteUrl);
    if (h) hostUse.set(h, (hostUse.get(h) ?? 0) + 1);
  }
  const only = (ids: string[] | undefined) => (ids?.length === 1 ? ids[0]! : null);

  let linked = 0;
  const values = rows.map((r) => {
    const h = siteHost(r.websiteUrl);
    const worldSchoolId =
      (h && hostUse.get(h) === 1 ? only(byHost.get(h)) : null) ?? only(byName.get(norm(r.name)));
    if (worldSchoolId) linked++;
    return {
      jurisdiction: "CA",
      ...r,
      worldSchoolId,
      sourceUrl: CALBAR_URL,
      retrievedAt: res.retrievedAt,
      lastSeenAt: res.retrievedAt,
      runId: ctx.runId,
    };
  });
  await ctx.db
    .insert(stateBarSchools)
    .values(values)
    .onConflictDoUpdate({
      target: [stateBarSchools.jurisdiction, stateBarSchools.name],
      set: {
        category: sql`excluded.category`,
        branchNote: sql`excluded.branch_note`,
        markerNote: sql`excluded.marker_note`,
        address: sql`excluded.address`,
        city: sql`excluded.city`,
        websiteUrl: sql`excluded.website_url`,
        worldSchoolId: sql`excluded.world_school_id`,
        retrievedAt: sql`excluded.retrieved_at`,
        lastSeenAt: sql`excluded.last_seen_at`,
        runId: sql`excluded.run_id`,
        updatedAt: new Date(),
      },
    });
  ctx.counters.inserted += rows.length;
  return { imported: rows.length, linkedToWorldDirectory: linked };
}
