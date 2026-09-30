import {
  doublePrecision,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { ingestionRuns } from "./provenance";
import { lawSchools } from "./schools";

/**
 * Law schools listed worldwide, taken from Wikidata (CC0). A row says only that the school exists
 * and where; nothing about admission is stored here. A school that leaves the source later is
 * kept, and `lastSeenAt` records when it was last present.
 */
export const worldLawSchools = pgTable(
  "world_law_schools",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    wikidataId: text("wikidata_id").notNull().unique(),
    name: text("name").notNull(),
    countryCode: text("country_code"),
    countryName: text("country_name").notNull(),
    city: text("city"),
    websiteUrl: text("website_url"),
    inceptionYear: smallint("inception_year"),
    dissolvedYear: smallint("dissolved_year"),
    parentName: text("parent_name"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    matchedLawSchoolId: uuid("matched_law_school_id").references(() => lawSchools.id, {
      onDelete: "set null",
    }),
    sourceUrl: text("source_url").notNull(),
    sourceLicense: text("source_license").notNull().default("CC0-1.0"),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    runId: uuid("run_id").references(() => ingestionRuns.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("world_law_schools_country_idx").on(t.countryName, t.name),
    index("world_law_schools_matched_idx").on(t.matchedLawSchoolId),
  ],
);

export const WORLD_FACT_KEYS = [
  "entry_qualification",
  "admission_test",
  "language_requirement",
  "recommendation_letters",
  "application_deadline",
  "application_fee",
  "degree_awarded",
  "programme_length",
  "application_route",
] as const;
export type WorldFactKey = (typeof WORLD_FACT_KEYS)[number];

/** An admissions fact read from the school's own page, with the sentence that states it. */
export const worldSchoolFacts = pgTable(
  "world_school_facts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    worldSchoolId: uuid("world_school_id")
      .notNull()
      .references(() => worldLawSchools.id, { onDelete: "cascade" }),
    factKey: text("fact_key").$type<WorldFactKey>().notNull(),
    value: text("value").notNull(),
    evidence: text("evidence").notNull(),
    sourceUrl: text("source_url").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    reviewedBy: text("reviewed_by").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("world_school_facts_uq").on(t.worldSchoolId, t.factKey)],
);

export const STATE_BAR_CATEGORIES = [
  "jointly_accredited",
  "state_accredited",
  "unaccredited_correspondence",
  "unaccredited_distance",
  "unaccredited_fixed_facility",
] as const;
export type StateBarCategory = (typeof STATE_BAR_CATEGORIES)[number];

/**
 * How a state bar classifies a law school outside the ABA list, exactly as its own directory
 * groups it (currently the State Bar of California). Nothing here is inferred.
 */
export const stateBarSchools = pgTable(
  "state_bar_schools",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jurisdiction: text("jurisdiction").notNull(),
    name: text("name").notNull(),
    category: text("category").$type<StateBarCategory>().notNull(),
    branchNote: text("branch_note"),
    markerNote: text("marker_note"),
    address: text("address"),
    city: text("city"),
    websiteUrl: text("website_url"),
    worldSchoolId: uuid("world_school_id").references(() => worldLawSchools.id, {
      onDelete: "set null",
    }),
    sourceUrl: text("source_url").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    runId: uuid("run_id").references(() => ingestionRuns.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("state_bar_schools_uq").on(t.jurisdiction, t.name),
    index("state_bar_schools_world_idx").on(t.worldSchoolId),
  ],
);
