import {
  boolean,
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

/*
 * Human Prelaw Advisor Center (drizzle/0016_advising.sql). Distinct from the AI advisor.
 * Advisors read a student's records only through Postgres policies that require an active
 * relationship and an unrevoked grant (app_has_share). Never read student data for an advisor
 * with the owner connection.
 */

export const ADVISOR_ROLES = ["peer_advisor", "faculty_advisor", "faculty_administrator"] as const;
export type AdvisorRole = (typeof ADVISOR_ROLES)[number];

export const SHARE_SCOPES = [
  "profile",
  "lsat",
  "saved_schools",
  "applications",
  "deadlines",
  "progress",
  "essay",
  "document",
] as const;
export type ShareScope = (typeof SHARE_SCOPES)[number];
/** Scopes granted as a whole (the others name one item). */
export const WHOLE_SCOPES = [
  "profile",
  "lsat",
  "saved_schools",
  "applications",
  "deadlines",
  "progress",
] as const satisfies readonly ShareScope[];

export type RelationshipStatus = "pending" | "active" | "declined" | "ended";
export type AppointmentStatus = "requested" | "confirmed" | "declined" | "cancelled" | "completed";
export type AppointmentMode = "in_person" | "video" | "phone";
export type EventKind =
  "workshop" | "info_session" | "recruitment" | "panel" | "office_hours" | "other";
export type Audience = "public" | "my_students";
export type InvitationStatus = "pending" | "accepted" | "declined" | "withdrawn" | "expired";

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const advisorProfiles = pgTable("advisor_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => authUser.id, { onDelete: "cascade" }),
  role: text("role").$type<AdvisorRole>().notNull(),
  displayName: text("display_name").notNull(),
  title: text("title"),
  institution: text("institution"),
  bio: text("bio"),
  contactEmail: text("contact_email"),
  acceptingStudents: boolean("accepting_students").notNull().default(true),
  listedInDirectory: boolean("listed_in_directory").notNull().default(false),
  /** Shared by the advisor so a student can connect. Never shown in the directory. */
  inviteCode: text("invite_code").notNull().unique(),
  status: text("status").$type<"active" | "inactive">().notNull().default("active"),
  grantedBy: text("granted_by").references(() => authUser.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const advisingRelationships = pgTable(
  "advising_relationships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: text("student_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    advisorId: text("advisor_id")
      .notNull()
      .references(() => advisorProfiles.userId, { onDelete: "cascade" }),
    status: text("status").$type<RelationshipStatus>().notNull().default("pending"),
    requestedBy: text("requested_by").$type<"student" | "advisor">().notNull().default("student"),
    message: text("message"),
    respondedAt: ts("responded_at"),
    endedAt: ts("ended_at"),
    endedBy: text("ended_by").references(() => authUser.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("advising_relationships_advisor_idx").on(t.advisorId, t.status)],
);

/**
 * Advisor-initiated invitations, addressed to an email (drizzle/0024_advising_invitations.sql).
 * prelaw_app_user has no privileges on it (0027): advisors create, list (masked status) and
 * withdraw through SECURITY DEFINER functions, so nothing they see depends on whether an account
 * uses the address, and a student sees, accepts or declines only with the one-time link token,
 * and only when the invitation is addressed to their account email.
 */
export const advisingInvitations = pgTable(
  "advising_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    advisorId: text("advisor_id")
      .notNull()
      .references(() => advisorProfiles.userId, { onDelete: "cascade" }),
    email: text("email").notNull(),
    message: text("message"),
    status: text("status").$type<InvitationStatus>().notNull().default("pending"),
    createdAt: ts("created_at").notNull().defaultNow(),
    expiresAt: ts("expires_at").notNull(),
    respondedAt: ts("responded_at"),
    relationshipId: uuid("relationship_id").references(() => advisingRelationships.id, {
      onDelete: "set null",
    }),
    /** SHA-256 hex of the one-time link token (0027). The token itself is never stored. */
    tokenHash: text("token_hash"),
  },
  (t) => [index("advising_invitations_advisor_idx").on(t.advisorId, t.createdAt)],
);

export const advisorSharingGrants = pgTable("advisor_sharing_grants", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: text("student_id")
    .notNull()
    .references(() => authUser.id, { onDelete: "cascade" }),
  advisorId: text("advisor_id")
    .notNull()
    .references(() => advisorProfiles.userId, { onDelete: "cascade" }),
  scope: text("scope").$type<ShareScope>().notNull(),
  /** The essay or document id for item scopes; null for whole scopes. */
  itemId: uuid("item_id"),
  grantedAt: ts("granted_at").notNull().defaultNow(),
  revokedAt: ts("revoked_at"),
  revokedBy: text("revoked_by").references(() => authUser.id, { onDelete: "set null" }),
});

/** Written only by a database trigger; append-only. */
export const advisorSharingEvents = pgTable(
  "advisor_sharing_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    grantId: uuid("grant_id")
      .notNull()
      .references(() => advisorSharingGrants.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    advisorId: text("advisor_id").notNull(),
    scope: text("scope").$type<ShareScope>().notNull(),
    itemId: uuid("item_id"),
    event: text("event").$type<"granted" | "revoked">().notNull(),
    actorId: text("actor_id"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("advisor_sharing_events_student_idx").on(t.studentId, t.createdAt)],
);

export const advisingAppointments = pgTable(
  "advising_appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: text("student_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    advisorId: text("advisor_id")
      .notNull()
      .references(() => advisorProfiles.userId, { onDelete: "cascade" }),
    topic: text("topic").notNull(),
    studentNote: text("student_note"),
    preferredTimes: text("preferred_times"),
    /**
     * The day the student asked for (drizzle/0041_portal_gaps.sql). A request, not a booking:
     * the calendar shows it as unconfirmed until the advisor confirms a time. Date-only.
     */
    preferredDate: date("preferred_date"),
    mode: text("mode").$type<AppointmentMode>().notNull().default("video"),
    status: text("status").$type<AppointmentStatus>().notNull().default("requested"),
    scheduledStart: ts("scheduled_start"),
    scheduledEnd: ts("scheduled_end"),
    location: text("location"),
    advisorResponse: text("advisor_response"),
    /**
     * IANA zone the appointment is shown in (drizzle/0025_appointment_time_zone.sql): the
     * student's zone when requested, the advisor's once confirmed. Null on older rows, which
     * fall back to the site default zone.
     */
    timeZone: text("time_zone"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("advising_appointments_advisor_idx").on(t.advisorId, t.status, t.scheduledStart),
    index("advising_appointments_student_idx").on(t.studentId, t.createdAt),
  ],
);

export const advisingNotes = pgTable(
  "advising_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    advisorId: text("advisor_id")
      .notNull()
      .references(() => advisorProfiles.userId, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    visibility: text("visibility")
      .$type<"advisor_only" | "shared_with_student">()
      .notNull()
      .default("advisor_only"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("advising_notes_idx").on(t.advisorId, t.studentId, t.createdAt)],
);

export const advisingEvents = pgTable(
  "advising_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdBy: text("created_by")
      .notNull()
      .references(() => advisorProfiles.userId, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    kind: text("kind").$type<EventKind>().notNull().default("workshop"),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at"),
    timeZone: text("time_zone").notNull().default("America/Los_Angeles"),
    location: text("location"),
    virtualUrl: text("virtual_url"),
    capacity: integer("capacity"),
    audience: text("audience").$type<Audience>().notNull().default("my_students"),
    status: text("status").$type<"draft" | "published" | "cancelled">().notNull().default("draft"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("advising_events_upcoming_idx").on(t.status, t.startsAt)],
);

export const advisingEventRegistrations = pgTable(
  "advising_event_registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => advisingEvents.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    status: text("status")
      .$type<"registered" | "cancelled" | "attended">()
      .notNull()
      .default("registered"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("advising_event_registrations_uq").on(t.eventId, t.userId)],
);

export const advisingResources = pgTable(
  "advising_resources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdBy: text("created_by")
      .notNull()
      .references(() => advisorProfiles.userId, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    url: text("url"),
    kind: text("kind")
      .$type<"guide" | "worksheet" | "link" | "video" | "template" | "other">()
      .notNull()
      .default("link"),
    audience: text("audience").$type<Audience>().notNull().default("my_students"),
    published: boolean("published").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("advising_resources_idx").on(t.createdBy, t.published)],
);
