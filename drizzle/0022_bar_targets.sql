-- Bar planning: let a student keep the jurisdictions they are considering.
-- Additive only. Values are NCBE jurisdiction codes validated by the app against
-- src/lib/bar/catalog.ts; the check only bounds the list size.
ALTER TABLE applicant_profiles
  ADD COLUMN IF NOT EXISTS bar_target_jurisdictions text[] NOT NULL DEFAULT '{}'::text[];
--> statement-breakpoint
ALTER TABLE applicant_profiles
  DROP CONSTRAINT IF EXISTS applicant_profiles_bar_targets_size;
--> statement-breakpoint
ALTER TABLE applicant_profiles
  ADD CONSTRAINT applicant_profiles_bar_targets_size
  CHECK (cardinality(bar_target_jurisdictions) <= 12);
