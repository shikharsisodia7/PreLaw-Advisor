-- Student portal gaps (2026-12). Additive only; no existing row is changed.
--
-- 1. admissions_decisions.second_deposit_paid / second_deposit_paid_on: the second seat deposit
--    gets the same paid flag and paid date as the first. Existing rows default to not paid. The
--    table's owner-only policy (0001) and the advisor share policy (0016) already cover the new
--    columns; the table already has its grant to prelaw_app_user.
-- 2. advising_appointments.preferred_date: the day a student asks for when requesting an
--    appointment. It is the student's request, not a booking: the calendar shows it as an
--    unconfirmed appointment until the advisor confirms a time. Kept after confirmation as a
--    record of what was asked. INSERT is granted on the whole table in 0016 and students never
--    update a request, so no column grant is needed.
-- No grant to prelaw_ingest: both tables hold private data.
ALTER TABLE admissions_decisions ADD COLUMN IF NOT EXISTS second_deposit_paid boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE admissions_decisions ADD COLUMN IF NOT EXISTS second_deposit_paid_on date;
--> statement-breakpoint
ALTER TABLE advising_appointments ADD COLUMN IF NOT EXISTS preferred_date date;
