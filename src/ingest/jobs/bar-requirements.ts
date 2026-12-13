import fs from "node:fs";
import path from "node:path";
import { and, eq, isNull } from "drizzle-orm";
import { barJurisdictionFacts, barJurisdictions } from "@/db/schema";
import { BAR_JURISDICTIONS } from "@/lib/bar/catalog";
import {
  barFactCoverage,
  factSummary,
  factTiming,
  validateBarSeed,
  type BarFactField,
  type BarRequirementsSeed,
  type SeedFact,
} from "@/lib/bar/requirements";
import { BAR_FACT_HOLDS, BAR_REVIEWER_PREFIX, noteFor } from "@/lib/bar/requirements-notes";
import seedJson from "@/lib/bar/requirements-seed.json";
import { politeFetch } from "../http";
import { parseCompGuideChart, type ParsedChart } from "../bar/comp-guide";
import {
  COMP_GUIDE_CHARTS,
  chartUrl,
  extractBarRequirements,
  type ChartKey,
} from "../bar/requirements-extract";
import { recordError, valuesEqual, type RunContext } from "../store";

export const BAR_REQUIREMENTS_SEED = seedJson as unknown as BarRequirementsSeed;

const catalog = new Map(BAR_JURISDICTIONS.map((j) => [j.code, j]));

/**
 * A reason to hold a fact for review when it contradicts the jurisdiction catalog, which was
 * read from other NCBE pages. Two official pages that disagree are not published either way.
 */
export function catalogConflict(f: SeedFact): string | null {
  const j = catalog.get(f.code);
  if (!j) return "jurisdiction is not in the catalog";
  if (f.field === "nextgen_exam") {
    const first = (f.value as { firstAdministration: string }).firstAdministration;
    if (first !== j.nextgenFirst)
      return `NCBE Chart 17 gives the first NextGen bar exam as ${first}, but NCBE's NextGen decisions table (read ${j.retrievedOn}) gives ${j.nextgenFirst ?? "TBA"}.`;
  }
  if (f.field === "mpre_validity") {
    const notRequired = (f.value as { rule: string }).rule === "not_required";
    if (notRequired !== (j.mpreRequired === "no"))
      return "The MPRE requirement in the chart differs from NCBE's jurisdiction page.";
  }
  return null;
}

type Row = typeof barJurisdictionFacts.$inferInsert;

/** The row a seed fact publishes as. */
export function factRow(seed: BarRequirementsSeed, f: SeedFact): Row {
  const key = `${f.code}:${f.field}`;
  const src = seed.sources[f.source]!;
  const hold = BAR_FACT_HOLDS[key] ?? catalogConflict(f);
  const charts = [f.source, ...f.alsoSources]
    .map((k) => `${seed.sources[k]!.url} (page dated ${seed.sources[k]!.modifiedOn ?? "unknown"})`)
    .join(", ");
  const remark = noteFor(f.code, f.field)
    ? " The note summarizes NCBE's supplemental remark in this site's words."
    : "";
  const held = hold ? ` Held for review: ${hold}` : "";
  const reviewNote = `${BAR_REVIEWER_PREFIX} Read ${charts} on ${seed.retrievedOn}. Value taken from the chart's main table (desktop view; the phone-only remarks copy is out of date and was ignored).${remark}${held}`;
  return {
    jurisdictionCode: f.code,
    field: f.field,
    value: f.value as unknown as Record<string, unknown>,
    summary: factSummary(
      f.field,
      f.value,
      factTiming(f.effectiveMonth, seed.retrievedOn) === "announced",
    ),
    detail: noteFor(f.code, f.field),
    effectiveMonth: f.effectiveMonth,
    sourceUrl: src.url,
    sourceTitle: `NCBE Comprehensive Guide to Bar Admission Requirements, ${src.title}`,
    sourceOrganization: seed.organization,
    sourceModifiedOn: src.modifiedOn,
    extraSources: f.alsoSources.map((k) => ({
      url: seed.sources[k]!.url,
      title: seed.sources[k]!.title,
    })),
    remarkFingerprint: f.remarkFingerprint,
    retrievedOn: seed.retrievedOn,
    verificationStatus: hold ? "pending_review" : "verified",
    reviewNote,
    verifiedAt: hold ? null : new Date(`${seed.retrievedOn}T00:00:00Z`),
  };
}

/** Columns that change what the fact says; a change in any of them supersedes the old row. */
const CONTENT = ["value", "summary", "detail", "effectiveMonth", "sourceUrl"] as const;
/** Columns that only record provenance or review; they are updated in place. */
const PROVENANCE = [
  "sourceTitle",
  "sourceOrganization",
  "sourceModifiedOn",
  "extraSources",
  "remarkFingerprint",
  "retrievedOn",
  "verificationStatus",
  "reviewNote",
  "verifiedAt",
] as const;

/** JSON with object keys sorted, so jsonb (which reorders keys) compares equal to the seed. */
export function canonicalJson(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)))
      : x,
  );
}

type Existing = typeof barJurisdictionFacts.$inferSelect;
const same = (prev: Existing, next: Row, cols: readonly (keyof Row & keyof Existing)[]) =>
  cols.every((c) =>
    c === "value" || c === "extraSources"
      ? canonicalJson(prev[c]) === canonicalJson(next[c])
      : valuesEqual(prev[c], next[c]),
  );

export type BarRequirementsOptions = {
  seed?: BarRequirementsSeed;
  /** Compare the seed with the live charts (robots.txt respected) instead of publishing. */
  checkLive?: boolean;
  /** Compare the seed with chart pages saved as `<dir>/chart-N.html` instead of publishing. */
  checkHtmlDir?: string;
  fetcher?: typeof politeFetch;
};

async function loadCharts(
  ctx: RunContext,
  opts: BarRequirementsOptions,
): Promise<Partial<Record<ChartKey, ParsedChart>>> {
  const charts: Partial<Record<ChartKey, ParsedChart>> = {};
  for (const key of Object.keys(COMP_GUIDE_CHARTS) as ChartKey[]) {
    if (opts.checkHtmlDir) {
      const file = path.join(opts.checkHtmlDir, `${key}.html`);
      if (fs.existsSync(file)) charts[key] = parseCompGuideChart(fs.readFileSync(file, "utf8"));
      continue;
    }
    const res = await (opts.fetcher ?? politeFetch)(chartUrl(key), {
      respectRobots: true,
      accept: /html/i,
      retries: 1,
      // reports.ncbex.org asks for a 10-second crawl delay.
      minHostIntervalMs: 10_000,
      cache: true,
    });
    if (!res.ok) {
      await recordError(ctx, {
        stage: "fetch",
        code: res.code,
        message: `could not read ${key}: ${res.message}`,
        sourceUrl: chartUrl(key),
        httpStatus: res.status,
      });
      continue;
    }
    charts[key] = parseCompGuideChart(res.body.toString("utf8"));
  }
  return charts;
}

/** Differences between the seed and freshly parsed charts, as readable lines. */
export function seedDrift(seed: BarRequirementsSeed, fresh: BarRequirementsSeed): string[] {
  const out: string[] = [];
  const key = (f: { code: string; field: BarFactField }) => `${f.code}:${f.field}`;
  const freshFacts = new Map(fresh.facts.map((f) => [key(f), f]));
  const charts = new Set(Object.keys(fresh.sources));
  for (const f of seed.facts) {
    if (!charts.has(f.source)) continue;
    const g = freshFacts.get(key(f));
    if (!g) out.push(`${key(f)}: no longer in ${f.source}`);
    else if (canonicalJson(f.value) !== canonicalJson(g.value))
      out.push(`${key(f)}: value changed`);
    else if (f.effectiveMonth !== g.effectiveMonth) out.push(`${key(f)}: effective month changed`);
    else if (f.remarkFingerprint !== g.remarkFingerprint)
      out.push(`${key(f)}: NCBE supplemental remark changed`);
    freshFacts.delete(key(f));
  }
  for (const k of freshFacts.keys()) out.push(`${k}: new in the charts`);
  return out;
}

/** Re-parse the live (or saved) charts and report each difference from the seed as an error. */
async function checkCharts(
  ctx: RunContext,
  seed: BarRequirementsSeed,
  opts: BarRequirementsOptions,
): Promise<Record<string, unknown>> {
  const charts = await loadCharts(ctx, opts);
  const fresh = extractBarRequirements(charts, seed.retrievedOn);
  for (const p of fresh.problems)
    await recordError(ctx, {
      stage: "parse",
      code: "bar_chart",
      message: `${p.chart}: ${p.message}`,
    });
  const drift = seedDrift(seed, fresh);
  for (const d of drift)
    await recordError(ctx, { stage: "validate", code: "bar_requirements_drift", message: d });
  return { checked: Object.keys(charts).length, drift: drift.length, changes: drift };
}

/** Jurisdiction codes the seed uses that are not in `bar_jurisdictions` yet. */
async function missingJurisdictions(ctx: RunContext, seed: BarRequirementsSeed): Promise<string[]> {
  const known = new Set(
    (await ctx.db.select({ code: barJurisdictions.code }).from(barJurisdictions)).map(
      (r) => r.code,
    ),
  );
  return [...new Set(seed.facts.map((f) => f.code))].filter((c) => !known.has(c));
}

type FactWrite = "inserted" | "updated" | "superseded" | "unchanged";

/**
 * Store one fact against the active row for its key. Same content and provenance: nothing.
 * Same content, new provenance: the row is updated. New content: the old row is superseded
 * (kept) and the new one inserted.
 */
async function writeFact(
  ctx: RunContext,
  prev: Existing | undefined,
  row: Row,
  now: Date,
): Promise<FactWrite> {
  if (prev && same(prev, row, CONTENT) && same(prev, row, PROVENANCE)) return "unchanged";
  if (prev && same(prev, row, CONTENT)) {
    await ctx.db
      .update(barJurisdictionFacts)
      .set({ ...row, updatedAt: now })
      .where(eq(barJurisdictionFacts.id, prev.id));
    return "updated";
  }
  await ctx.db.transaction(async (tx) => {
    if (prev) {
      await tx
        .update(barJurisdictionFacts)
        .set({ supersededAt: now, verificationStatus: "superseded", updatedAt: now })
        .where(
          and(eq(barJurisdictionFacts.id, prev.id), isNull(barJurisdictionFacts.supersededAt)),
        );
    }
    await tx.insert(barJurisdictionFacts).values(row);
  });
  return prev ? "superseded" : "inserted";
}

/**
 * Publish the reviewed bar requirements seed (`src/lib/bar/requirements-seed.json`) into
 * `bar_jurisdiction_facts`. Re-running changes nothing. A fact whose content changed supersedes
 * the old row, which is kept; facts that left the seed are reported, never deleted. Facts held
 * for review are stored as `pending_review` and never shown. With a check option, the live (or
 * saved) charts are re-parsed and differences are reported as errors; nothing is written.
 */
export async function runBarRequirementsJob(
  ctx: RunContext,
  opts: BarRequirementsOptions = {},
): Promise<Record<string, unknown>> {
  const seed = opts.seed ?? BAR_REQUIREMENTS_SEED;
  const problems = validateBarSeed(seed, new Set(catalog.keys()));
  if (problems.length) {
    for (const p of problems)
      await recordError(ctx, { stage: "validate", code: "bar_requirements_seed", message: p });
    return { published: false, problems };
  }

  if (opts.checkLive || opts.checkHtmlDir) return checkCharts(ctx, seed, opts);

  ctx.counters.seen += seed.facts.length;
  if (ctx.dryRun) return { dryRun: true, facts: seed.facts.length };

  const missing = await missingJurisdictions(ctx, seed);
  if (missing.length) {
    await recordError(ctx, {
      stage: "validate",
      code: "bar_jurisdictions_missing",
      message: `Run npm run data:bar-jurisdictions first; missing ${missing.join(", ")}`,
    });
    return { published: false, missingJurisdictions: missing };
  }

  const active = new Map(
    (
      await ctx.db
        .select()
        .from(barJurisdictionFacts)
        .where(isNull(barJurisdictionFacts.supersededAt))
    ).map((r) => [`${r.jurisdictionCode}:${r.field}`, r]),
  );
  const now = new Date();
  const counts: Record<FactWrite, number> = {
    inserted: 0,
    updated: 0,
    superseded: 0,
    unchanged: 0,
  };
  const held = new Map<string, string>();
  const published = new Set<string>();
  for (const f of seed.facts) {
    const k = `${f.code}:${f.field}`;
    const row = factRow(seed, f);
    if (row.verificationStatus === "pending_review")
      held.set(k, BAR_FACT_HOLDS[k] ?? catalogConflict(f) ?? "held");
    else published.add(k);
    const prev = active.get(k);
    active.delete(k);
    counts[await writeFact(ctx, prev, row, now)]++;
  }
  ctx.counters.inserted += counts.inserted;
  ctx.counters.updated += counts.updated + counts.superseded;
  ctx.counters.unchanged += counts.unchanged;

  const coverage = barFactCoverage([...catalog.keys()], published, seed.gaps, held).map((c) => ({
    field: c.field,
    withValue: c.withValue,
    missing: c.missing.map((m) => `${m.code}: ${m.reason}`),
  }));
  return {
    published: true,
    facts: seed.facts.length,
    inserted: counts.inserted,
    updated: counts.updated,
    superseded: counts.superseded,
    unchanged: counts.unchanged,
    heldForReview: [...held.keys()],
    outsideSeed: [...active.keys()],
    coverage,
  };
}
