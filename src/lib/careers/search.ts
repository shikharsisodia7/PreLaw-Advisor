import { CAREER_SETTING_KEYS } from "@/lib/taxonomy/career-settings";
import {
  CAREER_FAMILIES,
  educationRank,
  EDUCATION_LEVELS,
  FAMILY_LABELS,
  PATHWAYS,
  REQUIRES_JD_VALUES,
  REQUIRES_LICENSE_VALUES,
} from "./labels";
import type {
  CareerFamily,
  CareerPathway,
  EducationMinimum,
  RequiresJd,
  RequiresLicense,
} from "./types";

/*
 * Deterministic search, filtering and comparison for the career explorer. Pure functions: the
 * same input always gives the same order, and nothing is ranked by desirability. A score only
 * orders search matches by how closely the wording matches.
 */

export type CareerListItem = {
  slug: string;
  title: string;
  family: CareerFamily;
  pathway: CareerPathway;
  shortDescription: string;
  educationMinimum: EducationMinimum;
  requiresJd: RequiresJd;
  requiresLicense: RequiresLicense;
  careerSettings: string[];
  areaSlugs: string[];
  aliases: string[];
  sortOrder: number;
};

export type CareerFilters = {
  q: string;
  family?: CareerFamily;
  pathway?: CareerPathway;
  jd?: RequiresJd;
  license?: RequiresLicense;
  /** Careers whose typical minimum education is at most this level. */
  education?: EducationMinimum;
  setting?: string;
  area?: string;
};

export const MAX_QUERY = 80;
export const MAX_COMPARE = 4;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

type SP = Record<string, string | string[] | undefined>;

function first(sp: SP, key: string): string {
  const v = sp[key];
  return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
}

function oneOf<T extends string>(value: string, allowed: readonly T[]): T | undefined {
  return (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

/** Read filters from GET params. Unknown values are dropped rather than trusted. */
export function parseCareerFilters(sp: SP): CareerFilters {
  const area = first(sp, "area").toLowerCase();
  const setting = first(sp, "setting");
  return {
    q: first(sp, "q").slice(0, MAX_QUERY),
    family: oneOf(first(sp, "family"), CAREER_FAMILIES),
    pathway: oneOf(first(sp, "pathway"), PATHWAYS),
    jd: oneOf(first(sp, "jd"), REQUIRES_JD_VALUES),
    license: oneOf(first(sp, "license"), REQUIRES_LICENSE_VALUES),
    education: oneOf(first(sp, "education"), EDUCATION_LEVELS),
    setting: CAREER_SETTING_KEYS.has(setting) ? setting : undefined,
    area: area && area.length <= 80 && SLUG.test(area) ? area : undefined,
  };
}

/** True when any filter other than the text query is set. */
export function hasActiveFilters(f: CareerFilters): boolean {
  return !!(f.family || f.pathway || f.jd || f.license || f.education || f.setting || f.area);
}

/** Lower case, accents and punctuation removed, "&" read as "and". */
export function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replaceAll("&", " and ")
    .replace(/\bj\.?\s?d\.?\b/g, "jd")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const STOP = new Set(["a", "an", "and", "the", "of", "or", "in", "for", "to"]);

function tokens(s: string): string[] {
  return normalizeSearch(s)
    .split(" ")
    .filter((t) => t && !STOP.has(t));
}

/**
 * How closely a career's wording matches the query: 0 means no match. Every query word must
 * appear in the title, an alias or the description (as a word prefix).
 */
export function scoreCareer(item: CareerListItem, query: string): number {
  const q = normalizeSearch(query);
  if (!q) return 1;
  const words = tokens(query);
  if (!words.length) return 1;
  const title = normalizeSearch(item.title);
  const aliases = item.aliases.map(normalizeSearch);
  const desc = normalizeSearch(item.shortDescription);
  const fields = [title, ...aliases, desc].map((f) => f.split(" "));
  const hasWord = (field: string[], w: string) => field.some((x) => x.startsWith(w));
  if (!words.every((w) => fields.some((f) => hasWord(f, w)))) return 0;

  let score = 0;
  if (title === q) score += 1000;
  else if (aliases.includes(q)) score += 900;
  else if (title.startsWith(q)) score += 700;
  else if (aliases.some((a) => a.startsWith(q))) score += 600;
  else if (title.includes(q)) score += 500;
  else if (aliases.some((a) => a.includes(q))) score += 400;
  const titleWords = title.split(" ");
  const aliasWords = aliases.flatMap((a) => a.split(" "));
  for (const w of words) {
    if (hasWord(titleWords, w)) score += 50;
    else if (hasWord(aliasWords, w)) score += 30;
    else score += 10;
  }
  return score;
}

export function matchesFilters(item: CareerListItem, f: CareerFilters): boolean {
  if (f.family && item.family !== f.family) return false;
  if (f.pathway && item.pathway !== f.pathway) return false;
  if (f.jd && item.requiresJd !== f.jd) return false;
  if (f.license && item.requiresLicense !== f.license) return false;
  if (f.education && educationRank(item.educationMinimum) > educationRank(f.education))
    return false;
  if (f.setting && !item.careerSettings.includes(f.setting)) return false;
  if (f.area && !item.areaSlugs.includes(f.area)) return false;
  return true;
}

const byCatalogOrder = (a: CareerListItem, b: CareerListItem) =>
  CAREER_FAMILIES.indexOf(a.family) - CAREER_FAMILIES.indexOf(b.family) ||
  a.sortOrder - b.sortOrder ||
  a.title.localeCompare(b.title);

/**
 * Filter and order careers. With a query, closer wording comes first (ties by title);
 * without one, the catalog order is kept.
 */
export function searchCareers(items: CareerListItem[], f: CareerFilters): CareerListItem[] {
  const filtered = items.filter((i) => matchesFilters(i, f));
  if (!normalizeSearch(f.q)) return [...filtered].sort(byCatalogOrder);
  return filtered
    .map((item) => ({ item, score: scoreCareer(item, f.q) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
    .map((x) => x.item);
}

export type CareerGroup = {
  family: CareerFamily;
  label: string;
  description: string;
  items: CareerListItem[];
};

/** Group results by family in the fixed family order, keeping each group's order. */
export function groupByFamily(items: CareerListItem[]): CareerGroup[] {
  return CAREER_FAMILIES.map((family) => ({
    family,
    ...FAMILY_LABELS[family],
    items: items.filter((i) => i.family === family),
  })).filter((g) => g.items.length > 0);
}

/** Build a /careers query string from filters, dropping empty values. */
export function filtersToQuery(f: Partial<CareerFilters>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/**
 * Parse `?c=slug1,slug2` for the compare page: valid slugs only, no duplicates, at most
 * MAX_COMPARE. `dropped` counts slugs left out because of the limit.
 */
export function parseCompareSlugs(raw: string | string[] | undefined): {
  slugs: string[];
  dropped: number;
} {
  const joined = (Array.isArray(raw) ? raw.join(",") : (raw ?? "")).slice(0, 600);
  const seen = new Set<string>();
  for (const part of joined.split(",")) {
    const s = part.trim().toLowerCase();
    if (s && s.length <= 80 && SLUG.test(s)) seen.add(s);
  }
  const all = [...seen];
  return { slugs: all.slice(0, MAX_COMPARE), dropped: Math.max(0, all.length - MAX_COMPARE) };
}

/** Compare link with one career added (or removed), within the limit. */
export function compareHref(current: string[], toggle: string): string {
  const next = current.includes(toggle)
    ? current.filter((s) => s !== toggle)
    : [...current, toggle].slice(0, MAX_COMPARE);
  return next.length ? `/careers/compare?c=${next.join(",")}` : "/careers/compare";
}
