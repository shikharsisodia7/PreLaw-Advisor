-- Application lifecycle (2026-12). Additive only: three statuses applicants asked to track.
-- ADD VALUE is allowed inside the migrator's transaction because nothing in this migration
-- uses the new values. Existing rows are unchanged.
ALTER TYPE application_status ADD VALUE IF NOT EXISTS 'ready_to_submit' AFTER 'in_progress';
--> statement-breakpoint
ALTER TYPE application_status ADD VALUE IF NOT EXISTS 'interview_completed' AFTER 'interview';
--> statement-breakpoint
ALTER TYPE application_status ADD VALUE IF NOT EXISTS 'deferred' AFTER 'waitlisted';
