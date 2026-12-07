import { CAREER_FAMILIES } from "@/db/schema/careers";
import type {
  CareerFamily,
  CareerPathway,
  EducationMinimum,
  RequiresJd,
  RequiresLicense,
} from "./types";

/** Domain labels for the Legal Career Explorer. Meaning is carried by text, never color. */

export { CAREER_FAMILIES };

export const FAMILY_LABELS: Record<CareerFamily, { label: string; description: string }> = {
  business: {
    label: "Business and commercial",
    description: "Lawyers who structure, finance and resolve disputes over business activity.",
  },
  technology: {
    label: "Technology and intellectual property",
    description: "Patents, brands, data, software and the regulation of new technology.",
  },
  public: {
    label: "Government, policy and public service",
    description: "Work for government, legislatures, the military and the public interest.",
  },
  litigation: {
    label: "Litigation, criminal law and dispute resolution",
    description: "Courtroom advocacy, criminal cases and resolving disputes outside court.",
  },
  personal: {
    label: "Individuals, families and communities",
    description: "Legal help for people with family, housing, work, health and money problems.",
  },
  industry: {
    label: "Industry and regulatory practice",
    description: "Lawyers who specialize in the rules and deals of one industry.",
  },
  operations: {
    label: "Legal operations, compliance and support",
    description: "Roles that run, support or check legal work, most without a J.D.",
  },
  judiciary: {
    label: "Courts and the judiciary",
    description: "Judges, clerks and the people who keep courts running.",
  },
  academic: {
    label: "Teaching and research",
    description: "Teaching law and studying how it works.",
  },
};

export function familyLabel(f: string): string {
  return FAMILY_LABELS[f as CareerFamily]?.label ?? f;
}

export const PATHWAYS: CareerPathway[] = ["jd", "jd_or_other", "non_jd"];

export const PATHWAY_LABELS: Record<CareerPathway, string> = {
  jd: "J.D. pathway",
  jd_or_other: "J.D. or another route",
  non_jd: "Non-J.D. pathway",
};

export const REQUIRES_JD_VALUES: RequiresJd[] = ["required", "common", "not_required"];

export const REQUIRES_JD_LABELS: Record<RequiresJd, string> = {
  required: "J.D. required",
  common: "J.D. required for some positions",
  not_required: "J.D. not required",
};

export const REQUIRES_LICENSE_VALUES: RequiresLicense[] = ["required", "sometimes", "not_required"];

export const REQUIRES_LICENSE_LABELS: Record<RequiresLicense, string> = {
  required: "Law license required",
  sometimes: "Law license for some positions",
  not_required: "No law license required",
};

/** Ordered from least to most formal education. */
export const EDUCATION_LEVELS: EducationMinimum[] = [
  "high_school",
  "certificate",
  "associate",
  "bachelor",
  "graduate",
  "jd",
];

export const EDUCATION_LABELS: Record<EducationMinimum, string> = {
  high_school: "High school diploma",
  certificate: "Postsecondary certificate",
  associate: "Associate degree",
  bachelor: "Bachelor's degree",
  graduate: "Master's or other graduate degree",
  jd: "J.D.",
};

export function educationRank(e: string): number {
  const i = EDUCATION_LEVELS.indexOf(e as EducationMinimum);
  return i < 0 ? Number.POSITIVE_INFINITY : i;
}

export const NOT_REPORTED = "Not reported by an official source";
