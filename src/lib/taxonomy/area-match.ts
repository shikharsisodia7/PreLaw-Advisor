import { PRACTICE_AREAS, type AreaSeed } from "./practice-areas";

/**
 * Program types that can be evidence of an area of law. A degree for lawyers or non-lawyers,
 * a journal or a competition team says less about what a J.D. student can study, so those
 * types never link a school to an area.
 */
export const EVIDENCE_KINDS: ReadonlySet<string> = new Set([
  "clinic",
  "certificate",
  "concentration",
  "center_institute",
  "externship",
]);

export type AreaMatch = {
  slug: string;
  term: string;
  /** How much the wording alone supports the link. Review decides; this only orders the queue. */
  confidence: number;
};

type Matcher = { slug: string; parent?: string; term: string; re: RegExp; strong: boolean };

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

function phrase(term: string): RegExp {
  // Whole words only, so "tax" never matches "taxonomy" and "art law" never matches "smart law".
  const body = escape(term).replace(/\s+/g, String.raw`[\s-]+`);
  return new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9])`, "i");
}

/**
 * Wording that is fine for search but too general to propose a link from. Review of the first
 * full crawl rejected nearly every proposal that rested on one of these: an "Advocacy Clinic"
 * is rarely about trial advocacy, and a "Community Development Clinic" is rarely housing law.
 */
const TOO_GENERAL: ReadonlySet<string> = new Set([
  "advocacy",
  "innovation",
  "social justice",
  "public policy",
  "democracy",
  "defense clinic",
  "legal services",
  "community development",
  "community development law",
  "citizenship",
  "reentry",
  "re-entry",
  "capital punishment",
  "death penalty",
  "restorative justice",
]);

/** A term that means something else when it follows certain words. */
const NOT_AFTER: Record<string, RegExp> = {
  "property law": /intellectual[\s-]+property[\s-]+law/i,
  prosecution: /(trademark|patent)[\s-]+prosecution/i,
};

function buildMatchers(areas: AreaSeed[]): Matcher[] {
  const out: Matcher[] = [];
  for (const a of areas) {
    const terms = new Set<string>();
    for (const t of a.terms ?? []) terms.add(t.toLowerCase());
    for (const label of [a.name, ...(a.aliases ?? [])]) {
      const t = label.toLowerCase().replaceAll("&", "and").replace(/\s+/g, " ").trim();
      // Bare abbreviations ("ip", "adr", "ir") are too ambiguous to propose a link.
      if (t.length >= 6) terms.add(t);
    }
    for (const term of terms) {
      if (TOO_GENERAL.has(term)) continue;
      const words = term.split(/\s+/).length;
      out.push({
        slug: a.slug,
        parent: a.parent,
        term,
        re: phrase(term),
        strong: words >= 2 || /law|rights|justice/.test(term),
      });
    }
  }
  // Longest term first, so the most specific wording is the one recorded.
  return out.sort((x, y) => y.term.length - x.term.length);
}

const MATCHERS = buildMatchers(PRACTICE_AREAS);
const PARENT_OF = new Map(PRACTICE_AREAS.map((a) => [a.slug, a.parent]));

/**
 * Areas of law that a program's NAME may be evidence of. The result is a list of candidates
 * for review, never a classification: an "Asylum Clinic" is probably immigration law, but
 * only a person reading the school's page can say.
 */
export function matchAreas(programName: string, kind: string): AreaMatch[] {
  if (!EVIDENCE_KINDS.has(kind)) return [];
  const name = programName.toLowerCase().replaceAll("&", " and ").replace(/[’']/g, "'");
  const found = new Map<string, AreaMatch>();
  for (const m of MATCHERS) {
    if (found.has(m.slug)) continue;
    if (!m.re.test(name)) continue;
    if (NOT_AFTER[m.term]?.test(name)) continue;
    found.set(m.slug, { slug: m.slug, term: m.term, confidence: m.strong ? 0.8 : 0.55 });
  }
  // A subarea's evidence also appears under its parent in the catalog, so when both a parent
  // and its child match, only the more specific child is proposed.
  for (const slug of [...found.keys()]) {
    const parent = PARENT_OF.get(slug);
    if (parent && found.has(parent)) found.delete(parent);
  }
  return [...found.values()].sort((a, b) => b.confidence - a.confidence).slice(0, 4);
}
