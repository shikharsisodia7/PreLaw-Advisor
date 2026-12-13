import { CAREER_FAMILIES } from "@/db/schema/careers";
import { CAREER_SETTING_KEYS } from "@/lib/taxonomy/career-settings";
import { PRACTICE_AREAS } from "@/lib/taxonomy/practice-areas";
import { LEGAL_CAREERS } from "./catalog";
import { EDUCATION_LEVELS, PATHWAYS, REQUIRES_JD_VALUES, REQUIRES_LICENSE_VALUES } from "./labels";
import { LABOR_FIGURES } from "./labor";
import { normalizeSearch } from "./search";
import { CAREER_SOURCES } from "./sources";
import type { CareerSeed } from "./types";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Wording the product never uses about careers or schools. */
const BANNED =
  /\b(best|top[- ]ranked|ranked|ranking|guarantee[ds]?|required major|safe school|reach school)\b/i;

type Report = (message: string) => void;

function checkTextFields(c: CareerSeed, p: Report): void {
  if (!SLUG.test(c.slug)) p("bad slug");
  if (!c.title.trim()) p("missing title");
  if (!c.short.trim() || c.short.length > 140) p("short description must be 1–140 characters");
  if (!c.overview.trim()) p("missing overview");
  if (!c.responsibilities.length) p("no responsibilities");
  if (!c.exampleDay.trim()) p("no example day");
  if (!c.employers.length) p("no employers");
  if (!c.skills.length) p("no skills");
  if (!c.progression.length) p("no progression");
  if (!c.educationNotes.trim()) p("no education notes");
  if (!c.licensingNotes.trim()) p("no licensing notes");
  if (!c.majorsNote.trim()) p("no majors note");
}

function checkEnumFields(c: CareerSeed, p: Report): void {
  if (!(CAREER_FAMILIES as readonly string[]).includes(c.family)) p(`unknown family ${c.family}`);
  if (!PATHWAYS.includes(c.pathway)) p(`unknown pathway ${c.pathway}`);
  if (!EDUCATION_LEVELS.includes(c.educationMinimum)) p(`unknown education ${c.educationMinimum}`);
  if (!REQUIRES_JD_VALUES.includes(c.requiresJd)) p(`unknown requiresJd ${c.requiresJd}`);
  if (!REQUIRES_LICENSE_VALUES.includes(c.requiresLicense))
    p(`unknown requiresLicense ${c.requiresLicense}`);
}

/** J.D. / non-J.D. classification must be internally consistent. */
function checkPathwayConsistency(c: CareerSeed, p: Report): void {
  if (c.pathway === "non_jd" && c.requiresJd !== "not_required")
    p("a non-J.D. pathway cannot require a J.D.");
  if (c.pathway === "non_jd" && c.educationMinimum === "jd")
    p("a non-J.D. pathway cannot list the J.D. as minimum education");
  if (c.pathway === "jd" && c.requiresJd !== "required") p("a J.D. pathway must require a J.D.");
  if (c.pathway === "jd_or_other" && c.requiresJd === "required")
    p("a J.D.-or-other pathway cannot require a J.D. in every case");
  if (c.requiresJd === "required" && c.educationMinimum !== "jd")
    p("a role that requires a J.D. must list the J.D. as minimum education");
  if (c.requiresJd === "not_required" && c.educationMinimum === "jd")
    p("minimum education is the J.D. but the J.D. is marked not required");
  if (c.requiresLicense === "required" && c.requiresJd !== "required")
    p("a law license is required but the J.D. is not");
}

function checkSources(c: CareerSeed, p: Report): void {
  if (!c.sources.length) p("no source");
  for (const s of c.sources) if (!(s in CAREER_SOURCES)) p(`unknown source ${s}`);
  if (new Set(c.sources).size !== c.sources.length) p("duplicate source");
  if (c.soc && !(c.soc in LABOR_FIGURES)) p(`unknown labor figure ${c.soc}`);
}

function checkSettingsAndAreas(c: CareerSeed, p: Report, areaSlugs: ReadonlySet<string>): void {
  for (const s of c.settings) if (!CAREER_SETTING_KEYS.has(s)) p(`unknown setting ${s}`);
  if (!c.areas.length) p("no area of law");
  for (const a of c.areas) if (!areaSlugs.has(a)) p(`unknown area of law ${a}`);
}

function checkRelated(c: CareerSeed, p: Report, slugs: ReadonlySet<string>): void {
  for (const r of c.related) {
    if (r === c.slug) p("relates to itself");
    else if (!slugs.has(r)) p(`relates to unknown career ${r}`);
  }
}

function checkReferences(
  c: CareerSeed,
  p: Report,
  slugs: ReadonlySet<string>,
  areaSlugs: ReadonlySet<string>,
): void {
  checkSources(c, p);
  checkSettingsAndAreas(c, p, areaSlugs);
  checkRelated(c, p, slugs);
}

function checkWording(c: CareerSeed, p: Report): void {
  const text = [
    c.title,
    c.short,
    c.overview,
    c.exampleDay,
    c.majorsNote,
    c.educationNotes,
    c.licensingNotes,
    ...c.responsibilities,
  ].join(" ");
  if (BANNED.test(text)) p(`uses banned wording (${BANNED.exec(text)![0]})`);
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

type Organization = NonNullable<CareerSeed["organizations"]>[number];

/** One organization: named, an https page not listed twice, a plain focus, a read date. */
function checkOrganization(o: Organization, p: Report, urls: Set<string>): void {
  const id = o.name || "(no name)";
  if (!o.name.trim()) p("organization without a name");
  if (!/^https:\/\/[^/\s]+\.[^/\s]+/.test(o.url)) p(`${id}: URL must be an https address`);
  if (urls.has(o.url)) p(`${id}: duplicate organization URL`);
  urls.add(o.url);
  if (!o.focus.trim() || o.focus.length > 160) p(`${id}: focus must be 1–160 characters`);
  if (BANNED.test(o.focus) || /\b(leading|premier)\b/i.test(o.focus))
    p(`${id}: focus uses ranking wording`);
  if (!DATE_ONLY.test(o.readOn) || Number.isNaN(Date.parse(o.readOn)))
    p(`${id}: readOn must be a date (YYYY-MM-DD)`);
  if (!o.pageTitle.trim()) p(`${id}: page title missing`);
}

/** Professional organizations: 1–4, each an https page that was read on a stated date. */
function checkOrganizations(c: CareerSeed, p: Report): void {
  const orgs = c.organizations;
  if (!orgs) return;
  if (orgs.length < 1 || orgs.length > 4) p("needs 1 to 4 professional organizations");
  const urls = new Set<string>();
  for (const o of orgs) checkOrganization(o, p, urls);
}

function checkNames(c: CareerSeed, p: Report, names: Map<string, string>): void {
  for (const label of [c.title, ...(c.aliases ?? [])]) {
    const key = normalizeSearch(label);
    const prev = names.get(key);
    if (prev && prev !== c.slug) p(`name "${label}" is also used by ${prev}`);
    names.set(key, c.slug);
  }
}

/**
 * Structural and honesty checks on the career catalog. Returns human-readable problems; an
 * empty list means the catalog may be published.
 */
export function validateCareerCatalog(
  careers: CareerSeed[] = LEGAL_CAREERS,
  areaSlugs: ReadonlySet<string> = new Set(PRACTICE_AREAS.map((a) => a.slug)),
): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  for (const c of careers) {
    if (slugs.has(c.slug)) problems.push(`Duplicate slug ${c.slug}`);
    slugs.add(c.slug);
  }
  const names = new Map<string, string>();
  for (const c of careers) {
    const p = (m: string) => problems.push(`${c.slug}: ${m}`);
    checkTextFields(c, p);
    checkEnumFields(c, p);
    checkPathwayConsistency(c, p);
    checkReferences(c, p, slugs, areaSlugs);
    checkWording(c, p);
    checkOrganizations(c, p);
    checkNames(c, p, names);
  }
  return problems;
}
