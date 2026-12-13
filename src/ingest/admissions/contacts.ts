/**
 * Admissions email and financial-aid page, read from a school's own pages.
 *
 * Both are CANDIDATES. The admissions job proposes them through `applyRecord` with a failing
 * review check, so nothing here is published without a reviewer reading the source page.
 *
 * An email is proposed only when it is on the school's own domain and the page ties it to
 * admissions (the address or the words around it), or when it is on another domain and the page
 * states it as the admissions contact in so many words. Addresses a site hides from automated
 * readers (Cloudflare's email protection, scripts) are left alone: that is the site's choice.
 *
 * A financial-aid page is proposed only when it is on the school's site, is an HTML page, and
 * its title or main heading names financial aid.
 */
import { registrableDomain, sameSite, type LinkCandidate } from "./discover";
import { withinSchoolSite } from "../programs/extract";

export const PARSER_VERSION_CONTACTS = "admissions-contacts-v1";

// ── Text helpers ────────────────────────────────────────────────────────────

const NAMED: Record<string, string> = {
  amp: "&",
  nbsp: " ",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  commat: "@",
  period: ".",
};

/** Decode HTML entities once (numeric and the few named ones that matter for addresses). */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return NAMED[body.toLowerCase()] ?? m;
  });
}

/** Visible text, footer included (an admissions office often prints its address there). */
export function visibleText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1(?:\s[^>]*)?>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

const stripTags = (s: string) =>
  decodeEntities(s.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

// ── Email ───────────────────────────────────────────────────────────────────

const EMAIL_STRICT = /^[a-z0-9._%+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const EMAIL_IN_TEXT = /[a-z0-9._%+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
/** "logo@2x.png" and the like are file names, not addresses. */
const FILE_TLD = /\.(png|jpe?g|gif|svg|webp|css|js|pdf)$/;
const PLACEHOLDER_DOMAIN = /(^|\.)(example\.(com|org|edu)|domain\.com|email\.com|yourschool\.edu)$/;

/**
 * A single lower-case address, or null when the input is not one. Accepts a bare address or a
 * mailto: value (query string and percent-encoding removed).
 */
export function normalizeEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = decodeEntities(raw).trim();
  s = s.replace(/^mailto:/i, "").split("?")[0]!;
  try {
    s = decodeURIComponent(s);
  } catch {
    return null;
  }
  s = s
    .trim()
    .replace(/[.,;:]+$/, "")
    .toLowerCase();
  if (s.length > 254 || !EMAIL_STRICT.test(s)) return null;
  const domain = s.split("@")[1]!;
  if (FILE_TLD.test(domain) || PLACEHOLDER_DOMAIN.test(domain)) return null;
  return s;
}

export type EmailCandidate = {
  email: string;
  /** The words around the address on the page (or around the link that carries it). */
  context: string;
  /** Text of the mailto: link, when the address came from one. */
  linkText: string | null;
  via: "mailto" | "text";
  /** The words just before the address, where a page labels whose address it is. */
  lead?: string;
};

/** Every address printed on the page or carried by a mailto: link, with the words around it. */
export function findEmails(html: string): EmailCandidate[] {
  const out = new Map<string, EmailCandidate>();
  const add = (c: EmailCandidate) => {
    const prev = out.get(c.email);
    // Keep the occurrence whose surroundings say the most about admissions.
    if (!prev || admissionsWords(c) > admissionsWords(prev)) out.set(c.email, c);
  };
  const body = html.replace(/<(script|style|noscript|template)[\s\S]*?<\/\1(?:\s[^>]*)?>/gi, " ");
  const mailto = /<a\b[^>]*href\s*=\s*(["'])\s*mailto:([^"']+)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = mailto.exec(body))) {
    const email = normalizeEmail(m[2]);
    if (!email) continue;
    // The slice may start inside a tag; drop that fragment so only words remain.
    const before = stripTags(
      body.slice(Math.max(0, m.index - 600), m.index).replace(/^[^<]*>/, ""),
    ).slice(-160);
    const linkText = stripTags(m[3]!).slice(0, 160);
    // A link that shows one address and sends to another: the page shows the visible one, which
    // the text scan below reads.
    const shown = normalizeEmail(linkText);
    if (shown && shown !== email) continue;
    const after = stripTags(body.slice(m.index + m[0].length, m.index + m[0].length + 400)).slice(
      0,
      120,
    );
    add({
      email,
      context: `${before} ${linkText} ${after}`.trim(),
      linkText,
      via: "mailto",
      lead: `${before.slice(-100)} ${linkText}`,
    });
  }
  const text = visibleText(body);
  EMAIL_IN_TEXT.lastIndex = 0;
  while ((m = EMAIL_IN_TEXT.exec(text))) {
    const email = normalizeEmail(m[0]);
    if (!email) continue;
    const context = text.slice(Math.max(0, m.index - 160), m.index + m[0].length + 120).trim();
    add({
      email,
      context,
      linkText: null,
      via: "text",
      lead: text.slice(Math.max(0, m.index - 100), m.index),
    });
  }
  return [...out.values()];
}

const ADMISSIONS_LOCAL = /admi(?:t|ss)/;
const ADMISSIONS_WORDS = /\badmissions?\b|\badmit/i;
/** Words that say the page names the address as the admissions office's contact. */
const STATED_CONTACT =
  /(admissions?\s+(office|team|staff|contact|e-?mail|inquir\w*|questions?)|office\s+of\s+(j\.?d\.?\s+)?admissions?|contact\s+(the\s+|our\s+)?(office\s+of\s+)?(j\.?d\.?\s+)?admissions?|e-?mail\s+(the\s+|our\s+)?(j\.?d\.?\s+)?admissions?|admissions?\s*(e-?mail\s*)?:)/i;
/** Another office or program. */
const OTHER_OFFICE_LOCAL =
  /(llm|grad|msl|mjur|jsd|sjd|finaid|financial|registrar|career|alumni|library|records|bursar|housing|marketing|giving|development|webmaster|academic|affairs|transcript|tuition)|(?:^|[._+-])(aid|dean|cso|ocs|it|help|web|news|events?|exams?|support|personnel|budget)(?:$|[._+-])/;
const OTHER_OFFICE_CONTEXT =
  /\b(ll\.?\s?m\.?|master'?s|graduate programs?|undergraduate|financial aid|registrar|career|alumni|library|bursar|student accounts|web ?master)\b/i;
/** Words that put an address with another program's admissions, whatever its name. */
const OTHER_PROGRAM_CONTEXT =
  /\b(ll\.?\s?m\.?|s\.?j\.?d\.?|j\.?s\.?d\.?|mba|non-j\.?d\.?|undergraduate admissions?|graduate (?:&|and) international programs|high school|first-year students?|readmission|juris master|master of)\b/i;
/** An address that names law or the J.D. itself. */
const LAW_ADDRESS = /law|jd|juris/;
/** Top-level domains an off-domain admissions address may plausibly use. */
const COMMON_TLD = /\.(edu|com|org|net|gov|us)$/;

/**
 * Whether the local part is built from a name printed near it ("Leigh Partridge" →
 * lpartridge, partridgel, leighp, leigh.partridge).
 */
function namesPerson(local: string, context: string): boolean {
  const plain = local.replace(/[._-]/g, "").replace(/\d+$/, "");
  for (const m of context.matchAll(/\b([A-Z][a-z]+)\s+(?:[A-Z]\.\s+)?([A-Z][a-z'-]+)\b/g)) {
    const first = m[1]!.toLowerCase();
    const last = m[2]!.toLowerCase().replace(/['-]/g, "");
    if (last.length < 3) continue;
    const forms = [
      first[0] + last,
      last + first[0],
      first + last,
      first + last[0],
      last,
      last.slice(0, 8),
      `${first}${last}`.slice(0, 8),
    ];
    if (forms.includes(plain) || (plain.length >= 5 && plain === (first[0] + last).slice(0, 8)))
      return true;
  }
  return false;
}

/** Whether the nearest program named before an address is another program, not the J.D. */
function otherProgramLabel(lead: string): boolean {
  const last = (re: RegExp) => {
    let at = -1;
    for (const m of lead.matchAll(new RegExp(re.source, "gi"))) at = m.index;
    return at;
  };
  const other = last(OTHER_PROGRAM_CONTEXT);
  return other >= 0 && other > last(/\bj\.?\s?d\.?(?=\W|$)|juris doctor/);
}

function admissionsWords(c: EmailCandidate): number {
  return (
    (ADMISSIONS_LOCAL.test(c.email.split("@")[0]!) ? 2 : 0) +
    (ADMISSIONS_WORDS.test(c.lead ?? c.context) ? 1 : 0) +
    (STATED_CONTACT.test(c.lead ?? c.context) ? 1 : 0)
  );
}

export type EmailVerdict =
  | {
      ok: true;
      email: string;
      basis: "school_domain" | "stated_admissions_contact";
      score: number;
    }
  | { ok: false; email: string; reason: string };

/** Hosts that count as the school's own: its website's registrable domain. */
function schoolDomain(schoolSite: string): string | null {
  try {
    return registrableDomain(new URL(schoolSite).hostname);
  } catch {
    return null;
  }
}

/**
 * Whether an address may be proposed as the J.D. admissions email. It must be on the school's own
 * domain and tied to admissions by its name or the words around it, or else the page must state
 * it as the admissions contact.
 */
export function assessAdmissionsEmail(
  c: EmailCandidate,
  schoolSite: string,
  pageUrl?: string,
): EmailVerdict {
  const email = normalizeEmail(c.email);
  if (!email) return { ok: false, email: c.email, reason: "not a valid email address" };
  const [local, domain] = email.split("@") as [string, string];
  const own = schoolDomain(schoolSite);
  const onDomain = own !== null && registrableDomain(domain) === own;
  const localAdmissions = ADMISSIONS_LOCAL.test(local);
  // Words after an address often label the next entry in a directory, so only the words before
  // it (and the link's own text) tie it to admissions.
  const near = c.lead ?? c.context;
  const contextAdmissions = ADMISSIONS_WORDS.test(near);
  const stated = STATED_CONTACT.test(near);
  if (!localAdmissions && OTHER_OFFICE_LOCAL.test(local))
    return { ok: false, email, reason: "the address belongs to another office" };
  if (/llm|grad|msl|mls|jsd|sjd|undergrad|ugrd|mba|gip|-ug\b|\bug-|^jm/.test(local))
    return { ok: false, email, reason: "the address is for another program's admissions" };
  // The label before an address says whose it is; an address naming law or the J.D. in its own
  // name is the law school's even beside another program's.
  if (!LAW_ADDRESS.test(local) && otherProgramLabel(near))
    return { ok: false, email, reason: "the page ties the address to another program" };
  // A university-wide address counts only on the law school's own pages.
  if (!LAW_ADDRESS.test(email) && pageUrl && !withinSchoolSite(pageUrl, schoolSite))
    return {
      ok: false,
      email,
      reason: "a university-wide address on a page outside the law school's site",
    };
  if (!localAdmissions && OTHER_OFFICE_CONTEXT.test(c.context) && !stated)
    return { ok: false, email, reason: "the page ties the address to another office or program" };
  // A named person's address is not the office's, even when the page gives it for admissions.
  const personal =
    !localAdmissions && (/^[a-z]+[._-][a-z]+\d*$/.test(local) || namesPerson(local, c.context));
  if (personal) return { ok: false, email, reason: "a person's address, not the office's" };
  const score =
    (localAdmissions ? 3 : 0) +
    (stated ? 2 : 0) +
    (contextAdmissions ? 1 : 0) +
    (onDomain ? 1 : 0) +
    (c.via === "mailto" ? 1 : 0) -
    (personal ? 2 : 0);
  if (onDomain && (localAdmissions || contextAdmissions))
    return { ok: true, email, basis: "school_domain", score };
  if (!onDomain && stated && COMMON_TLD.test(domain))
    return { ok: true, email, basis: "stated_admissions_contact", score };
  if (onDomain)
    return { ok: false, email, reason: "the page does not identify it as the admissions contact" };
  return {
    ok: false,
    email,
    reason: "not on the school's domain and not stated as the admissions contact",
  };
}

export type EmailPick = {
  email: string;
  basis: "school_domain" | "stated_admissions_contact";
  score: number;
  context: string;
  pageUrl: string;
  snapshotId: string | null;
};

/** The best admissions email across the school's admissions pages, or null. */
export function pickAdmissionsEmail(
  pages: { url: string; html: string; snapshotId: string | null }[],
  schoolSite: string,
): EmailPick | null {
  let best: EmailPick | null = null;
  for (const page of pages) {
    // Only pages on the school's own site are read for an address.
    if (!sameSite(page.url, schoolSite)) continue;
    for (const c of findEmails(page.html)) {
      const v = assessAdmissionsEmail(c, schoolSite, page.url);
      if (!v.ok) continue;
      const score = v.score + (/admission/i.test(page.url) ? 1 : 0);
      if (!best || score > best.score)
        best = {
          email: v.email,
          basis: v.basis,
          score,
          context: c.context,
          pageUrl: page.url,
          snapshotId: page.snapshotId,
        };
    }
  }
  return best;
}

/** The reviewer-facing evidence line for an email: the page's own words, and the basis. */
export function emailEvidence(p: EmailPick): string {
  const basis =
    p.basis === "school_domain"
      ? "On the school's own domain and tied to admissions on the page"
      : "On another domain; the page states it as the admissions contact";
  const shown = p.context.toLowerCase().includes(p.email) ? "" : ` (link address: ${p.email})`;
  return `[${basis}] “${p.context.slice(0, 400)}”${shown}`;
}

// ── Contact page links (followed when the admissions pages print no address) ─

export function scoreContactLinks(html: string, baseUrl: string): LinkCandidate[] {
  return scoreSameSiteLinks(html, baseUrl, (hay) => {
    if (!/contact/i.test(hay)) return null;
    if (/(llm|graduate|undergrad|career|alumni|library|media|news)/i.test(hay)) return null;
    return /admission/i.test(hay) || /admission/i.test(baseUrl) ? 6 : null;
  });
}

// ── Financial aid ───────────────────────────────────────────────────────────

const AID_TITLE =
  /(financial\s+aid|tuition\s*(?:&|and|,)\s*(?:financial\s+)?aid|scholarships?\s*(?:&|and|,)\s*(?:financial\s+)?aid|aid\s*(?:&|and)\s*scholarships?|cost\s*(?:&|and)\s*(?:financial\s+)?aid|financing\s+(?:your|a)\s+(?:legal\s+|law\s+)?education)/i;
const AID_NEGATIVE =
  /(undergrad|ll\.?m|master|graduate[-\s]programs?|\.(?:pdf|docx?)\b|mailto:|news|event|calendar|alumni|giving|donat|loan[-\s]repayment|lrap|veteran|staff|faculty|employment|job)/i;

/** Score of a link's path and text as the school's financial-aid page, or null. */
function aidScore(hay: string): number | null {
  if (AID_NEGATIVE.test(hay)) return null;
  let score = 0;
  if (/financial[-\s_]*aid|finaid/i.test(hay)) score += 6;
  if (
    /tuition[-\s_]*(?:&|and|-)?[-\s_]*(?:financial[-\s_]*)?aid|aid[-\s_]*(?:&|and)[-\s_]*scholarship|scholarships?[-\s_]*(?:&|and)[-\s_]*(?:financial[-\s_]*)?aid|cost[-\s_]*(?:&|and)[-\s_]*aid/i.test(
      hay,
    )
  )
    score += 4;
  if (/tuition|cost[-\s_]of[-\s_]attendance|scholarship/i.test(hay)) score += 1;
  if (/\blaw\b|\/law|law\./i.test(hay)) score += 1;
  return score >= 6 ? score : null;
}

function scoreSameSiteLinks(
  html: string,
  baseUrl: string,
  score: (hay: string) => number | null,
): LinkCandidate[] {
  const out = new Map<string, LinkCandidate>();
  const re = /<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const href = decodeEntities(m[2]!.trim());
    if (!href || href.startsWith("#") || /^(javascript|mailto|tel):/i.test(href)) continue;
    let url: URL;
    try {
      url = new URL(href, baseUrl);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    url.hash = "";
    if (!sameSite(url.toString(), baseUrl)) continue;
    const text = stripTags(m[3]!).slice(0, 120);
    const s = score(`${url.host}${url.pathname} ${text}`);
    if (s === null) continue;
    const key = url.toString();
    const prev = out.get(key);
    if (!prev || prev.score < s) out.set(key, { url: key, text, score: s });
  }
  return [...out.values()].sort((a, b) => b.score - a.score);
}

/** Links on a page that look like the school's financial-aid page, best first. */
export function scoreFinancialAidLinks(html: string, baseUrl: string): LinkCandidate[] {
  return scoreSameSiteLinks(html, baseUrl, aidScore);
}

export type AidVerdict =
  | { ok: true; url: string; title: string; heading: string | null }
  | { ok: false; url: string; reason: string };

function firstMatch(html: string, re: RegExp): string | null {
  const m = re.exec(html);
  return m ? stripTags(m[1]!).slice(0, 200) || null : null;
}

/** A financial-aid page URL that may be proposed: http(s), on the school's site, not a file. */
export function validFinancialAidUrl(url: string, schoolSite: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (/\.(pdf|docx?|xlsx?)$/i.test(u.pathname)) return null;
  if (!sameSite(u.toString(), schoolSite)) return null;
  u.hash = "";
  return u.toString();
}

/**
 * Whether a fetched page is the school's financial-aid page: on the school's site, and its title
 * or first heading names financial aid (and not only for undergraduate or LL.M. students).
 */
export function assessFinancialAidPage(html: string, url: string, schoolSite: string): AidVerdict {
  const valid = validFinancialAidUrl(url, schoolSite);
  if (!valid) return { ok: false, url, reason: "not an HTML page on the school's site" };
  const title = firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i) ?? "";
  const heading = firstMatch(html, /<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const named = `${title} ${heading ?? ""}`;
  if (!AID_TITLE.test(named))
    return { ok: false, url: valid, reason: "the title and heading do not name financial aid" };
  if (
    /undergrad|ll\.?\s?m\b|master|s\.?j\.?d\b|j\.?s\.?d\b|graduate students|international|business|public policy/i.test(
      named,
    )
  )
    return { ok: false, url: valid, reason: "the page is for another program" };
  if (heading && /^\W*scholarships?\W*$/i.test(heading))
    return { ok: false, url: valid, reason: "a scholarships page, not the financial aid page" };
  // A university-wide aid office counts only when the page names law or the J.D.
  if (
    !withinSchoolSite(valid, schoolSite) &&
    !/\blaw\b|j\.?d\.?\b|juris/i.test(`${named} ${valid}`)
  )
    return {
      ok: false,
      url: valid,
      reason: "the university's aid office page, not specific to the law school",
    };
  return { ok: true, url: valid, title, heading };
}

/** The reviewer-facing evidence line for a financial-aid page. */
export function aidEvidence(v: Extract<AidVerdict, { ok: true }>): string {
  const heading = v.heading && v.heading !== v.title ? `; main heading “${v.heading}”` : "";
  return `Page title “${v.title}”${heading}.`;
}

/**
 * Whether a re-read page still shows a reviewed contact value (used when a decision is replayed
 * on another database): the email is printed or linked on it, or the page is still the school's
 * financial-aid page. Other fields are not checked here.
 */
export function contactStillOnPage(
  field: string,
  value: unknown,
  html: string,
  url: string,
): boolean {
  if (field === "admissionsEmail") {
    const email = normalizeEmail(typeof value === "string" ? value : null);
    return !!email && findEmails(html).some((c) => c.email === email);
  }
  if (field === "financialAidUrl") return assessFinancialAidPage(html, url, url).ok;
  return true;
}
