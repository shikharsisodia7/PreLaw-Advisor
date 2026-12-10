import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { authUser } from "./auth";
import type { ActivityCategory } from "@/lib/activities/categories";

/**
 * The applicant's own activities and experience (0029): legal internships, jobs, research,
 * leadership, volunteer work. Private, owner-only under RLS; never shared with an advisor
 * (it is not a sharing category). Everything here is student-entered.
 */
export const applicantActivities = pgTable(
  "applicant_activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    category: text("category").$type<ActivityCategory>().notNull(),
    title: text("title").notNull(),
    organization: text("organization"),
    location: text("location"),
    description: text("description"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    isCurrent: boolean("is_current").notNull().default(false),
    hoursPerWeek: numeric("hours_per_week", { precision: 5, scale: 1 }),
    weeksPerYear: integer("weeks_per_year"),
    includeOnResume: boolean("include_on_resume").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("applicant_activities_user_idx").on(t.userId, t.sortOrder)],
);
