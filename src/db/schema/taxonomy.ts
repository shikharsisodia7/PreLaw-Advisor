import {
  type AnyPgColumn,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { authUser } from "./auth";
import { admissionsCycles } from "./admissions";
import { ingestionRuns, sourceSnapshots } from "./provenance";
import { lawSchools, programs, provenanceColumns } from "./schools";

const timestamps = () => ({
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Areas of law ────────────────────────────────────────────────────────────

/**
 * PreLaw Advisor's normalized catalog of legal practice areas. It is an original taxonomy:
 * names and summaries are written for this product from the sources recorded in
 * `practice_area_sources`. Areas overlap and no catalog is exhaustive, so nothing here is a
 * ranking and nothing implies a school is "best" for an area.
 */
export const practiceAreas = pgTable(
  "practice_areas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    shortDescription: text("short_description").notNull(),
    /** What the area covers, in one or two original paragraphs. */
    overview: text("overview"),
    typicalWork: text("typical_work")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    workSettings: text("work_settings")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    parentId: uuid("parent_id").references((): AnyPgColumn => practiceAreas.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("active"),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Shown on the homepage preview. */
    featured: integer("featured").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index("practice_areas_parent_idx").on(t.parentId),
    index("practice_areas_search_idx").using(
      "gin",
      sql`to_tsvector('english', ${t.name} || ' ' || ${t.shortDescription})`,
    ),
    check("practice_areas_status", sql`${t.status} in ('active','draft','retired')`),
    check("practice_areas_not_own_parent", sql`${t.parentId} is null or ${t.parentId} <> ${t.id}`),
  ],
);

export const practiceAreaAliases = pgTable(
  "practice_area_aliases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    practiceAreaId: uuid("practice_area_id")
      .notNull()
      .references(() => practiceAreas.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    /** Lower-cased, punctuation-free form used for lookups. Unique across the catalog. */
    normalized: text("normalized").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("practice_area_aliases_area_idx").on(t.practiceAreaId)],
);

/** Undirected "related area" pairs, stored once with area_id < related_area_id. */
export const practiceAreaRelationships = pgTable(
  "practice_area_relationships",
  {
    areaId: uuid("area_id")
      .notNull()
      .references(() => practiceAreas.id, { onDelete: "cascade" }),
    relatedAreaId: uuid("related_area_id")
      .notNull()
      .references(() => practiceAreas.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.areaId, t.relatedAreaId] }),
    check("practice_area_rel_ordered", sql`${t.areaId} < ${t.relatedAreaId}`),
  ],
);

/** The authoritative references each area's description was written from. */
export const practiceAreaSources = pgTable(
  "practice_area_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    practiceAreaId: uuid("practice_area_id")
      .notNull()
      .references(() => practiceAreas.id, { onDelete: "cascade" }),
    organization: text("organization").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    retrievedOn: date("retrieved_on").notNull(),
  },
  (t) => [uniqueIndex("practice_area_sources_uq").on(t.practiceAreaId, t.url)],
);

/**
 * Evidence that a school program belongs to an area of law. A school is connected to an area
 * ONLY through verified rows here, each of which points at a verified program from the
 * school's own site. `matchMethod = 'keyword'` rows are created as candidates and are never
 * verified without review; the `school_practice_area_evidence` view exposes verified rows.
 */
export const programPracticeAreaLinks = pgTable(
  "program_practice_area_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    programId: uuid("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    practiceAreaId: uuid("practice_area_id")
      .notNull()
      .references(() => practiceAreas.id, { onDelete: "cascade" }),
    matchMethod: text("match_method").notNull(),
    matchedTerm: text("matched_term"),
    sourceUrl: text("source_url"),
    ...provenanceColumns(),
  },
  (t) => [
    uniqueIndex("program_practice_area_links_uq").on(t.programId, t.practiceAreaId),
    index("program_practice_area_links_area_idx").on(t.practiceAreaId, t.verificationStatus),
    index("program_practice_area_links_school_idx").on(t.lawSchoolId),
    check("program_area_match_method", sql`${t.matchMethod} in ('keyword','manual')`),
  ],
);

// ── Undergraduate fields of study (NCES CIP) ────────────────────────────────

/**
 * NCES Classification of Instructional Programs. One row per code at each level: series
 * ("45"), intermediate ("45.10") and program ("45.1001"). Only codes and titles are stored.
 */
export const cipFields = pgTable(
  "cip_fields",
  {
    code: text("code").primaryKey(),
    level: smallint("level").notNull(),
    title: text("title").notNull(),
    seriesCode: text("series_code").notNull(),
    parentCode: text("parent_code").references((): AnyPgColumn => cipFields.code),
    cipVersion: text("cip_version").notNull(),
    searchText: text("search_text").notNull(),
    snapshotId: uuid("snapshot_id").references(() => sourceSnapshots.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    index("cip_fields_level_idx").on(t.level, t.seriesCode),
    index("cip_fields_parent_idx").on(t.parentCode),
    index("cip_fields_search_idx").using("gin", sql`to_tsvector('simple', ${t.searchText})`),
    check("cip_fields_level", sql`${t.level} in (2, 4, 6)`),
  ],
);

/** Everyday names for a field ("poli sci", "comp sci", "pre-med") mapped to a CIP code. */
export const cipFieldAliases = pgTable(
  "cip_field_aliases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code")
      .notNull()
      .references(() => cipFields.code, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    normalized: text("normalized").notNull(),
  },
  (t) => [
    uniqueIndex("cip_field_aliases_uq").on(t.code, t.normalized),
    index("cip_field_aliases_norm_idx").on(t.normalized),
  ],
);

// ── Applicant taxonomy selections (private, RLS) ────────────────────────────

/**
 * A major or minor on an applicant's profile. Either a CIP program, a custom name, or both
 * (a CIP match plus the applicant's own wording). `originalText` preserves what the applicant
 * typed before the normalized selector existed. Never used as an admissions predictor.
 */
export const applicantProfileMajors = pgTable(
  "applicant_profile_majors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    cipCode: text("cip_code").references(() => cipFields.code, { onDelete: "set null" }),
    customName: text("custom_name"),
    originalText: text("original_text"),
    position: integer("position").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index("applicant_profile_majors_user_idx").on(t.userId),
    check("applicant_major_kind", sql`${t.kind} in ('primary_major','additional_major','minor')`),
    check(
      "applicant_major_named",
      sql`${t.cipCode} is not null or ${t.customName} is not null or ${t.originalText} is not null`,
    ),
  ],
);

export const applicantPracticeInterests = pgTable(
  "applicant_practice_interests",
  {
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    practiceAreaId: uuid("practice_area_id")
      .notNull()
      .references(() => practiceAreas.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.practiceAreaId] })],
);

// ── Coverage states ─────────────────────────────────────────────────────────

/**
 * The resolved state of one coverage dimension for one school (and cycle, for admissions
 * dimensions). "No value" is not one state: a school that publishes no fixed deadline, a
 * page that blocks retrieval and a field nobody has checked yet are different facts.
 */
export const COVERAGE_STATES = [
  "verified_present",
  "verified_not_published",
  "verified_not_applicable",
  "verified_rolling_no_fixed_deadline",
  "verified_source_unavailable",
  "retrieval_blocked",
  "pending_review",
  "parse_failed",
  "stale",
] as const;
export type CoverageState = (typeof COVERAGE_STATES)[number];

export const schoolCoverageStates = pgTable(
  "school_coverage_states",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lawSchoolId: uuid("law_school_id")
      .notNull()
      .references(() => lawSchools.id, { onDelete: "cascade" }),
    /** Null for dimensions that are not cycle-specific. */
    cycleId: uuid("cycle_id").references(() => admissionsCycles.id),
    dimension: text("dimension").notNull(),
    state: text("state").notNull(),
    reason: text("reason").notNull(),
    sourceUrl: text("source_url"),
    snapshotId: uuid("snapshot_id").references(() => sourceSnapshots.id, { onDelete: "set null" }),
    runId: uuid("run_id").references(() => ingestionRuns.id, { onDelete: "set null" }),
    /** "ingestion:<job>" or a reviewer label. */
    determinedBy: text("determined_by").notNull(),
    determinedAt: timestamp("determined_at", { withTimezone: true }).notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("school_coverage_states_uq").on(
      t.lawSchoolId,
      sql`coalesce(${t.cycleId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      t.dimension,
    ),
    index("school_coverage_states_dim_idx").on(t.dimension, t.state),
    check(
      "school_coverage_state_value",
      sql`${t.state} in ('verified_present','verified_not_published','verified_not_applicable','verified_rolling_no_fixed_deadline','verified_source_unavailable','retrieval_blocked','pending_review','parse_failed','stale')`,
    ),
  ],
);
