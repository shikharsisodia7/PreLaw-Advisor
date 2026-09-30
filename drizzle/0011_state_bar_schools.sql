-- How a state bar classifies law schools outside the ABA list (California's own directory).
-- Additive only: no existing column or row is changed.
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'state_bar_schools';
--> statement-breakpoint
CREATE TABLE state_bar_schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jurisdiction text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  -- Text the directory prints next to the name, such as "(A branch campus of Monterey College of Law)".
  branch_note text,
  -- Footnote text the directory attaches to the name with * or **, quoted as published.
  marker_note text,
  address text,
  city text,
  website_url text,
  world_school_id uuid REFERENCES world_law_schools(id) ON DELETE SET NULL,
  source_url text NOT NULL,
  retrieved_at timestamptz NOT NULL,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  -- A school that leaves the directory later is kept; this date shows when it was last listed.
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  run_id uuid REFERENCES ingestion_runs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT state_bar_schools_category CHECK (category in ('jointly_accredited','state_accredited','unaccredited_correspondence','unaccredited_distance','unaccredited_fixed_facility')),
  CONSTRAINT state_bar_schools_uq UNIQUE (jurisdiction, name)
);
--> statement-breakpoint
CREATE INDEX state_bar_schools_world_idx ON state_bar_schools (world_school_id);
--> statement-breakpoint
GRANT SELECT ON state_bar_schools TO prelaw_app_user;
