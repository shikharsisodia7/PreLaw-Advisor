import "server-only";
import { and, asc, inArray, isNull } from "drizzle-orm";
import { barJurisdictionFacts, barJurisdictions } from "@/db/schema";
import { BAR_JURISDICTIONS, type BarJurisdiction } from "@/lib/bar/catalog";
import { getDb } from "@/lib/db/client";
import {
  BAR_FACT_FIELDS,
  type BarFactField,
  type BarRequirementsSeed,
} from "@/lib/bar/requirements";
import requirementsSeed from "@/lib/bar/requirements-seed.json";
import { publicCached } from "@/lib/public-cache";

export type JurisdictionRow = typeof barJurisdictions.$inferSelect & {
  /** From the code catalog (NCBE decisions table); the table has no column for it. */
  nextgenFirst: string | null;
};

const catalog = new Map<string, BarJurisdiction>(BAR_JURISDICTIONS.map((j) => [j.code, j]));

/** Published jurisdictions (public table). Empty until `npm run data:bar-jurisdictions` runs. */
async function listJurisdictionsUncached(): Promise<JurisdictionRow[]> {
  const rows = await getDb().select().from(barJurisdictions).orderBy(asc(barJurisdictions.name));
  return rows.map((r) => ({ ...r, nextgenFirst: catalog.get(r.code)?.nextgenFirst ?? null }));
}

async function getJurisdictionUncached(code: string): Promise<JurisdictionRow | null> {
  if (!/^[A-Za-z]{2}$/.test(code)) return null;
  const all = await listJurisdictions();
  return all.find((r) => r.code === code.toUpperCase()) ?? null;
}

export type JurisdictionFact = {
  field: BarFactField;
  value: Record<string, unknown>;
  detail: string | null;
  effectiveMonth: string | null;
  sourceUrl: string;
  sourceTitle: string;
  sourceModifiedOn: string | null;
  extraSources: { url: string; title: string }[];
  retrievedOn: string;
};

export type JurisdictionFacts = {
  /** Verified, current (not superseded) facts by field. */
  facts: Partial<Record<BarFactField, JurisdictionFact>>;
  /** Fields with a value awaiting review: shown as not reported. */
  pending: BarFactField[];
  /** Why a field has no value, from the seed's gap list. */
  gaps: Partial<Record<BarFactField, string>>;
};

const seedGaps = new Map(
  (requirementsSeed as unknown as BarRequirementsSeed).gaps.map((g) => [
    `${g.code}:${g.field}`,
    g.reason,
  ]),
);

/** Published bar admission facts for these jurisdictions (public table), keyed by code. */
async function getJurisdictionFactsUncached(
  codes: string[],
): Promise<Map<string, JurisdictionFacts>> {
  const out = new Map<string, JurisdictionFacts>();
  const wanted = codes.map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c));
  for (const code of wanted) {
    const gaps: JurisdictionFacts["gaps"] = {};
    for (const f of BAR_FACT_FIELDS) {
      const reason = seedGaps.get(`${code}:${f}`);
      if (reason) gaps[f] = reason;
    }
    out.set(code, { facts: {}, pending: [], gaps });
  }
  if (!wanted.length) return out;
  const rows = await getDb()
    .select()
    .from(barJurisdictionFacts)
    .where(
      and(
        inArray(barJurisdictionFacts.jurisdictionCode, wanted),
        isNull(barJurisdictionFacts.supersededAt),
      ),
    );
  for (const r of rows) {
    const entry = out.get(r.jurisdictionCode);
    const field = r.field as BarFactField;
    if (!entry || !BAR_FACT_FIELDS.includes(field)) continue;
    if (r.verificationStatus !== "verified") {
      entry.pending.push(field);
      continue;
    }
    entry.facts[field] = {
      field,
      value: r.value,
      detail: r.detail,
      effectiveMonth: r.effectiveMonth,
      sourceUrl: r.sourceUrl,
      sourceTitle: r.sourceTitle,
      sourceModifiedOn: r.sourceModifiedOn,
      extraSources: r.extraSources,
      retrievedOn: r.retrievedOn,
    };
  }
  return out;
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const listJurisdictions = publicCached("bar.listJurisdictions", listJurisdictionsUncached);
export const getJurisdiction = publicCached("bar.getJurisdiction", getJurisdictionUncached);
export const getJurisdictionFacts = publicCached(
  "bar.getJurisdictionFacts",
  getJurisdictionFactsUncached,
);
