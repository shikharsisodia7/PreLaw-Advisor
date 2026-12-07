import { sql } from "drizzle-orm";
import {
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { verificationStatus } from "./enums";
import { practiceAreas } from "./taxonomy";

/*
 * Legal Career Explorer catalog (public, drizzle/0014_legal_careers.sql). A career is a role or
 * job title. It is not an area of law (practice_areas) and not a setting (CAREER_SETTINGS).
 */

export const CAREER_FAMILIES = [
  "business",
  "technology",
  "public",
  "litigation",
  "personal",
  "industry",
  "operations",
  "judiciary",
  "academic",
] as const;
export type CareerFamily = (typeof CAREER_FAMILIES)[number];
export type CareerPathway = "jd" | "jd_or_other" | "non_jd";
export type EducationMinimum =
  "high_school" | "certificate" | "associate" | "bachelor" | "graduate" | "jd";
export type RequiresJd = "required" | "common" | "not_required";
export type RequiresLicense = "required" | "sometimes" | "not_required";

const arr = (name: string) =>
  text(name)
    .array()
    .notNull()
    .default(sql`'{}'::text[]`);

export const legalCareers = pgTable(
  "legal_careers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    family: text("family").$type<CareerFamily>().notNull(),
    pathway: text("pathway").$type<CareerPathway>().notNull(),
    shortDescription: text("short_description").notNull(),
    overview: text("overview").notNull(),
    responsibilities: arr("responsibilities"),
    /** Illustrative and original; labeled as such in the UI. */
    exampleDay: text("example_day"),
    employers: arr("employers"),
    industries: arr("industries"),
    educationMinimum: text("education_minimum").$type<EducationMinimum>().notNull(),
    requiresJd: text("requires_jd").$type<RequiresJd>().notNull(),
    requiresLicense: text("requires_license").$type<RequiresLicense>().notNull(),
    otherDegree: text("other_degree"),
    certification: text("certification"),
    experience: text("experience"),
    educationNotes: text("education_notes"),
    licensingNotes: text("licensing_notes"),
    majorsNote: text("majors_note"),
    lawCourses: arr("law_courses"),
    clinics: arr("clinics"),
    internships: arr("internships"),
    skills: arr("skills"),
    progression: arr("progression"),
    /** Keys from CAREER_SETTINGS (src/lib/taxonomy/career-settings.ts). */
    careerSettings: arr("career_settings"),
    status: text("status").$type<"active" | "draft" | "retired">().notNull().default("active"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("legal_careers_family_idx").on(t.family, t.sortOrder)],
);

export const legalCareerPracticeAreas = pgTable(
  "legal_career_practice_areas",
  {
    careerId: uuid("career_id")
      .notNull()
      .references(() => legalCareers.id, { onDelete: "cascade" }),
    practiceAreaId: uuid("practice_area_id")
      .notNull()
      .references(() => practiceAreas.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.careerId, t.practiceAreaId] }),
    index("legal_career_practice_areas_area_idx").on(t.practiceAreaId),
  ],
);

/** Undirected pairs, stored once with career_id < related_career_id. */
export const legalCareerRelationships = pgTable(
  "legal_career_relationships",
  {
    careerId: uuid("career_id")
      .notNull()
      .references(() => legalCareers.id, { onDelete: "cascade" }),
    relatedCareerId: uuid("related_career_id")
      .notNull()
      .references(() => legalCareers.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.careerId, t.relatedCareerId] })],
);

export const legalCareerSources = pgTable(
  "legal_career_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    careerId: uuid("career_id")
      .notNull()
      .references(() => legalCareers.id, { onDelete: "cascade" }),
    organization: text("organization").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    retrievedOn: date("retrieved_on").notNull(),
  },
  (t) => [uniqueIndex("legal_career_sources_uq").on(t.careerId, t.url)],
);

export const legalCareerLaborStatistics = pgTable(
  "legal_career_labor_statistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    careerId: uuid("career_id")
      .notNull()
      .references(() => legalCareers.id, { onDelete: "cascade" }),
    socCode: text("soc_code").notNull(),
    occupationTitle: text("occupation_title").notNull(),
    /** e.g. "May 2024" for wages; the projection decade goes in outlookPeriod. */
    referencePeriod: text("reference_period").notNull(),
    medianAnnualWage: integer("median_annual_wage"),
    outlookPercent: numeric("outlook_percent", { precision: 5, scale: 1, mode: "number" }),
    outlookPeriod: text("outlook_period"),
    outlookText: text("outlook_text"),
    typicalEntryEducation: text("typical_entry_education"),
    sourceOrganization: text("source_organization").notNull(),
    sourceUrl: text("source_url").notNull(),
    retrievedOn: date("retrieved_on").notNull(),
    verificationStatus: verificationStatus("verification_status").notNull().default("unverified"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("legal_career_labor_statistics_uq").on(t.careerId, t.socCode, t.referencePeriod),
  ],
);
