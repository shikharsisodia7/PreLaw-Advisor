import {
  AUDIENCES,
  CATEGORY_LABELS,
  ORGANIZATION_TYPES,
  RESOURCE_CATEGORIES,
  RESOURCE_TYPES,
  type OrganizationType,
  type ResourceAudience,
  type ResourceCategory,
  type ResourceType,
} from "./labels";

/*
 * Resource Library filters from GET params. Every value is checked against a whitelist; anything
 * unknown is dropped rather than echoed into a query. The parsed filters round-trip through
 * `filtersToQuery`, so every result list has a shareable address.
 */

export type ResourceFilters = {
  q: string | null;
  category: ResourceCategory | null;
  /** "students" also matches resources for both audiences; likewise "advisors". */
  audience: Exclude<ResourceAudience, "both"> | null;
  org: OrganizationType | null;
  type: ResourceType | null;
};

type SP = Record<string, string | string[] | undefined>;

const one = (sp: SP, k: string): string | undefined => {
  const v = sp[k];
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" ? s.trim() : undefined;
};

/** Keys are accepted with hyphens or underscores ("fee-waivers" or "fee_waivers"). */
function pick<T extends string>(v: string | undefined, allowed: readonly T[]): T | null {
  const key = v?.toLowerCase().replaceAll("-", "_");
  return key && (allowed as readonly string[]).includes(key) ? (key as T) : null;
}

/** URL form of a key: hyphens, as the site's navigation links use ("fee-waivers"). */
export const urlKey = (k: string) => k.replaceAll("_", "-");

/** Address of one topic's page in the library. */
export const categoryHref = (c: ResourceCategory) => `/resources?category=${urlKey(c)}`;

export const MAX_QUERY_LENGTH = 100;
const MAX_TERMS = 8;

export function parseResourceFilters(sp: SP): ResourceFilters {
  const q = one(sp, "q")?.replaceAll(/\s+/g, " ").slice(0, MAX_QUERY_LENGTH).trim() || null;
  return {
    q,
    category: pick(one(sp, "category"), RESOURCE_CATEGORIES),
    audience: pick(
      one(sp, "audience"),
      AUDIENCES.filter((a) => a !== "both"),
    ),
    org: pick(one(sp, "org"), ORGANIZATION_TYPES),
    type: pick(one(sp, "type"), RESOURCE_TYPES),
  };
}

export function activeFilterCount(f: ResourceFilters): number {
  return [f.q, f.category, f.audience, f.org, f.type].filter(Boolean).length;
}

export function filtersToQuery(f: ResourceFilters, overrides: Partial<ResourceFilters> = {}) {
  const merged = { ...f, ...overrides };
  const p = new URLSearchParams();
  if (merged.q) p.set("q", merged.q);
  if (merged.category) p.set("category", urlKey(merged.category));
  if (merged.audience) p.set("audience", merged.audience);
  if (merged.org) p.set("org", urlKey(merged.org));
  if (merged.type) p.set("type", urlKey(merged.type));
  return p.toString();
}

export function resourcesHref(f: ResourceFilters, overrides: Partial<ResourceFilters> = {}) {
  const q = filtersToQuery(f, overrides);
  return q ? `/resources?${q}` : "/resources";
}

/**
 * Split a query into search terms: lower-cased words of two or more characters (quoted phrases
 * stay together), duplicates removed, at most eight. Every term must match for a result.
 */
export function searchTerms(q: string | null): string[] {
  if (!q) return [];
  const out: string[] = [];
  for (const m of fold(q).matchAll(/"([^"]+)"|(\S+)/g)) {
    const raw = (m[1] ?? m[2] ?? "").replaceAll(/[^\p{L}\p{N}\s'.&-]/gu, "").trim();
    if (raw.length < 2 || out.includes(raw)) continue;
    out.push(raw);
    if (out.length >= MAX_TERMS) break;
  }
  return out;
}

/** Lower case without accents, so "resume" finds "Résumé". Mirrors FOLD_FROM/FOLD_TO in SQL. */
export function fold(s: string): string {
  return s.toLowerCase().normalize("NFD").replaceAll(/\p{M}/gu, "");
}
/** The accented letters the SQL search folds with translate(); keep in step with `fold`. */
export const FOLD_FROM = "áàâäãéèêëíìîïóòôöõúùûüñç";
export const FOLD_TO = "aaaaaeeeeiiiiooooouuuunc";

/** Categories whose label contains the term ("fee" finds Application fee waivers). */
export function categoriesMatching(term: string): ResourceCategory[] {
  const t = fold(term);
  return RESOURCE_CATEGORIES.filter((c) => fold(CATEGORY_LABELS[c]).includes(t));
}

/** Escape LIKE wildcards so a search for "100%" matches the literal text. */
export function escapeLike(s: string): string {
  return s.replaceAll(/[\\%_]/g, (c) => `\\${c}`);
}

/** Pure in-memory matcher with the same semantics as the SQL search (used by tests). */
export function matchesResource(
  r: {
    title: string;
    organization: string;
    description: string;
    categories: readonly string[];
    audience: string;
    organizationType: string;
    resourceType: string;
  },
  f: ResourceFilters,
): boolean {
  if (f.category && !r.categories.includes(f.category)) return false;
  if (f.audience && r.audience !== f.audience && r.audience !== "both") return false;
  if (f.org && r.organizationType !== f.org) return false;
  if (f.type && r.resourceType !== f.type) return false;
  const hay = fold(`${r.title} ${r.organization} ${r.description}`);
  return searchTerms(f.q).every(
    (t) => hay.includes(t) || categoriesMatching(t).some((c) => r.categories.includes(c)),
  );
}

/** One resource per category in turn (primary category first, then any match), up to `limit`. */
export function pickRoundRobin<T extends { id: string; categories: string[] }>(
  rows: T[],
  cats: readonly string[],
  limit: number,
): T[] {
  const queues = cats.map((c) => [
    ...rows.filter((r) => r.categories[0] === c),
    ...rows.filter((r) => r.categories[0] !== c && r.categories.includes(c)),
  ]);
  const out: T[] = [];
  const seen = new Set<string>();
  while (out.length < limit && queues.some((q) => q.length)) {
    for (const q of queues) {
      while (q.length && seen.has(q[0]!.id)) q.shift();
      const next = q.shift();
      if (!next) continue;
      seen.add(next.id);
      out.push(next);
      if (out.length >= limit) break;
    }
  }
  return out;
}
