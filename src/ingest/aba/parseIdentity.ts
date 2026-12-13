import { asciiLower, isLineTerminator, isSpace, skipSpace, spaceRunStart } from "@/lib/linear-text";

export const PARSER_VERSION_IDENTITY = "aba509-identity-v1";

export type SchoolIdentity = {
  officialName: string;
  reportYear: number | null;
  streetAddress: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  phone: string | null;
  websiteUrl: string | null;
  approvalYear: number | null;
  provisional: boolean;
};

const US_STATES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR GU VI".split(
    " ",
  ),
);

const STATE_NAMES: Record<string, string> = {
  alabama: "AL",
  alaska: "AK",
  arizona: "AZ",
  arkansas: "AR",
  california: "CA",
  colorado: "CO",
  connecticut: "CT",
  delaware: "DE",
  "district of columbia": "DC",
  florida: "FL",
  georgia: "GA",
  hawaii: "HI",
  idaho: "ID",
  illinois: "IL",
  indiana: "IN",
  iowa: "IA",
  kansas: "KS",
  kentucky: "KY",
  louisiana: "LA",
  maine: "ME",
  maryland: "MD",
  massachusetts: "MA",
  michigan: "MI",
  minnesota: "MN",
  mississippi: "MS",
  missouri: "MO",
  montana: "MT",
  nebraska: "NE",
  nevada: "NV",
  "new hampshire": "NH",
  "new jersey": "NJ",
  "new mexico": "NM",
  "new york": "NY",
  "north carolina": "NC",
  "north dakota": "ND",
  ohio: "OH",
  oklahoma: "OK",
  oregon: "OR",
  pennsylvania: "PA",
  "rhode island": "RI",
  "south carolina": "SC",
  "south dakota": "SD",
  tennessee: "TN",
  texas: "TX",
  utah: "UT",
  vermont: "VT",
  virginia: "VA",
  washington: "WA",
  "west virginia": "WV",
  wisconsin: "WI",
  wyoming: "WY",
  "puerto rico": "PR",
};
const STATE_NAME_RE = Object.keys(STATE_NAMES)
  .sort((a, b) => b.length - a.length)
  .map((n) => n.replaceAll(" ", String.raw`\s+`))
  .join("|");

/**
 * Parse a "City, ST 12345" style line. Accepts USPS codes or full state names, with or
 * without a comma; when there is no comma a ZIP code is required (so a street suffix such
 * as "NE" is never mistaken for Nebraska). A street that shares the line
 * ("2925 Campus Green Dr, Cincinnati Ohio 45221") is split off.
 */
const STREET_SUFFIX = String.raw`(?:St|Street|Ave|Avenue|Blvd|Boulevard|Rd|Road|Dr|Drive|Way|Pkwy|Parkway|Ln|Lane|Pl|Place|Ct|Court|Sq|Square|Hwy|Highway|Terrace|Circle|Mall)\.?`;
const STREET_TAIL = String.raw`(?:\s+(?:NE|NW|SE|SW|N|S|E|W)\.?)?(?:\s+(?:Ste\.?|Suite|MS|MSC|Room|Rm\.?|Box|#)\s*[\w-]+)*`;
const CITY_WORDS = String.raw`([A-Z][A-Za-z.'’-]*(?:\s+[A-Z][A-Za-z.'’-]*){0,2})`;
const STREET_CITY_RE = new RegExp(
  String.raw`^(.*\b${STREET_SUFFIX}${STREET_TAIL})\s+${CITY_WORDS}$`,
);
// Suffix-first street names ("Ave. Universidad Ste. 701 San Juan"): split after the unit number.
const UNIT_CITY_RE = new RegExp(
  String.raw`^(.*\b(?:Ste\.?|Suite|MS|MSC|Room|Rm\.?|Box|#)\s*\d[\w-]*)\s+${CITY_WORDS}$`,
);

/**
 * Street and city printed on one line without a comma between them ("10101 S Terwilliger Blvd
 * Portland", "1117 Stanford NE; MSC11 6070; Albuquerque"). Splits on semicolons, else after the
 * last street suffix (plus any suite/mail-stop). Returns null rather than guessing.
 */
function splitStreetFromCity(s: string): { street: string; city: string } | null {
  const semi = s
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean);
  if (semi.length > 1 && !/\d/.test(semi.at(-1)!))
    return { street: semi.slice(0, -1).join(", "), city: semi.at(-1)! };
  const m = STREET_CITY_RE.exec(s) ?? UNIT_CITY_RE.exec(s);
  return m ? { street: m[1]!.trim(), city: m[2]!.trim() } : null;
}

type CityLine = {
  city: string;
  state: string;
  postalCode: string | null;
  streetPrefix: string | null;
};

function postalCodeOf(m: RegExpExecArray): string | null {
  if (!m[3]) return null;
  return m[4] ? `${m[3]}-${m[4]}` : m[3];
}

/** Split a street that shares the city part ("123 Main St, Springfield") off the city. */
function splitCityPart(raw: string): { cityPart: string; streetPrefix: string | null } {
  let cityPart = raw.trim().replace(/,$/, "");
  let streetPrefix: string | null = null;
  const parts = cityPart
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 1 && /\d/.test(parts[0]!)) {
    cityPart = parts.at(-1)!;
    streetPrefix = parts.slice(0, -1).join(", ");
  }
  if (/^\d/.test(cityPart)) {
    const split = splitStreetFromCity(cityPart);
    if (split) {
      cityPart = split.city;
      streetPrefix = [streetPrefix, split.street].filter(Boolean).join(", ");
    }
  }
  return { cityPart, streetPrefix };
}

export function parseCityLine(line: string): CityLine | null {
  const zip = String.raw`(\d{5})(?:-(\d{4}))?`;
  const patterns: [RegExp, (m: RegExpExecArray) => string | undefined][] = [
    [
      new RegExp(String.raw`^(.+?),\s*([A-Z]{2})\.?(?:,?\s+${zip})?$`),
      (m) => (US_STATES.has(m[2]!) ? m[2] : undefined),
    ],
    [
      new RegExp(String.raw`^(.+?)\s+([A-Z]{2})\.?,?\s+${zip}$`),
      (m) => (US_STATES.has(m[2]!) ? m[2] : undefined),
    ],
    [
      new RegExp(String.raw`^(.+?),?\s+(${STATE_NAME_RE})\.?(?:,?\s+${zip})?$`, "i"),
      (m) => STATE_NAMES[m[2]!.toLowerCase().replace(/\s+/g, " ")],
    ],
  ];
  const normalized = line
    .trim()
    .replace(/\bD\.\s?C\.?(?=\s|,|$)/g, "DC")
    .replace(/,\s*,/g, ",");
  for (const [re, stateOf] of patterns) {
    const m = re.exec(normalized);
    if (!m) continue;
    const st = stateOf(m);
    if (!st) continue;
    const { cityPart, streetPrefix } = splitCityPart(m[1]!);
    if (/^\d/.test(cityPart) || cityPart.length < 2) continue;
    return {
      city: cityPart,
      state: st,
      postalCode: postalCodeOf(m),
      streetPrefix,
    };
  }
  return null;
}

/** Drop trailing ")", ",", "." and ";" (sentence punctuation after a printed website). */
function stripTrailingPunctuation(value: string): string {
  let end = value.length;
  while (end > 0 && "),.;".includes(value[end - 1]!)) end--;
  return value.slice(0, end);
}

/** Normalize a website as printed ("www.law.byu.edu") to an absolute https URL. */
export function normalizeWebsite(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = stripTrailingPunctuation(raw.trim());
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s.replace(/^\/+/, "")}`;
  try {
    const u = new URL(s);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function addressBlockEnd(phoneIdx: number, disclosuresIdx: number, lineCount: number): number {
  if (phoneIdx > 0) return phoneIdx;
  if (disclosuresIdx > 0) return disclosuresIdx;
  return Math.min(lineCount, 6);
}

/**
 * The city line of the address block: the last line that parses, else the whole block joined
 * (a city line can wrap: "…901 12th Avenue, Seattle," / "WA 98122"). `index` is the line's
 * position, `addressLines.length` when the whole block was consumed, or -1 when none parses.
 */
function findCityLine(addressLines: string[]): { parsed: CityLine | null; index: number } {
  for (let i = addressLines.length - 1; i >= 0; i--) {
    const parsed = parseCityLine(addressLines[i]!);
    if (parsed) return { parsed, index: i };
  }
  if (addressLines.length > 1) {
    const parsed = parseCityLine(addressLines.join(" ").replace(/,\s*$/, ""));
    if (parsed) return { parsed, index: addressLines.length };
  }
  return { parsed: null, index: -1 };
}

const PHONE = /^\(?\d{3}\)?[\s.-]*\d{3}[\s.-]\d{4}/;

/**
 * The phone number and the text after it, as `/^(PHONE)\s*(.*)$/.exec(line)` returns them in
 * groups 1 and 2: null when the text after the number holds a line break past its leading space.
 */
export function phoneLineParts(line: string): [string, string] | null {
  const m = PHONE.exec(line);
  if (!m) return null;
  const rest = skipSpace(line, m[0].length);
  for (let i = rest; i < line.length; i++) if (isLineTerminator(line[i])) return null;
  return [m[0], line.slice(rest)];
}

const ALNUM = /[a-z0-9]/i;
const DOMAIN_CHAR = /[a-z0-9.-]/i;
const LETTER = /[a-z]/i;
const test1 = (re: RegExp, ch: string | undefined) => ch !== undefined && re.test(ch);

/** End of `[a-z0-9][a-z0-9.-]*\.[a-z]{2,}` starting at `j` (the last dot that works), or -1. */
function domainEnd(s: string, j: number, runEnd: number): number {
  for (let d = runEnd - 1; d > j; d--) {
    if (s[d] !== "." || !test1(LETTER, s[d + 1]) || !test1(LETTER, s[d + 2])) continue;
    let k = d + 1;
    while (test1(LETTER, s[k])) k++;
    return k;
  }
  return -1;
}

/** End of the run of `[a-z0-9.-]` that starts at `i`. */
function domainRunEnd(s: string, i: number): number {
  while (test1(DOMAIN_CHAR, s[i])) i++;
  return i;
}

/** Length of an "http://" or "https://" that the run ending at `end` closes, or 0. */
function schemeBefore(s: string, end: number): number {
  if (s.slice(end, end + 3) !== "://") return 0;
  if (asciiLower(s.slice(Math.max(0, end - 5), end)) === "https") return 8;
  return asciiLower(s.slice(Math.max(0, end - 4), end)) === "http" ? 7 : 0;
}

/**
 * The first web address in `s`, exactly as
 * `/((?:https?:\/\/)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:\/\S*)?)/i.exec(s)?.[1]` finds it.
 * A start inside a run of domain characters reads the same dots as the run's first start, so
 * each run is read once; a scheme can only start where a run ends in "http" or "https".
 */
export function websiteIn(s: string): string | undefined {
  let i = 0;
  while (i < s.length) {
    if (!test1(DOMAIN_CHAR, s[i])) {
      i++;
      continue;
    }
    const runEnd = domainRunEnd(s, i);
    const found = addressInRun(s, i, runEnd);
    if (found !== undefined) return found;
    i = runEnd;
  }
  return undefined;
}

/** `s[start, end)` and the path that follows it, if one does. */
function withPath(s: string, start: number, end: number): string {
  if (s[end] === "/") end = skipNonSpace(s, end + 1);
  return s.slice(start, end);
}

/** End of a domain with no scheme that starts at `j` inside the run ending at `runEnd`, or -1. */
function bareEnd(s: string, j: number, runEnd: number): number {
  return j < runEnd ? domainEnd(s, j, runEnd) : -1;
}

/** End of the domain after the "://" that follows the run, or -1. */
function schemeEnd(s: string, runEnd: number, scheme: number): number {
  const d = runEnd + 3;
  return scheme && test1(ALNUM, s[d]) ? domainEnd(s, d, domainRunEnd(s, d)) : -1;
}

/**
 * The address that starts in the run of domain characters `[i, runEnd)`, or undefined. The one
 * that starts first wins: a bare domain from the run's first letter or digit, or a scheme that
 * ends the run ("http" + "://").
 */
function addressInRun(s: string, i: number, runEnd: number): string | undefined {
  let j = i;
  while (j < runEnd && !test1(ALNUM, s[j])) j++;
  const scheme = schemeBefore(s, runEnd);
  const schemeStart = scheme ? runEnd + 3 - scheme : -1;
  if (schemeStart < 0 || j < schemeStart) {
    const end = bareEnd(s, j, runEnd);
    if (end >= 0) return withPath(s, j, end);
    const e2 = schemeStart >= 0 ? schemeEnd(s, runEnd, scheme) : -1;
    return e2 >= 0 ? withPath(s, schemeStart, e2) : undefined;
  }
  const e2 = schemeEnd(s, runEnd, scheme);
  if (e2 >= 0) return withPath(s, schemeStart, e2);
  const end = bareEnd(s, j, runEnd);
  return end >= 0 ? withPath(s, j, end) : undefined;
}

function skipNonSpace(s: string, i: number): number {
  while (i < s.length && !isSpace(s[i])) i++;
  return i;
}

/** Phone number and website printed on the phone line. */
function parsePhoneLine(pl: string): { phone: string | null; websiteUrl: string | null } {
  const pm = phoneLineParts(pl);
  if (!pm) return { phone: null, websiteUrl: null };
  const rest = pm[1].trim();
  return { phone: pm[0].replace(/\s+/g, " "), websiteUrl: normalizeWebsite(websiteIn(rest)) };
}

const TITLE_TAIL = /-\s+(\d{4})\s+Standard\s+509\s+Information\s+Report/iy;

/**
 * The report title at the start of the text: the school name, the year and where the title
 * ends, as `/^\s*([\s\S]*?)\s+-\s+(\d{4})\s+Standard\s+509\s+Information\s+Report/i`
 * reads them (groups 1 and 2, and the match length).
 */
export function reportTitle(text: string): { name: string; year: string; end: number } | null {
  const lead = skipSpace(text, 0);
  const tailAt = (d: number) => {
    TITLE_TAIL.lastIndex = d;
    const m = TITLE_TAIL.exec(text);
    return m ? { year: m[1]!, end: TITLE_TAIL.lastIndex } : null;
  };
  for (let d = text.indexOf("-", lead + 1); d >= 0; d = text.indexOf("-", d + 1)) {
    if (!isSpace(text[d - 1])) continue;
    const tail = tailAt(d);
    if (tail) return { name: text.slice(lead, spaceRunStart(text, d, lead)), ...tail };
  }
  // Only a title with an empty name is left: the space before it gives "\s+".
  const tail = lead > 0 ? tailAt(lead) : null;
  return tail ? { name: "", ...tail } : null;
}

function approvalYearOf(
  approved: RegExpExecArray | null,
  provisional: RegExpExecArray | null,
): number | null {
  if (approved) return Number(approved[1]);
  return provisional ? Number(provisional[1]) : null;
}

/**
 * Parse the header block of an ABA Standard 509 Information Report (text extracted from
 * the official PDF). Returns null fields for anything not present — never guesses.
 */
export function parseIdentity(text: string): SchoolIdentity | null {
  // Long names wrap the title across lines, so match it on the raw text first.
  const title = reportTitle(text);
  if (!title || title.name.length > 250) return null;
  const officialName = title.name.replace(/\s+/g, " ").trim();
  const reportYear = Number(title.year);
  const lines = [
    `${officialName} - ${reportYear} Standard 509 Information Report`,
    ...text
      .slice(title.end)
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter(Boolean),
  ];

  const phoneIdx = lines.findIndex(
    (l, i) => i > 0 && /^\(?\d{3}\)?[\s.-]*\d{3}[\s.-]\d{4}\b/.test(l),
  );
  const disclosuresIdx = lines.findIndex((l) => /abarequireddisclosures\.org/i.test(l));
  const blockEnd = addressBlockEnd(phoneIdx, disclosuresIdx, lines.length);
  const addressLines = lines.slice(1, blockEnd);

  const { parsed: cityLine, index: cityLineIdx } = findCityLine(addressLines);
  const city = cityLine?.city ?? null;
  const state = cityLine?.state ?? null;
  const postalCode = cityLine?.postalCode ?? null;
  const streetPrefix = cityLine?.streetPrefix ?? null;
  const streetParts =
    cityLineIdx >= 0
      ? addressLines.slice(0, Math.min(cityLineIdx, addressLines.length))
      : addressLines;
  if (cityLineIdx === addressLines.length) streetParts.length = 0;
  if (streetPrefix) streetParts.push(streetPrefix);
  const street = streetParts.join(", ") || null;

  const { phone, websiteUrl } =
    phoneIdx > 0 ? parsePhoneLine(lines[phoneIdx]!) : { phone: null, websiteUrl: null };

  const header = lines.slice(0, Math.max(blockEnd + 3, 8)).join("\n");
  const approved = /Council Approved Since\s+(\d{4})/i.exec(header);
  const provisional = /Provisional(?:ly)?\s+Approv\w*(?:\s+Since)?\s+(\d{4})/i.exec(header);

  return {
    officialName,
    reportYear,
    streetAddress: street,
    city,
    state,
    postalCode,
    phone,
    websiteUrl,
    approvalYear: approvalYearOf(approved, provisional),
    provisional: !approved && !!provisional,
  };
}

/** Extract plain text from a PDF buffer (first pages only are needed for identity). */
export async function pdfText(buffer: Buffer | Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join("\n") : text;
}
