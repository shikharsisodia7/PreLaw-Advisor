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
  .map((n) => n.replace(/ /g, "\\s+"))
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
  if (semi.length > 1 && !/\d/.test(semi[semi.length - 1]!))
    return { street: semi.slice(0, -1).join(", "), city: semi[semi.length - 1]! };
  const m = STREET_CITY_RE.exec(s) ?? UNIT_CITY_RE.exec(s);
  return m ? { street: m[1]!.trim(), city: m[2]!.trim() } : null;
}

export function parseCityLine(
  line: string,
): { city: string; state: string; postalCode: string | null; streetPrefix: string | null } | null {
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
    let cityPart = m[1]!.trim().replace(/,$/, "");
    let streetPrefix: string | null = null;
    const parts = cityPart
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 1 && /\d/.test(parts[0]!)) {
      cityPart = parts[parts.length - 1]!;
      streetPrefix = parts.slice(0, -1).join(", ");
    }
    if (/^\d/.test(cityPart)) {
      const split = splitStreetFromCity(cityPart);
      if (split) {
        cityPart = split.city;
        streetPrefix = [streetPrefix, split.street].filter(Boolean).join(", ");
      }
    }
    if (/^\d/.test(cityPart) || cityPart.length < 2) continue;
    return {
      city: cityPart,
      state: st,
      postalCode: m[3] ? (m[4] ? `${m[3]}-${m[4]}` : m[3]) : null,
      streetPrefix,
    };
  }
  return null;
}

/** Normalize a website as printed ("www.law.byu.edu") to an absolute https URL. */
export function normalizeWebsite(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw.trim().replace(/[),.;]+$/, "");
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

/**
 * Parse the header block of an ABA Standard 509 Information Report (text extracted from
 * the official PDF). Returns null fields for anything not present — never guesses.
 */
export function parseIdentity(text: string): SchoolIdentity | null {
  // Long names wrap the title across lines, so match it on the raw text first.
  const title = /^\s*([\s\S]*?)\s+-\s+(\d{4})\s+Standard\s+509\s+Information\s+Report/i.exec(text);
  if (!title || title[1]!.length > 250) return null;
  const officialName = title[1]!.replace(/\s+/g, " ").trim();
  const reportYear = Number(title[2]);
  const lines = [
    `${officialName} - ${reportYear} Standard 509 Information Report`,
    ...text
      .slice(title.index + title[0].length)
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter(Boolean),
  ];

  const phoneIdx = lines.findIndex(
    (l, i) => i > 0 && /^\(?\d{3}\)?[\s.-]*\d{3}[\s.-]\d{4}\b/.test(l),
  );
  const disclosuresIdx = lines.findIndex((l) => /abarequireddisclosures\.org/i.test(l));
  const blockEnd =
    phoneIdx > 0 ? phoneIdx : disclosuresIdx > 0 ? disclosuresIdx : Math.min(lines.length, 6);
  const addressLines = lines.slice(1, blockEnd);

  let city: string | null = null;
  let state: string | null = null;
  let postalCode: string | null = null;
  let cityLineIdx = -1;
  let streetPrefix: string | null = null;
  for (let i = addressLines.length - 1; i >= 0 && cityLineIdx < 0; i--) {
    const parsed = parseCityLine(addressLines[i]!);
    if (parsed) {
      ({ city, state, postalCode, streetPrefix } = parsed);
      cityLineIdx = i;
    }
  }
  // A city line can wrap ("…901 12th Avenue, Seattle," / "WA 98122"): try the joined block.
  if (cityLineIdx < 0 && addressLines.length > 1) {
    const parsed = parseCityLine(addressLines.join(" ").replace(/,\s*$/, ""));
    if (parsed) {
      ({ city, state, postalCode, streetPrefix } = parsed);
      cityLineIdx = addressLines.length; // the whole block was consumed
    }
  }
  const streetParts =
    cityLineIdx >= 0
      ? addressLines.slice(0, Math.min(cityLineIdx, addressLines.length))
      : addressLines;
  if (cityLineIdx === addressLines.length) streetParts.length = 0;
  if (streetPrefix) streetParts.push(streetPrefix);
  const street = streetParts.join(", ") || null;

  let phone: string | null = null;
  let websiteUrl: string | null = null;
  if (phoneIdx > 0) {
    const pl = lines[phoneIdx]!;
    const pm = /^(\(?\d{3}\)?[\s.-]*\d{3}[\s.-]\d{4})\s*(.*)$/.exec(pl);
    if (pm) {
      phone = pm[1]!.replace(/\s+/g, " ");
      const rest = pm[2]!.trim();
      const w = /((?:https?:\/\/)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:\/\S*)?)/i.exec(rest);
      websiteUrl = normalizeWebsite(w?.[1]);
    }
  }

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
    approvalYear: approved ? Number(approved[1]) : provisional ? Number(provisional[1]) : null,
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
