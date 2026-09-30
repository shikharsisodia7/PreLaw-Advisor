import { sql } from "drizzle-orm";
import { worldLawSchools } from "@/db/schema";
import { matchAbaByName } from "@/lib/world/match";
import {
  WIKIDATA_SPARQL_URL,
  WORLD_SCHOOLS_QUERY,
  parseWorldSchools,
  siteHost,
} from "@/lib/world/wikidata";
import { politeFetch } from "../http";
import { SOURCES } from "../sources";
import { ensureDataSource, fetchFailureToError, recordError, saveSnapshot } from "../store";
import type { RunContext } from "../store";

/** Fewer rows than this means the query or the service misbehaved; nothing is written. */
const MIN_EXPECTED = 800;

/**
 * List the world's law schools from Wikidata. Rows are upserted by Wikidata id; a school that
 * is missing from a later response keeps its row (`last_seen_at` shows when it was last
 * present). Schools on the ABA list are linked to their directory entry by website host, so the
 * two pages can point at each other.
 *
 * The SPARQL endpoint is a public API meant for programs and is called once per run with an
 * identifying user agent. It is the one source read without robots.txt, which governs page
 * crawlers and is not written for the query service.
 */
export async function runWorldSchoolsJob(ctx: RunContext) {
  const sourceId = await ensureDataSource(ctx.db, SOURCES.wikidata);
  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(WORLD_SCHOOLS_QUERY)}`;
  const res = await politeFetch(url, {
    respectRobots: false,
    retries: 2,
    timeoutMs: 120_000,
    headers: { Accept: "application/sparql-results+json" },
  });
  if (!res.ok) {
    await recordError(ctx, fetchFailureToError(res));
    return { imported: 0, error: `${res.code}: ${res.message}` };
  }
  const parsed = parseWorldSchools(JSON.parse(res.body.toString("utf8")));
  if (parsed.rows.length < MIN_EXPECTED) {
    await recordError(ctx, {
      stage: "validate",
      code: "world_schools_too_small",
      message: `Parsed only ${parsed.rows.length} schools; refusing to write.`,
      sourceUrl: WIKIDATA_SPARQL_URL,
    });
    return { imported: 0, parsed: parsed.rows.length };
  }
  ctx.counters.seen += parsed.rows.length;
  if (ctx.dryRun) return { parsed: parsed.rows.length, skipped: parsed.skipped, dryRun: true };

  await saveSnapshot(ctx, {
    dataSourceId: sourceId,
    fetched: res,
    title: "Wikidata law schools (SPARQL result)",
    parserVersion: "wikidata-world-schools-v1",
  });

  const aba = await ctx.db.execute<{ id: string; website_url: string | null }>(
    sql`select id, website_url from law_schools where directory_status = 'active'`,
  );
  const byHost = new Map<string, string>();
  for (const s of aba.rows) {
    const h = siteHost(s.website_url);
    if (h) byHost.set(h, s.id);
  }
  // Names and aliases of ABA schools, for schools whose website in Wikidata is missing or old.
  const names = await ctx.db.execute<{ id: string; name: string; alias: string | null }>(sql`
    select l.id, l.name, a.alias from law_schools l
    left join law_school_aliases a on a.law_school_id = l.id
    where l.directory_status = 'active'`);
  const abaNames = new Map<string, Set<string>>();
  for (const r of names.rows) {
    const set = abaNames.get(r.id) ?? new Set<string>();
    set.add(r.name);
    if (r.alias) set.add(r.alias);
    abaNames.set(r.id, set);
  }
  const abaList = [...abaNames.entries()].map(([id, n]) => ({ id, names: [...n] }));

  const before = Number(
    (await ctx.db.execute<{ n: string }>(sql`select count(*)::text as n from world_law_schools`))
      .rows[0]?.n ?? 0,
  );
  let linked = 0;
  for (let i = 0; i < parsed.rows.length; i += 200) {
    const batch = parsed.rows.slice(i, i + 200).map((r) => {
      const matched =
        byHost.get(siteHost(r.websiteUrl) ?? "") ??
        (r.countryCode === "US" && !r.dissolvedYear ? matchAbaByName(r.name, abaList) : null);
      if (matched) linked++;
      return {
        ...r,
        matchedLawSchoolId: matched,
        sourceUrl: `https://www.wikidata.org/wiki/${r.wikidataId}`,
        retrievedAt: res.retrievedAt,
        lastSeenAt: res.retrievedAt,
        runId: ctx.runId,
      };
    });
    await ctx.db
      .insert(worldLawSchools)
      .values(batch)
      .onConflictDoUpdate({
        target: worldLawSchools.wikidataId,
        set: {
          name: sql`excluded.name`,
          countryCode: sql`excluded.country_code`,
          countryName: sql`excluded.country_name`,
          city: sql`excluded.city`,
          websiteUrl: sql`excluded.website_url`,
          inceptionYear: sql`excluded.inception_year`,
          dissolvedYear: sql`excluded.dissolved_year`,
          parentName: sql`excluded.parent_name`,
          latitude: sql`excluded.latitude`,
          longitude: sql`excluded.longitude`,
          matchedLawSchoolId: sql`excluded.matched_law_school_id`,
          retrievedAt: sql`excluded.retrieved_at`,
          lastSeenAt: sql`excluded.last_seen_at`,
          runId: sql`excluded.run_id`,
          updatedAt: new Date(),
        },
      });
  }
  const after = Number(
    (await ctx.db.execute<{ n: string }>(sql`select count(*)::text as n from world_law_schools`))
      .rows[0]?.n ?? 0,
  );
  ctx.counters.inserted += after - before;
  ctx.counters.unchanged += parsed.rows.length - (after - before);
  return {
    schools: parsed.rows.length,
    newlyAdded: after - before,
    linkedToAbaDirectory: linked,
    withWebsite: parsed.rows.filter((r) => r.websiteUrl).length,
    skippedWithoutName: parsed.skipped,
  };
}
