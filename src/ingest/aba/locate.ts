/**
 * Find a law school's city and state on its own website when its ABA report prints none.
 *
 * Some 509 reports give a street address and nothing else, and a school that was approved
 * recently has no report at all. The school's official site is then the authoritative source
 * for where it is. Two readings are accepted, both deterministic:
 *
 *  1. ANCHORED: the street address printed on the ABA report appears on the page, followed by
 *     "City, ST 12345". The ABA street ties the address to this school.
 *  2. STRUCTURED: the page publishes a schema.org PostalAddress.
 *
 *  3. PAGE ADDRESS: the page prints exactly one "City, ST 12345". Nothing independent ties
 *     it to the school, so callers send this reading to review instead of applying it.
 *
 * Several different cities on one page are reported as ambiguous rather than guessed at.
 */
import { replaceSpaced } from "@/lib/linear-text";
import { htmlToText } from "../admissions/extract";
import { parseCityLine } from "./parseIdentity";

export const PARSER_VERSION_LOCATE = "school-site-location-v1";

export type SiteLocation = {
  city: string;
  state: string;
  postalCode: string | null;
  streetAddress: string | null;
  method: "anchored_street" | "postal_address_markup" | "page_address";
  evidence: string;
};

function streetKey(street: string): { number: string; word: string } | null {
  const m = /^\s*(\d{1,6})\s+(?:[NSEW]\.?\s+)?([A-Za-z][A-Za-z'.-]{2,})/.exec(street);
  return m ? { number: m[1]!, word: m[2]!.replace(/\.$/, "").toLowerCase() } : null;
}

const CITY_STATE_ZIP = new RegExp(
  String.raw`([A-Z][A-Za-z.'’ -]{1,40}?),?\s+(?:` +
    ["([A-Z]{2})", String.raw`([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)`].join("|") +
    String.raw`)\.?,?\s+(\d{5})(?:-\d{4})?\b`,
);

/** `s.replace(/\s*[|•·]\s*\/g, ", ")`: separators between address parts become commas. */
export function replaceSeparators(s: string): string {
  return replaceSpaced(s, "|•·", (_s, p) => p + 1, ", ");
}

/**
 * One to four capitalized words, a comma, a state code and a ZIP code, read where it starts:
 * `((?:[A-Z][A-Za-z.'’-]+\s){0,3}[A-Z][A-Za-z.'’-]+)\s?,\s?([A-Z]{2})\s+(\d{5})(?:-\d{4})?\b`.
 */
const PAGE_ADDRESS_AT =
  /((?:[A-Z][A-Za-z.'’-]+\s){0,3}[A-Z][A-Za-z.'’-]+)\s?,\s?([A-Z]{2})\s+(\d{5})(?:-\d{4})?\b/y;
const WORD_CHAR = /[A-Za-z.'’-]/;

/**
 * Every match of `PAGE_ADDRESS_AT` as a global search would find it, in linear time. A global
 * search restarts at each capital letter inside a word; every capital in one run of word
 * characters reads the same words after it, so only the first capital of each run is tried.
 */
export function pageAddresses(flat: string): RegExpExecArray[] {
  const out: RegExpExecArray[] = [];
  let i = 0;
  while (i < flat.length) {
    if (!WORD_CHAR.test(flat[i]!)) {
      i++;
      continue;
    }
    let end = i;
    let capital = -1;
    while (end < flat.length && WORD_CHAR.test(flat[end]!)) {
      if (capital < 0 && flat[end]! >= "A" && flat[end]! <= "Z") capital = end;
      end++;
    }
    if (capital >= 0) {
      PAGE_ADDRESS_AT.lastIndex = capital;
      const m = PAGE_ADDRESS_AT.exec(flat);
      if (m) {
        out.push(m);
        i = PAGE_ADDRESS_AT.lastIndex;
        continue;
      }
    }
    i = end;
  }
  return out;
}

/** Read "City, ST 12345" from the text that follows the ABA-reported street address. */
export function locateByStreet(text: string, abaStreet: string): SiteLocation | null {
  const key = streetKey(abaStreet);
  if (!key) return null;
  const flat = text.replace(/\s+/g, " ");
  const re = new RegExp(String.raw`\b${key.number}\s+(?:[NSEW]\.?\s+)?${key.word}\b`, "gi");
  const found = new Map<string, SiteLocation>();
  for (const m of flat.matchAll(re)) {
    const tail = flat.slice(m.index ?? 0, (m.index ?? 0) + 220);
    const csz = CITY_STATE_ZIP.exec(tail);
    if (!csz) continue;
    // The city is the last comma- or street-separated part before the state.
    const before = tail.slice(0, (csz.index ?? 0) + csz[0].length);
    const line = replaceSeparators(before);
    const parsed = parseCityLine(line) ?? parseCityLine(csz[0]);
    if (!parsed) continue;
    const city = parsed.city.replace(/^.*,\s*/, "").trim();
    if (!/^[A-Z][A-Za-z.'’ -]{1,40}$/.test(city)) continue;
    found.set(`${city}|${parsed.state}`, {
      city,
      state: parsed.state,
      postalCode: parsed.postalCode,
      streetAddress: null,
      method: "anchored_street",
      evidence: before.slice(0, 200),
    });
  }
  return found.size === 1 ? [...found.values()][0]! : null;
}

const STATE_CODES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split(
    " ",
  ),
);

type JsonLd = Record<string, unknown>;

function collectAddresses(node: unknown, out: JsonLd[], depth = 0) {
  if (!node || typeof node !== "object" || depth > 6) return;
  if (Array.isArray(node)) {
    for (const n of node) collectAddresses(n, out, depth + 1);
    return;
  }
  const o = node as JsonLd;
  const type = o["@type"];
  if (type === "PostalAddress" || (Array.isArray(type) && type.includes("PostalAddress")))
    out.push(o);
  for (const v of Object.values(o)) collectAddresses(v, out, depth + 1);
}

function stringField(a: JsonLd, key: string): string | null {
  const v = a[key];
  return typeof v === "string" ? v.trim() : null;
}

/** One PostalAddress node as a location, or null when it lacks a city or a state. */
function markupAddressLocation(a: JsonLd): SiteLocation | null {
  const city = stringField(a, "addressLocality") ?? "";
  const region = stringField(a, "addressRegion") ?? "";
  const parsed = parseCityLine(`${city}, ${region}`);
  const state = STATE_CODES.has(region.toUpperCase()) ? region.toUpperCase() : parsed?.state;
  if (!city || !state) return null;
  const zip = stringField(a, "postalCode");
  const street = stringField(a, "streetAddress");
  return {
    city,
    state,
    postalCode: zip && /^\d{5}(-\d{4})?$/.test(zip) ? zip : null,
    streetAddress: street || null,
    method: "postal_address_markup",
    evidence: [street, `${city}, ${state}`, zip].filter(Boolean).join(", "),
  };
}

/** Every PostalAddress node in the page's parseable JSON-LD blocks, in page order. */
function jsonLdAddresses(html: string): JsonLd[] {
  const addrs: JsonLd[] = [];
  for (const m of html.matchAll(
    /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    let data: unknown;
    try {
      data = JSON.parse(m[1]!.trim());
    } catch {
      continue;
    }
    collectAddresses(data, addrs);
  }
  return addrs;
}

/** Read a schema.org PostalAddress published in the page's JSON-LD. */
export function locateByMarkup(html: string): SiteLocation | null {
  const found = new Map<string, SiteLocation>();
  for (const a of jsonLdAddresses(html)) {
    const loc = markupAddressLocation(a);
    if (loc) found.set(`${loc.city}|${loc.state}`, loc);
  }
  return found.size === 1 ? [...found.values()][0]! : null;
}

/** The single "City, ST 12345" printed on a page, or null when there are none or several. */
export function locateByPageAddress(text: string): SiteLocation | null {
  const flat = text.replace(/\s+/g, " ");
  const found = new Map<string, SiteLocation>();
  for (const m of pageAddresses(flat)) {
    const state = m[2]!;
    if (!STATE_CODES.has(state)) continue;
    // Accreditation notices print the accreditor's address, not the school's.
    const lead = flat.slice(Math.max(0, (m.index ?? 0) - 160), m.index ?? 0);
    if (
      /american bar association|accredit|commission on colleges|council of the section/i.test(lead)
    )
      continue;
    const words = m[1]!.trim().split(/\s+/);
    // Keep the trailing words that are not part of a street ("Parkway High Point" → "High Point").
    const streetWord = new RegExp(
      "^(" +
        [
          "St",
          "Street",
          "Ave",
          "Avenue",
          "Blvd",
          "Boulevard",
          "Rd",
          "Road",
          "Dr",
          "Drive",
          "Way",
          "Pkwy",
          "Parkway",
          "Ln",
          "Lane",
          "Pl",
          "Place",
          "Ct",
          "Court",
          "Sq",
          "Square",
          "Hwy",
          "Highway",
          "Suite",
          "Ste",
          "Floor",
          "Hall",
          "Building",
        ].join("|") +
        String.raw`)\.?$`,
      "i",
    );
    let start = 0;
    words.forEach((w, i) => {
      if (streetWord.test(w)) start = i + 1;
    });
    const city = words.slice(start).join(" ");
    if (city.length < 3) continue;
    found.set(`${city}|${state}`, {
      city,
      state,
      postalCode: m[3]!,
      streetAddress: null,
      method: "page_address",
      evidence: flat.slice(Math.max(0, (m.index ?? 0) - 60), (m.index ?? 0) + m[0].length),
    });
  }
  return found.size === 1 ? [...found.values()][0]! : null;
}

export function locateFromHtml(html: string, abaStreet: string | null): SiteLocation | null {
  // Footers are where addresses live, so read the whole page rather than only the body text.
  const text = htmlToText(html.replace(/<\/?(nav|header|footer)\b[^>]*>/gi, " "));
  if (abaStreet) {
    const anchored = locateByStreet(text, abaStreet);
    if (anchored) return anchored;
  }
  return locateByMarkup(html) ?? locateByPageAddress(text);
}
