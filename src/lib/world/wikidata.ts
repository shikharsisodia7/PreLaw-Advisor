/**
 * Wikidata law-school listing: the query, and a parser that turns its JSON into clean rows.
 * Kept free of I/O so it can be tested with recorded responses.
 */

export const WIKIDATA_SPARQL_URL = "https://query.wikidata.org/sparql";

/**
 * Items whose own type is law school (Q1321960), faculty of law (Q3488547) or faculty of canon
 * law (Q118455793). Wider subclass matching pulls in clinics, publishers and departments of
 * other subjects, which are not law schools.
 */
export const WORLD_SCHOOLS_QUERY = `
SELECT ?s ?sLabel ?cc ?countryLabel ?cityLabel ?web ?inc ?dis ?parentLabel ?lat ?lon WHERE {
  VALUES ?cls { wd:Q1321960 wd:Q3488547 wd:Q118455793 }
  ?s wdt:P31 ?cls .
  OPTIONAL { ?s (wdt:P17|(wdt:P131/wdt:P17)) ?country . OPTIONAL { ?country wdt:P297 ?cc } }
  OPTIONAL { ?s wdt:P131 ?city }
  OPTIONAL { ?s wdt:P856 ?web }
  OPTIONAL { ?s wdt:P571 ?inc }
  OPTIONAL { ?s wdt:P576 ?dis }
  OPTIONAL { ?s wdt:P361 ?parent }
  OPTIONAL { ?s p:P625/psv:P625 [ wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ] }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,fr,es,pt,de,it" . }
}`;

export type WorldSchoolRow = {
  wikidataId: string;
  name: string;
  countryCode: string | null;
  countryName: string;
  city: string | null;
  websiteUrl: string | null;
  inceptionYear: number | null;
  dissolvedYear: number | null;
  parentName: string | null;
  latitude: number | null;
  longitude: number | null;
};

type Binding = Record<string, { value: string } | undefined>;

const QID = /^Q\d+$/;

/** Items typed as law schools that are plainly another subject; skipped and counted. */
const NOT_A_LAW_SCHOOL =
  /criminolog|criminal justice|policing|forensic|\bdepartment of (?!law\b)|^(?:center|centre|institute|academy) (?:for|on)\b|\bhall \(/i;

/** The label service falls back to the bare identifier when no label exists; that is not a name. */
const realLabel = (v: string | undefined) => (v && !QID.test(v) ? v.trim() : null);

/** Only http(s) links are kept, so a stored website can never be a script or a file path. */
export function cleanWebsite(v: string | undefined): string | null {
  if (!v) return null;
  try {
    const u = new URL(v.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/** "1848-01-01T00:00:00Z" → 1848. Dates before the year 1000 or in the future are dropped. */
export function inceptionYear(v: string | undefined, now = new Date()): number | null {
  const m = /^(-?\d{1,4})-/.exec(v ?? "");
  if (!m) return null;
  const y = Number(m[1]);
  return y >= 1000 && y <= now.getUTCFullYear() ? y : null;
}

export function qidFromUri(uri: string): string | null {
  const m = /\/entity\/(Q\d+)$/.exec(uri);
  return m ? m[1]! : null;
}

/** A coordinate within ±`limit` degrees, or null. */
function coordinate(v: Binding[string], limit: number): number | null {
  const n = v ? Number(v.value) : null;
  return n !== null && Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}

function rowFromBinding(b: Binding, id: string, name: string): WorldSchoolRow {
  const country = realLabel(b.countryLabel?.value);
  return {
    wikidataId: id,
    name,
    countryCode: b.cc?.value && /^[A-Z]{2}$/.test(b.cc.value) ? b.cc.value : null,
    countryName: country ?? "Country not stated",
    city: realLabel(b.cityLabel?.value),
    websiteUrl: cleanWebsite(b.web?.value),
    inceptionYear: inceptionYear(b.inc?.value),
    dissolvedYear: inceptionYear(b.dis?.value),
    parentName: realLabel(b.parentLabel?.value),
    latitude: coordinate(b.lat, 90),
    longitude: coordinate(b.lon, 180),
  };
}

/** Fill only what is still missing; never overwrite a value already taken. */
function fillMissing(prev: WorldSchoolRow, row: WorldSchoolRow): void {
  for (const k of Object.keys(row) as (keyof WorldSchoolRow)[]) {
    if (prev[k] === null || (k === "countryName" && prev.countryName === "Country not stated"))
      (prev as Record<string, unknown>)[k] = row[k];
  }
}

/**
 * One row per school. Wikidata returns a row per combination of optional values, so the fields
 * of the same school are merged, keeping the first value seen. Items with no usable name are
 * skipped and counted, never invented.
 */
export function parseWorldSchools(json: unknown): { rows: WorldSchoolRow[]; skipped: number } {
  const bindings = ((json as { results?: { bindings?: Binding[] } })?.results?.bindings ??
    []) as Binding[];
  const byId = new Map<string, WorldSchoolRow>();
  let skipped = 0;
  for (const b of bindings) {
    const id = b.s ? qidFromUri(b.s.value) : null;
    const name = realLabel(b.sLabel?.value);
    if (!id || !name || NOT_A_LAW_SCHOOL.test(name)) {
      skipped++;
      continue;
    }
    const prev = byId.get(id);
    const row = rowFromBinding(b, id, name);
    if (!prev) {
      byId.set(id, row);
      continue;
    }
    fillMissing(prev, row);
  }
  return { rows: [...byId.values()], skipped };
}

/** Host without "www.", for matching a website to the ABA directory. */
export function siteHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}
