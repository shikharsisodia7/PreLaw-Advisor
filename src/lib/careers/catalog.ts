import { ACADEMIC_CAREERS } from "./catalog/academic";
import { BUSINESS_CAREERS } from "./catalog/business";
import { INDUSTRY_CAREERS } from "./catalog/industry";
import { JUDICIARY_CAREERS } from "./catalog/judiciary";
import { LITIGATION_CAREERS } from "./catalog/litigation";
import { OPERATIONS_CAREERS } from "./catalog/operations";
import { PERSONAL_CAREERS } from "./catalog/personal";
import { PUBLIC_CAREERS } from "./catalog/public";
import { TECHNOLOGY_CAREERS } from "./catalog/technology";
import type { CareerSeed } from "./types";

/**
 * PreLaw Advisor's catalog of legal careers (roles and job titles), J.D. and non-J.D.
 *
 * The catalog in code is the source of truth; `npm run data:careers` publishes it to the
 * database. A career is a ROLE. It is not an area of law (practice_areas: what the work is
 * about), not a career setting (CAREER_SETTINGS: where someone works) and not an industry (a
 * free label on the role). Every description is original writing.
 */
export const LEGAL_CAREERS: CareerSeed[] = [
  ...BUSINESS_CAREERS,
  ...TECHNOLOGY_CAREERS,
  ...PUBLIC_CAREERS,
  ...LITIGATION_CAREERS,
  ...PERSONAL_CAREERS,
  ...INDUSTRY_CAREERS,
  ...OPERATIONS_CAREERS,
  ...JUDICIARY_CAREERS,
  ...ACADEMIC_CAREERS,
];

export function findCareer(slug: string): CareerSeed | undefined {
  return LEGAL_CAREERS.find((c) => c.slug === slug);
}
