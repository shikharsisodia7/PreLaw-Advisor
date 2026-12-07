import type {
  CareerFamily,
  CareerPathway,
  EducationMinimum,
  RequiresJd,
  RequiresLicense,
} from "@/db/schema/careers";
import type { CareerSettingKey } from "@/lib/taxonomy/career-settings";
import type { CareerSourceKey } from "./sources";
import type { SocKey } from "./labor";

export type { CareerFamily, CareerPathway, EducationMinimum, RequiresJd, RequiresLicense };

/**
 * One legal career (a ROLE or job title) in PreLaw Advisor's catalog. Every sentence is
 * original writing. Requirement fields describe the role in general terms; anything that
 * varies by state or employer says so in the notes rather than being stated as a rule.
 *
 * `requiresLicense` is about a LAW LICENSE (bar admission). Other credentials, such as USPTO
 * registration or a court reporting certificate, go in `certification`.
 */
export type CareerSeed = {
  slug: string;
  title: string;
  family: CareerFamily;
  pathway: CareerPathway;
  /** Other names for the same role. Used for search only. */
  aliases?: string[];
  /** One line, at most 140 characters. */
  short: string;
  overview: string;
  responsibilities: string[];
  /** Illustrative and generic. The UI labels it as an illustration. */
  exampleDay: string;
  employers: string[];
  /** Free labels, never ranked. */
  industries: string[];
  educationMinimum: EducationMinimum;
  requiresJd: RequiresJd;
  requiresLicense: RequiresLicense;
  otherDegree?: string;
  certification?: string;
  experience?: string;
  educationNotes: string;
  licensingNotes: string;
  /** Useful backgrounds, never a "required major". */
  majorsNote: string;
  lawCourses: string[];
  clinics: string[];
  internships: string[];
  skills: string[];
  progression: string[];
  settings: CareerSettingKey[];
  /** Slugs of related careers. Stored once per pair. */
  related: string[];
  /** Slugs from PRACTICE_AREAS. */
  areas: string[];
  sources: CareerSourceKey[];
  /** Official occupation whose figures genuinely correspond to this role, when one exists. */
  soc?: SocKey;
  /** Extra caveat shown with the labor figures for this role. */
  laborNote?: string;
};
