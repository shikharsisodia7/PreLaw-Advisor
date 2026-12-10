/**
 * NCES Classification of Instructional Programs (CIP), 2020 edition.
 *
 * The official file lists every code at three levels: a two-digit series ("45"), a four-digit
 * intermediate grouping ("45.10") and a six-digit program ("45.1001"). PreLaw Advisor stores
 * codes and titles only, as the normalized vocabulary for an applicant's field of study.
 *
 * A field of study is descriptive. It is never an input to any comparison, positioning or
 * recommendation: law schools neither require nor prefer a particular undergraduate major.
 */

export const CIP_VERSION = "2020";
export const CIP_SOURCE_URL = "https://nces.ed.gov/ipeds/cipcode/Files/CIPCode2020.csv";
export const CIP_HOME_URL = "https://nces.ed.gov/ipeds/cipcode/";

/**
 * Series that are not fields of undergraduate study: codes reserved for another country's
 * statistics agency, non-credit personal-development categories, secondary diplomas and
 * post-doctoral residencies. They are imported (the taxonomy is stored whole) but are left
 * out of the major picker and the public browse page.
 */
export const NON_DEGREE_SERIES: ReadonlySet<string> = new Set([
  "21",
  "32",
  "33",
  "34",
  "35",
  "36",
  "37",
  "53",
  "55",
  "60",
  "61",
]);

export type CipRow = {
  code: string;
  level: 2 | 4 | 6;
  title: string;
  seriesCode: string;
  parentCode: string | null;
  searchText: string;
};

/** Read a quoted field whose opening quote is at `start`; returns the value and the index after it. */
function readQuotedField(line: string, start: number): { value: string; end: number } {
  let v = "";
  let i = start + 1;
  while (i < line.length) {
    if (line[i] === '"' && line[i + 1] === '"') {
      v += '"';
      i += 2;
    } else if (line[i] === '"') {
      i++;
      break;
    } else v += line[i++];
  }
  return { value: v, end: i };
}

/** Parse one CSV line with quoted fields and the file's `="01.0101"` code notation. */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i <= line.length) {
    if (line[i] === "=" && line[i + 1] === '"') i++;
    if (line[i] === '"') {
      const field = readQuotedField(line, i);
      i = field.end;
      out.push(field.value);
      if (line[i] === ",") i++;
      else break;
    } else {
      const next = line.indexOf(",", i);
      if (next < 0) {
        out.push(line.slice(i));
        break;
      }
      out.push(line.slice(i, next));
      i = next + 1;
    }
  }
  return out;
}

const SMALL_WORDS = new Set(["and", "or", "of", "the", "in", "for", "to", "a", "an", "with"]);

/** Series titles are printed in capitals; every other title is already in title case. */
export function cleanCipTitle(raw: string): string {
  let t = raw.trim().replace(/\.$/, "").replace(/\s+/g, " ");
  if (t === t.toUpperCase() && /[A-Z]{3}/.test(t)) {
    t = t
      .toLowerCase()
      .replace(/(^|[\s/(,-])([a-z])/g, (_m, pre: string, ch: string) => pre + ch.toUpperCase())
      .split(" ")
      .map((w, i) => (i > 0 && SMALL_WORDS.has(w.toLowerCase()) ? w.toLowerCase() : w))
      .join(" ");
  }
  return t;
}

export function cipLevel(code: string): 2 | 4 | 6 | null {
  if (/^\d{2}$/.test(code)) return 2;
  if (/^\d{2}\.\d{2}$/.test(code)) return 4;
  if (/^\d{2}\.\d{4}$/.test(code)) return 6;
  return null;
}

export function cipParent(code: string): string | null {
  const level = cipLevel(code);
  if (level === 4) return code.slice(0, 2);
  if (level === 6) return code.slice(0, 5);
  return null;
}

/** Lower-case, accent- and punctuation-free text used for matching. */
export function normalizeMajor(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replaceAll("&", " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(general|other|studies|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parse the official CIP CSV. Codes the file marks "Deleted" or "Moved from" no longer exist
 * in this edition and are skipped; a code whose parent is missing is reported, not invented.
 */
export function parseCipCsv(text: string): { rows: CipRow[]; skipped: number; problems: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = parseCsvLine(lines[0] ?? "").map((h) => h.trim());
  const col = (name: string) => header.indexOf(name);
  const iCode = col("CIPCode");
  const iAction = col("Action");
  const iTitle = col("CIPTitle");
  const problems: string[] = [];
  if (iCode < 0 || iAction < 0 || iTitle < 0) {
    return { rows: [], skipped: 0, problems: ["Unexpected header: " + header.join(",")] };
  }
  const rows = new Map<string, CipRow>();
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const f = parseCsvLine(line);
    const code = (f[iCode] ?? "").trim();
    const action = (f[iAction] ?? "").trim();
    const level = cipLevel(code);
    if (!level) {
      problems.push(`Unrecognised code "${code}"`);
      continue;
    }
    if (action === "Deleted" || action === "Moved from") {
      skipped++;
      continue;
    }
    const title = cleanCipTitle(f[iTitle] ?? "");
    if (!title || /^reserved$/i.test(title)) {
      skipped++;
      continue;
    }
    rows.set(code, {
      code,
      level,
      title,
      seriesCode: code.slice(0, 2),
      parentCode: cipParent(code),
      searchText: `${title} ${code}`.toLowerCase(),
    });
  }
  for (const r of rows.values()) {
    if (r.parentCode && !rows.has(r.parentCode)) {
      problems.push(`${r.code} has no parent ${r.parentCode} in this edition`);
      r.parentCode = null;
    }
  }
  const ordered = [...rows.values()].sort(
    (a, b) => a.level - b.level || (a.code < b.code ? -1 : 1),
  );
  return { rows: ordered, skipped, problems };
}

/**
 * Everyday names for common fields of study. These are search conveniences written for
 * PreLaw Advisor; each points at a code that exists in CIP 2020 (checked on import).
 */
export const MAJOR_ALIASES: Record<string, string[]> = {
  "45.1001": ["Political Science", "Poli Sci", "Politics", "Government"],
  "45.0901": ["International Relations", "International Affairs", "IR", "Global Affairs"],
  "45.0601": ["Economics", "Econ"],
  "45.1101": ["Sociology"],
  "45.0201": ["Anthropology"],
  "45.0401": ["Criminology"],
  "45.0701": ["Geography"],
  "54.0101": ["History"],
  "23.0101": ["English", "English Literature"],
  "23.1302": ["Creative Writing"],
  "38.0101": ["Philosophy"],
  "38.0201": ["Religious Studies", "Religion"],
  "42.0101": ["Psychology", "Psych"],
  "11.0701": ["Computer Science", "CS", "Comp Sci"],
  "11.0101": ["Computer and Information Sciences", "Computing"],
  "30.7001": ["Data Science"],
  "27.0101": ["Mathematics", "Math", "Maths"],
  "27.0501": ["Statistics", "Stats"],
  "26.0101": ["Biology", "Bio"],
  "26.0202": ["Biochemistry", "Biochem"],
  "26.1501": ["Neuroscience"],
  "40.0501": ["Chemistry", "Chem"],
  "40.0801": ["Physics"],
  "03.0103": ["Environmental Studies"],
  "03.0104": ["Environmental Science"],
  "52.0201": ["Business Administration", "Business", "Management"],
  "52.0301": ["Accounting"],
  "52.0801": ["Finance"],
  "52.1401": ["Marketing"],
  "09.0101": ["Communication", "Communications", "Communication Studies"],
  "09.0401": ["Journalism"],
  "43.0104": ["Criminal Justice"],
  "22.0001": ["Pre-Law", "Prelaw", "Pre-Law Studies"],
  "22.0000": ["Legal Studies"],
  "44.0401": ["Public Administration"],
  "44.0501": ["Public Policy", "Policy Studies"],
  "44.0701": ["Social Work"],
  "24.0101": ["Liberal Arts", "Liberal Studies"],
  "24.0103": ["Humanities"],
  "05.0207": ["Women's Studies", "Gender Studies", "Women's and Gender Studies"],
  "05.0201": ["African American Studies", "Black Studies", "Africana Studies"],
  "05.0203": ["Latino Studies", "Chicano Studies", "Latinx Studies"],
  "05.0200": ["Ethnic Studies"],
  "16.0905": ["Spanish"],
  "16.0901": ["French"],
  "16.0102": ["Linguistics"],
  "16.1200": ["Classics"],
  "50.0901": ["Music"],
  "50.0501": ["Theater", "Theatre", "Drama"],
  "50.0703": ["Art History"],
  "50.0601": ["Film Studies", "Cinema Studies"],
  "14.0801": ["Civil Engineering"],
  "14.0901": ["Computer Engineering"],
  "14.1001": ["Electrical Engineering", "EE"],
  "14.1901": ["Mechanical Engineering", "ME"],
  "14.0701": ["Chemical Engineering"],
  "14.0501": ["Biomedical Engineering", "Bioengineering"],
  "14.0101": ["Engineering"],
  "51.3801": ["Nursing"],
  "51.2201": ["Public Health"],
  "13.0101": ["Education"],
  "04.0201": ["Architecture"],
  "31.0505": ["Kinesiology", "Exercise Science"],
  "30.2001": ["International Studies", "Global Studies"],
  "30.0000": ["Interdisciplinary Studies"],
  "05.0102": ["American Studies"],
  "45.1201": ["Urban Studies"],
  "30.3301": ["Sustainability", "Sustainability Studies"],
  "30.1701": ["Behavioral Science"],
  "30.2501": ["Cognitive Science"],
  "52.1101": ["International Business"],
  "52.1001": ["Human Resources", "Human Resource Management"],
  "52.0701": ["Entrepreneurship"],
  "52.0203": ["Supply Chain Management", "Logistics"],
  "52.1301": ["Management Science"],
  "11.1003": ["Cybersecurity", "Information Security"],
  "11.0401": ["Information Science", "Informatics"],
};

export type MajorCandidate = { code: string; title: string; level: number; alias?: string };

/**
 * Rank candidates for a typed query: an exact title or alias first, then titles that start
 * with the query, then the rest, preferring six-digit programs and shorter titles. Pure, so
 * the ordering is tested without a database.
 */
export function rankMajorMatches<T extends MajorCandidate>(query: string, candidates: T[]): T[] {
  const q = normalizeMajor(query);
  const escapedQuery = q.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  const score = (c: T): number => {
    const t = normalizeMajor(c.title);
    const a = c.alias ? normalizeMajor(c.alias) : "";
    let s = 0;
    if (t === q || a === q) s += 100;
    else if (t.startsWith(q) || a.startsWith(q)) s += 60;
    else if (new RegExp(String.raw`\b${escapedQuery}`).test(t)) s += 30;
    if (c.level === 6) s += 10;
    if (c.level === 2) s -= 5;
    if (/, general$/i.test(c.title)) s += 4;
    s -= Math.min(20, c.title.length / 8);
    return s;
  };
  const best = new Map<string, { c: T; s: number }>();
  for (const c of candidates) {
    const s = score(c);
    const prev = best.get(c.code);
    if (!prev || s > prev.s) best.set(c.code, { c, s });
  }
  return [...best.values()]
    .sort((a, b) => b.s - a.s || (a.c.code < b.c.code ? -1 : 1))
    .map((x) => x.c);
}

/** Display form of a major on a profile: the CIP title, the applicant's wording, or both. */
export function majorLabel(m: {
  cipTitle?: string | null;
  customName?: string | null;
  originalText?: string | null;
}): string {
  const typed = m.customName ?? m.originalText ?? null;
  if (m.cipTitle && typed && normalizeMajor(typed) !== normalizeMajor(m.cipTitle))
    return `${m.cipTitle} (“${typed}”)`;
  return m.cipTitle ?? typed ?? "Not specified";
}
