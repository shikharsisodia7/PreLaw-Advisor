-- Appointment time zones (2026-12). Additive only.
--
-- advising_appointments stored instants with no zone, so both sides saw times in the site
-- default zone. time_zone records the IANA zone the student named when requesting (the zone of
-- their preferred times) and is replaced by the advisor's zone on confirm or reschedule. Pages
-- render the appointment in this zone with its label; rows without one (created before this
-- migration) fall back to NEXT_PUBLIC_DEFAULT_TIME_ZONE, and the page says so.
-- The allowed list must match TIME_ZONE_IDS in src/lib/advising/time.ts (checked by a unit test).

ALTER TABLE advising_appointments ADD COLUMN time_zone text;
--> statement-breakpoint
ALTER TABLE advising_appointments ADD CONSTRAINT advising_appointments_time_zone CHECK (
  time_zone IS NULL OR time_zone IN (
    'America/Los_Angeles', 'America/Denver', 'America/Phoenix', 'America/Chicago',
    'America/New_York', 'America/Anchorage', 'Pacific/Honolulu'));
--> statement-breakpoint
-- INSERT is granted on the whole table in 0016; UPDATE is per column.
GRANT UPDATE (time_zone) ON advising_appointments TO prelaw_app_user;
