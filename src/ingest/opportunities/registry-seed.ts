import { opportunitySources } from "@/db/schema";
import type { SourceType } from "@/db/schema/opportunities";
import type { Database } from "@/lib/db/client";
import { urlKey } from "@/lib/opportunities/normalize";

/*
 * Curated registry of official program pages relevant to undergraduates. These are SOURCES to
 * watch, not opportunities: nothing here is a listing, and nothing is marked verified. A person
 * must read each program page before any listing is created.
 *
 * Each entry was checked on 2026-12-05 by fetching the page with the project's crawler
 * User-Agent (HTTP status, final URL, title), reading the page text for undergraduate
 * eligibility wording, and evaluating the site's robots.txt with `parseRobots`/`isPathAllowed`
 * from src/ingest/http.ts. `automatedAccess` records that robots.txt check. LSAC is always
 * manual-only by project rule (no LSAC scraping), whatever its robots.txt says.
 *
 * Seeding runs only when an operator asks for it (`discover --seed-registry`). It inserts
 * missing URLs only (compared by urlKey, then ON CONFLICT DO NOTHING); it never overwrites or
 * reactivates a row an administrator has edited or deactivated.
 */

export type RegistrySeed = {
  organization: string;
  name: string;
  url: string;
  sourceType: SourceType;
  authorityLevel: number;
  automatedAccess: "allowed" | "disallowed" | "unknown";
  termsNote: string | null;
  verificationFrequencyDays: number;
  /** What was checked when this entry was added. Stored in `notes`. */
  checked: string;
};

const CHECKED_ON = "2026-12-05";

export const REGISTRY_SEED: RegistrySeed[] = [
  {
    organization: "Supreme Court of the United States",
    name: "Supreme Court Internship Program",
    url: "https://www.supremecourt.gov/jobs/internship/internshipprogram.aspx",
    sourceType: "court",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: "robots.txt sets Crawl-delay: 1 for all agents; politeFetch honors it.",
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200, title "Supreme Court Internship Program"; page states the program is paid and that one recommendation letter must come from "an undergraduate or graduate course instructor". robots.txt (User-agent: *) disallows only /images/, /rss/, /cdn/ — path allowed.`,
  },
  {
    organization: "U.S. House of Representatives",
    name: "College Internships",
    url: "https://www.house.gov/educators-and-students/college-internships",
    sourceType: "legislature",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200, title "College Internships | house.gov"; page says internships are available in Member, Committee and Leadership offices and are "generally available in the spring, summer, and fall". robots.txt path allowed.`,
  },
  {
    organization: "U.S. Attorney's Office, Southern District of New York",
    name: "Undergraduate Internships",
    url: "https://www.justice.gov/usao-sdny/undergraduate-internships",
    sourceType: "government",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200, title "Southern District of New York | Undergraduate Internships"; page says the office "offers a limited number of unpaid undergraduate internships during the spring, summer, and fall semesters for current college students". robots.txt path allowed.`,
  },
  {
    organization: "U.S. Attorney's Office, District of Columbia",
    name: "Student Volunteer Intern Positions",
    url: "https://www.justice.gov/usao-dc/student-volunteer-intern-positions",
    sourceType: "government",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200, title "District of Columbia | Student Volunteer Intern Positions"; page directs applicants to "look for the law student posting or undergraduate student posting". robots.txt path allowed.`,
  },
  {
    organization: "Supreme Court of Ohio",
    name: "Internship/Externship Opportunities",
    url: "https://www.supremecourt.ohio.gov/intern-extern/",
    sourceType: "court",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200, title "Internship/Externship Opportunities » Supreme Court of Ohio"; page says "Internships are open to undergraduate and non-legal graduate students and are hosted within the administrative offices of the Court". robots.txt path allowed.`,
  },
  {
    organization: "Judicial Branch of California",
    name: "Student Volunteers and Interns",
    url: "https://courts.ca.gov/about/careers/student-volunteers-and-interns",
    sourceType: "court",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200 (old URL courts.ca.gov/37970.htm redirects here), title "Student Volunteers and Interns | Judicial Branch of California"; page says "The Judicial Council offers unpaid internships in all divisions during the fall, spring, and summer academic sessions, when needed". It does not name undergraduate eligibility explicitly. robots.txt path allowed.`,
  },
  {
    organization: "San Francisco District Attorney's Office",
    name: "College Internships",
    url: "https://sfdistrictattorney.org/home/careers/college-internships/",
    sourceType: "government",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200, title "College Internships – San Francisco District Attorney"; page (heading "Undergraduate") says the office "offers unpaid internship positions for students and recent graduates with an interest in criminal justice". robots.txt path allowed.`,
  },
  {
    organization: "Dallas County Public Defender's Office",
    name: "Internship Program",
    url: "https://www.dallascounty.org/government/public-defender/join-team/internship-program.php",
    sourceType: "government",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200, title "Public Defender | Internship Program"; page says the program has expanded to train "high school, college, and law students" and lists 2027 session dates. robots.txt path allowed.`,
  },
  {
    organization: "Maricopa County Office of the Public Defender",
    name: "Student Opportunities",
    url: "https://www.maricopa.gov/939/Student-Opportunities",
    sourceType: "government",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200, title "Student Opportunities | Maricopa County, AZ"; page lists an "Undergraduate Externship at Maricopa County Office of the Public Defender" and says "Undergraduate externships are unpaid, but a student may earn credit". robots.txt path allowed.`,
  },
  {
    organization: "The Leadership Conference on Civil and Human Rights",
    name: "Internships",
    url: "https://civilrights.org/about/careers/internships/",
    sourceType: "nonprofit",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200, title "Internships - The Leadership Conference on Civil and Human Rights"; page describes "our internship program for undergraduates and law students". robots.txt path allowed.`,
  },
  {
    organization: "American Civil Liberties Union",
    name: "ACLU Internships job board",
    url: "https://job-boards.greenhouse.io/acluinternships",
    sourceType: "nonprofit",
    authorityLevel: 2,
    automatedAccess: "allowed",
    termsNote:
      "The ACLU's own internship postings, hosted on Greenhouse (an applicant-tracking service). Postings change often.",
    verificationFrequencyDays: 14,
    checked: `${CHECKED_ON}: HTTP 200, title "Jobs at ACLU - Internships", heading "Current openings at ACLU - Internships"; openings included postings titled as undergraduate internships (e.g. "Spring 2027 Undergraduate Intern"). Linked from aclu.org/careers. robots.txt for job-boards.greenhouse.io allows the path.`,
  },
  {
    organization: "The Legal Aid Society (New York City)",
    name: "Internships",
    url: "https://legalaidnyc.org/internships/",
    sourceType: "nonprofit",
    authorityLevel: 1,
    automatedAccess: "allowed",
    termsNote: null,
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: HTTP 200 (www. redirects to this URL), title "Internships - The Legal Aid Society"; page says it "offers rewarding unpaid internship opportunities for undergraduate and graduate students". robots.txt path allowed.`,
  },
  {
    organization: "Law School Admission Council (LSAC)",
    name: "Plus, Guided Journey (formerly PLUS — Prelaw Undergraduate Scholars)",
    url: "https://www.lsac.org/discover-law/access-and-community-law-school/plus-program",
    sourceType: "nonprofit",
    authorityLevel: 1,
    automatedAccess: "disallowed",
    termsNote:
      "Manual review only. Project rule: LSAC pages are never fetched automatically (no LSAC scraping). A reviewer reads this page in a browser.",
    verificationFrequencyDays: 30,
    checked: `${CHECKED_ON}: one manual check; the old URL /discover-law/diversity-law-school/prelaw-undergraduate-scholars-plus-programs redirected here; HTTP 200, title "Plus, Guided Journey | The Law School Admission Council". Marked disallowed for automation by project rule, not because of robots.txt.`,
  },
];

/**
 * Registry entries whose URL is not in `opportunity_sources` yet. URLs are compared by
 * `urlKey` (host without www., path without trailing slash or index page), the same rule the
 * admin form uses, so an entry an administrator saved with a slightly different URL is not
 * added a second time.
 */
export async function missingRegistryEntries(db: Database): Promise<RegistrySeed[]> {
  const existing = await db.select({ url: opportunitySources.url }).from(opportunitySources);
  const keys = new Set(existing.map((e) => urlKey(e.url)));
  return REGISTRY_SEED.filter((s) => !keys.has(urlKey(s.url)));
}

/**
 * Insert registry entries that are not there yet. Returns how many were (or, with `dryRun`,
 * would be) added. It only ever INSERTs `opportunity_sources` rows: it never updates or
 * reactivates an existing source (an administrator's edits and deactivations stand), and it
 * never creates candidates or listings or marks anything verified.
 */
export async function seedRegistry(db: Database, opts: { dryRun?: boolean } = {}): Promise<number> {
  const missing = await missingRegistryEntries(db);
  if (opts.dryRun || !missing.length) return missing.length;
  const rows = await db
    .insert(opportunitySources)
    .values(
      missing.map((s) => ({
        organization: s.organization,
        name: s.name,
        url: s.url,
        sourceType: s.sourceType,
        authorityLevel: s.authorityLevel,
        automatedAccess: s.automatedAccess,
        termsNote: s.termsNote,
        verificationFrequencyDays: s.verificationFrequencyDays,
        notes: `Seeded from the curated registry. Checked ${s.checked}`,
      })),
    )
    .onConflictDoNothing({ target: opportunitySources.url })
    .returning({ id: opportunitySources.id });
  return rows.length;
}
