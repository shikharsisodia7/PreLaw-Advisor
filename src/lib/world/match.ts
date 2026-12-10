/**
 * Matching a Wikidata law school to the ABA directory by name, for schools whose recorded website
 * is missing or old. A match is made only when it is unambiguous, so a school is never linked to
 * the wrong record: a wrong link would put another school's figures on its page.
 */
const FILLER = new Set([
  "the",
  "of",
  "at",
  "and",
  "in",
  "for",
  "law",
  "school",
  "college",
  "university",
  "univ",
  "faculty",
  "department",
]);

/** Distinguishing words of a school name: lowercase, unaccented, without filler words. */
export function nameCore(name: string): string[] {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replaceAll("&", " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .map((t) => SPELLING[t] ?? t)
    .filter((t) => t && !FILLER.has(t));
}

/** Spellings of the same word that differ between Wikidata and the ABA list. */
const SPELLING: Record<string, string> = { saint: "st", technical: "tech" };

/**
 * Wikidata names that describe one ABA school under a name that has an extra place or campus
 * word. Each pair was checked by hand against both records; the ABA name must still be present
 * in the directory for the link to be made.
 */
const CHECKED_ALIASES: Record<string, string> = {
  "university of nebraska lincoln college of law": "University of Nebraska College of Law",
  "university of north carolina at chapel hill school of law":
    "University of North Carolina School of Law",
  "widener university school of law delaware campus": "Widener University Delaware Law School",
  "mississippi college school of law": "Mississippi College School of Law",
  "saint louis university school of law": "Saint Louis University School of Law",
  "university of illinois chicago school of law": "University of Illinois Chicago School of Law",
  "university of missouri school of law": "University of Missouri School of Law",
  "st thomas university school of law": "St. Thomas University College of Law",
  "university of st thomas school of law": "St Thomas School of Law, University of (Minneapolis)",
  "university of saint thomas school of law":
    "St Thomas School of Law, University of (Minneapolis)",
  "nova southeastern university shepard broad law center":
    "Nova Southeastern University Shepard Broad College of Law",
};

const plain = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export type AbaName = { id: string; names: string[] };

/**
 * Finds the one ABA school whose name contains every distinguishing word of \`name\`. Returns null
 * when nothing matches or when more than one school could be meant.
 */
export function matchAbaByName(name: string, aba: AbaName[]): string | null {
  const alias = CHECKED_ALIASES[plain(name)];
  if (alias) {
    const target = plain(alias);
    return aba.find((s) => s.names.some((n) => plain(n) === target))?.id ?? null;
  }
  const core = nameCore(name);
  if (core.length === 0) return null;
  const hits = new Set<string>();
  for (const s of aba) {
    for (const n of s.names) {
      const have = new Set(nameCore(n));
      if (core.every((t) => have.has(t))) {
        hits.add(s.id);
        break;
      }
    }
  }
  return hits.size === 1 ? [...hits][0]! : null;
}
