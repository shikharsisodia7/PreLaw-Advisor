import fs from "node:fs/promises";
import { and, eq, isNull, notInArray, sql } from "drizzle-orm";
import { applicantProfileMajors, cipFieldAliases, cipFields } from "@/db/schema";
import {
  CIP_SOURCE_URL,
  CIP_VERSION,
  MAJOR_ALIASES,
  normalizeMajor,
  parseCipCsv,
  type CipRow,
} from "@/lib/taxonomy/cip";
import { politeFetch, type FetchSuccess } from "../http";
import { SOURCES } from "../sources";
import { ensureDataSource, fetchFailureToError, recordError, saveSnapshot } from "../store";
import type { RunContext } from "../store";

export type MajorsOptions = {
  /** Read the official CSV from disk instead of downloading it. */
  file?: string;
};

/**
 * Import the NCES CIP 2020 taxonomy, PreLaw Advisor's search aliases, and link profile majors
 * that were typed before the selector existed. Re-running is safe: codes are upserted and an
 * applicant's own wording is never changed.
 */
export async function runMajorsJob(ctx: RunContext, opts: MajorsOptions = {}) {
  const sourceId = await ensureDataSource(ctx.db, SOURCES.ncesCip);
  let fetched: FetchSuccess;
  if (opts.file) {
    fetched = {
      ok: true,
      url: CIP_SOURCE_URL,
      finalUrl: CIP_SOURCE_URL,
      status: 200,
      contentType: "text/csv",
      body: await fs.readFile(opts.file),
      retrievedAt: new Date(),
    };
  } else {
    const res = await politeFetch(CIP_SOURCE_URL, { respectRobots: true, retries: 2 });
    if (!res.ok) {
      await recordError(ctx, fetchFailureToError(res));
      return { imported: 0, error: `${res.code}: ${res.message}` };
    }
    fetched = res;
  }

  const parsed = parseCipCsv(fetched.body.toString("utf8"));
  for (const p of parsed.problems) {
    await recordError(ctx, {
      stage: "parse",
      code: "cip_row",
      message: p,
      sourceUrl: CIP_SOURCE_URL,
    });
  }
  // A truncated download must never replace a complete taxonomy.
  if (parsed.rows.length < 2000) {
    await recordError(ctx, {
      stage: "validate",
      code: "cip_too_small",
      message: `Parsed only ${parsed.rows.length} codes; refusing to import.`,
      sourceUrl: CIP_SOURCE_URL,
    });
    return { imported: 0, parsed: parsed.rows.length };
  }

  const snapshotId = await saveSnapshot(ctx, {
    dataSourceId: sourceId,
    fetched,
    title: `CIP ${CIP_VERSION} code list`,
    effectiveYear: Number(CIP_VERSION),
    parserVersion: "cip-csv-v1",
  });

  const counts = { codes: parsed.rows.length, aliases: 0, legacyLinked: 0 };
  ctx.counters.seen += parsed.rows.length;
  if (ctx.dryRun) return { ...counts, skippedInactiveCodes: parsed.skipped, dryRun: true };

  await upsertCodes(ctx, parsed.rows, snapshotId);
  counts.aliases = await upsertAliases(ctx, new Set(parsed.rows.map((r) => r.code)));
  counts.legacyLinked = await linkLegacyMajors(ctx);
  return {
    ...counts,
    skippedInactiveCodes: parsed.skipped,
    byLevel: {
      series: parsed.rows.filter((r) => r.level === 2).length,
      intermediate: parsed.rows.filter((r) => r.level === 4).length,
      programs: parsed.rows.filter((r) => r.level === 6).length,
    },
  };
}

async function upsertCodes(ctx: RunContext, rows: CipRow[], snapshotId: string | null) {
  const before = Number(
    (await ctx.db.execute<{ n: string }>(sql`select count(*)::text as n from cip_fields`)).rows[0]
      ?.n ?? 0,
  );
  // Parents first: rows are ordered by level, and each batch is a single statement.
  for (let i = 0; i < rows.length; i += 500) {
    const batch = rows.slice(i, i + 500).map((r) => ({
      ...r,
      cipVersion: CIP_VERSION,
      snapshotId,
    }));
    await ctx.db
      .insert(cipFields)
      .values(batch)
      .onConflictDoUpdate({
        target: cipFields.code,
        set: {
          title: sql`excluded.title`,
          level: sql`excluded.level`,
          seriesCode: sql`excluded.series_code`,
          parentCode: sql`excluded.parent_code`,
          cipVersion: sql`excluded.cip_version`,
          searchText: sql`excluded.search_text`,
          snapshotId: sql`excluded.snapshot_id`,
          updatedAt: new Date(),
        },
      });
  }
  const after = Number(
    (await ctx.db.execute<{ n: string }>(sql`select count(*)::text as n from cip_fields`)).rows[0]
      ?.n ?? 0,
  );
  ctx.counters.inserted += after - before;
  ctx.counters.unchanged += rows.length - (after - before);
}

async function upsertAliases(ctx: RunContext, known: Set<string>): Promise<number> {
  const values: { code: string; alias: string; normalized: string }[] = [];
  for (const [code, aliases] of Object.entries(MAJOR_ALIASES)) {
    if (!known.has(code)) {
      await recordError(ctx, {
        stage: "validate",
        code: "alias_unknown_code",
        message: `Alias list names ${code}, which is not in CIP ${CIP_VERSION}.`,
      });
      continue;
    }
    for (const alias of aliases) {
      const normalized = normalizeMajor(alias);
      if (normalized) values.push({ code, alias, normalized });
    }
  }
  if (!values.length) return 0;
  await ctx.db.insert(cipFieldAliases).values(values).onConflictDoNothing();
  // Aliases removed from the list are removed from search too.
  const keep = values.map((v) => `${v.code}|${v.normalized}`);
  await ctx.db
    .delete(cipFieldAliases)
    .where(notInArray(sql`${cipFieldAliases.code} || '|' || ${cipFieldAliases.normalized}`, keep));
  return values.length;
}

/**
 * Give a CIP code to profile majors typed as free text, but only on an exact normalized match
 * with a program title or alias. The applicant's wording stays in `original_text`; anything
 * that does not match exactly remains a custom major for the applicant to set.
 */
async function linkLegacyMajors(ctx: RunContext): Promise<number> {
  const pending = await ctx.db
    .select({
      id: applicantProfileMajors.id,
      text: applicantProfileMajors.originalText,
    })
    .from(applicantProfileMajors)
    .where(
      and(
        isNull(applicantProfileMajors.cipCode),
        sql`${applicantProfileMajors.originalText} is not null`,
      ),
    );
  if (!pending.length) return 0;
  const lookup = new Map<string, string>();
  const programs = await ctx.db
    .select({ code: cipFields.code, title: cipFields.title })
    .from(cipFields)
    .where(eq(cipFields.level, 6));
  for (const p of programs) {
    const k = normalizeMajor(p.title);
    if (k && !lookup.has(k)) lookup.set(k, p.code);
  }
  // Aliases win over titles: they were written for exactly this everyday wording.
  for (const a of await ctx.db.select().from(cipFieldAliases)) lookup.set(a.normalized, a.code);
  let linked = 0;
  for (const m of pending) {
    const code = lookup.get(normalizeMajor(m.text ?? ""));
    if (!code) continue;
    await ctx.db
      .update(applicantProfileMajors)
      .set({ cipCode: code, updatedAt: new Date() })
      .where(eq(applicantProfileMajors.id, m.id));
    linked++;
  }
  ctx.counters.updated += linked;
  return linked;
}
