import {
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUser } from "./auth";
import { ingestionRuns } from "./provenance";
import type {
  OrganizationType,
  ResourceAudience,
  ResourceCategory,
  ResourceType,
  ResourceVerification,
} from "@/lib/resources/labels";
import type { LinkStatus } from "@/lib/resources/link-status";

/*
 * Resource Library (drizzle/0032_resource_library.sql). `library_resources` is public reference
 * data loaded from the versioned seed (src/lib/resources/seed.ts); `saved_resources` is private.
 * Advisor-published resources live separately in `advising_resources` (0016).
 */

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const libraryResources = pgTable(
  "library_resources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    organization: text("organization").notNull(),
    organizationType: text("organization_type").$type<OrganizationType>().notNull(),
    description: text("description").notNull(),
    categories: text("categories").array().$type<ResourceCategory[]>().notNull(),
    audience: text("audience").$type<ResourceAudience>().notNull(),
    resourceType: text("resource_type").$type<ResourceType>().notNull(),
    sourceUrl: text("source_url").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    verificationStatus: text("verification_status").$type<ResourceVerification>().notNull(),
    /** Date-only: the day a person (or the delegated reviewer) checked the page. */
    lastVerifiedOn: date("last_verified_on"),
    verificationNote: text("verification_note"),
    linkStatus: text("link_status").$type<LinkStatus>().notNull().default("not_checked"),
    linkCheckedAt: ts("link_checked_at"),
    linkCheckNote: text("link_check_note"),
    status: text("status").$type<"active" | "retired">().notNull().default("active"),
    retiredAt: ts("retired_at"),
    retiredBy: text("retired_by").references(() => authUser.id, { onDelete: "set null" }),
    retiredReason: text("retired_reason"),
    seedVersion: text("seed_version"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("library_resources_slug_uq").on(t.slug),
    index("library_resources_status_idx").on(t.status, t.sortOrder),
  ],
);

/** Append-only history of link checks (administrators only). */
export const libraryResourceChecks = pgTable(
  "library_resource_checks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    resourceId: uuid("resource_id")
      .notNull()
      .references(() => libraryResources.id, { onDelete: "cascade" }),
    runId: uuid("run_id").references(() => ingestionRuns.id, { onDelete: "set null" }),
    checkedAt: ts("checked_at").notNull().defaultNow(),
    url: text("url").notNull(),
    linkStatus: text("link_status").$type<Exclude<LinkStatus, "not_checked">>().notNull(),
    httpStatus: integer("http_status"),
    finalUrl: text("final_url"),
    pageTitle: text("page_title"),
    message: text("message"),
  },
  (t) => [index("library_resource_checks_resource_idx").on(t.resourceId, t.checkedAt)],
);

/** Private bookmarks (owner-only RLS). */
export const savedResources = pgTable(
  "saved_resources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    resourceId: uuid("resource_id")
      .notNull()
      .references(() => libraryResources.id, { onDelete: "cascade" }),
    note: text("note"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("saved_resources_uq").on(t.userId, t.resourceId)],
);
