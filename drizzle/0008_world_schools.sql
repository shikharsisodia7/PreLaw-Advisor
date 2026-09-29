-- World law schools: a directory of law schools outside (and including) the ABA universe, taken
-- from Wikidata (CC0) with the school's own website, plus admissions facts recorded only from the
-- school's own pages. Additive only: no existing column or row is changed.
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'world_schools';
--> statement-breakpoint
CREATE TABLE world_law_schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wikidata_id text NOT NULL UNIQUE,
  name text NOT NULL,
  country_code text,
  country_name text NOT NULL,
  city text,
  website_url text,
  inception_year smallint,
  parent_name text,
  latitude double precision,
  longitude double precision,
  -- Set when the entry is a school on the ABA list, so both pages can point at each other.
  matched_law_school_id uuid REFERENCES law_schools(id) ON DELETE SET NULL,
  source_url text NOT NULL,
  source_license text NOT NULL DEFAULT 'CC0-1.0',
  retrieved_at timestamptz NOT NULL,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  -- A school that later disappears from the source is kept; this date shows when it was last seen.
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  run_id uuid REFERENCES ingestion_runs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT world_law_schools_wikidata_id CHECK (wikidata_id ~ '^Q[0-9]+$')
);
--> statement-breakpoint
CREATE INDEX world_law_schools_country_idx ON world_law_schools (country_name, name);
--> statement-breakpoint
CREATE INDEX world_law_schools_matched_idx ON world_law_schools (matched_law_school_id);
--> statement-breakpoint
CREATE TABLE world_school_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  world_school_id uuid NOT NULL REFERENCES world_law_schools(id) ON DELETE CASCADE,
  fact_key text NOT NULL,
  value text NOT NULL,
  -- The sentence on the school's page that states the value, quoted as published.
  evidence text NOT NULL,
  source_url text NOT NULL,
  retrieved_at timestamptz NOT NULL,
  reviewed_by text NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT world_school_facts_key CHECK (fact_key in ('entry_qualification','admission_test','language_requirement','recommendation_letters','application_deadline','application_fee','degree_awarded','programme_length','application_route')),
  CONSTRAINT world_school_facts_uq UNIQUE (world_school_id, fact_key)
);
--> statement-breakpoint
GRANT SELECT ON world_law_schools, world_school_facts TO prelaw_app_user;
