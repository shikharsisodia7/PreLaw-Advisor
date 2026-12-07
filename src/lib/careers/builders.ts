import type { CareerSeed } from "./types";

/*
 * Shared wording for catalog entries. Requirement notes repeat only what the cited official
 * sources say (BLS Occupational Outlook Handbook, NCBE). Anything that varies is described as
 * varying, never filled in.
 */

/** BLS: "Most states and jurisdictions require lawyers to earn a Juris Doctor (J.D.) degree from an accredited law school." */
export const ATTORNEY_EDUCATION =
  "A bachelor's degree in any field, then a J.D. The Bureau of Labor Statistics notes that most states and jurisdictions require lawyers to earn the J.D. from an accredited law school.";

/** BLS (license, bar exam, CLE) + NCBE (MPRE, jurisdictions set their own rules). */
export const ATTORNEY_LICENSING =
  "Practising law requires admission to the bar of a state or other jurisdiction, usually by passing its bar examination. All but two U.S. jurisdictions (Wisconsin and Puerto Rico) also require the MPRE, an ethics examination; Connecticut and New Jersey accept a law school professional responsibility course instead. Each jurisdiction sets its own rules, and states may require continuing legal education to keep a license.";

export const MAJORS_ANY =
  "No particular major is listed here as a prerequisite. Backgrounds that build close reading, writing and argument are useful, and people arrive from every field.";

export const majors = (useful: string) =>
  `No particular major is required. ${useful} These are examples of useful preparation, not prerequisites.`;

/** NCBE: bar admission is set by each jurisdiction. */
export const NO_LAW_LICENSE =
  "No law license is required for this role. Giving legal advice to others or representing clients requires admission to the bar of a jurisdiction, and each jurisdiction sets its own rules.";

export const EMPLOYER_SET_EDUCATION =
  "No law sets an education requirement for this role; employers set their own. A bachelor's degree is shown as a typical starting point, not a rule.";

export const ILLUSTRATIVE = "Illustrative example: ";

type AttorneyInput = Omit<
  CareerSeed,
  | "pathway"
  | "educationMinimum"
  | "requiresJd"
  | "requiresLicense"
  | "educationNotes"
  | "licensingNotes"
  | "majorsNote"
  | "sources"
  | "soc"
> &
  Partial<Pick<CareerSeed, "educationNotes" | "licensingNotes" | "majorsNote" | "sources" | "soc">>;

/**
 * A role that is the practice of law: J.D. and bar admission required, and the BLS
 * "Lawyers" occupation (which BLS does not break out by practice area) as its labor figure.
 */
export function attorney(input: AttorneyInput): CareerSeed {
  return {
    pathway: "jd",
    educationMinimum: "jd",
    requiresJd: "required",
    requiresLicense: "required",
    educationNotes: ATTORNEY_EDUCATION,
    licensingNotes: ATTORNEY_LICENSING,
    majorsNote: MAJORS_ANY,
    soc: "lawyers",
    ...input,
    sources: [
      "bls_lawyers",
      "onet_lawyers",
      "ncbe_jurisdictions",
      "ncbe_mpre",
      ...(input.sources ?? []),
    ],
  };
}
