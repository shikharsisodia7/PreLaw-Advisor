-- Legal Career Explorer (2026-12). Additive only. Public reference data.
--
-- Four related but different things are kept apart:
--   * areas of law            -> practice_areas (existing): WHAT the work is about
--   * career settings         -> CAREER_SETTINGS constant (existing): WHERE someone works
--   * legal careers (this)    -> legal_careers: a ROLE or job title (e.g. "Public defender",
--                                "Compliance analyst", "Paralegal"), J.D. or not
--   * industries              -> legal_careers.industries (free labels, never ranked)
--
-- Descriptions are original writing. Wage and outlook figures live in
-- legal_career_labor_statistics with source, reference period and retrieval date, and are shown
-- only when verified; otherwise the page says "Not reported".

-- New CLI jobs (not used inside this migration batch, so adding enum values here is safe).
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'careers';
--> statement-breakpoint
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'opportunities';
--> statement-breakpoint
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'bar_jurisdictions';
--> statement-breakpoint
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'interview_questions';
--> statement-breakpoint
CREATE TABLE legal_careers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  family text NOT NULL,
  pathway text NOT NULL,
  short_description text NOT NULL,
  overview text NOT NULL,
  responsibilities text[] NOT NULL DEFAULT '{}'::text[],
  example_day text,
  employers text[] NOT NULL DEFAULT '{}'::text[],
  industries text[] NOT NULL DEFAULT '{}'::text[],
  education_minimum text NOT NULL,
  requires_jd text NOT NULL,
  requires_license text NOT NULL,
  other_degree text,
  certification text,
  experience text,
  education_notes text,
  licensing_notes text,
  majors_note text,
  law_courses text[] NOT NULL DEFAULT '{}'::text[],
  clinics text[] NOT NULL DEFAULT '{}'::text[],
  internships text[] NOT NULL DEFAULT '{}'::text[],
  skills text[] NOT NULL DEFAULT '{}'::text[],
  progression text[] NOT NULL DEFAULT '{}'::text[],
  career_settings text[] NOT NULL DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'active',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT legal_careers_family CHECK (family in ('business','technology','public','litigation','personal','industry','operations','judiciary','academic')),
  CONSTRAINT legal_careers_pathway CHECK (pathway in ('jd','jd_or_other','non_jd')),
  CONSTRAINT legal_careers_education CHECK (education_minimum in ('high_school','certificate','associate','bachelor','graduate','jd')),
  CONSTRAINT legal_careers_requires_jd CHECK (requires_jd in ('required','common','not_required')),
  CONSTRAINT legal_careers_requires_license CHECK (requires_license in ('required','sometimes','not_required')),
  CONSTRAINT legal_careers_status CHECK (status in ('active','draft','retired'))
);
--> statement-breakpoint
CREATE INDEX legal_careers_family_idx ON legal_careers (family, sort_order);
--> statement-breakpoint
CREATE INDEX legal_careers_search_idx ON legal_careers
  USING gin (to_tsvector('english', title || ' ' || short_description));
--> statement-breakpoint
CREATE TABLE legal_career_practice_areas (
  career_id uuid NOT NULL REFERENCES legal_careers(id) ON DELETE CASCADE,
  practice_area_id uuid NOT NULL REFERENCES practice_areas(id) ON DELETE CASCADE,
  PRIMARY KEY (career_id, practice_area_id)
);
--> statement-breakpoint
CREATE INDEX legal_career_practice_areas_area_idx ON legal_career_practice_areas (practice_area_id);
--> statement-breakpoint
CREATE TABLE legal_career_relationships (
  career_id uuid NOT NULL REFERENCES legal_careers(id) ON DELETE CASCADE,
  related_career_id uuid NOT NULL REFERENCES legal_careers(id) ON DELETE CASCADE,
  PRIMARY KEY (career_id, related_career_id),
  CONSTRAINT legal_career_rel_ordered CHECK (career_id < related_career_id)
);
--> statement-breakpoint
CREATE TABLE legal_career_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  career_id uuid NOT NULL REFERENCES legal_careers(id) ON DELETE CASCADE,
  organization text NOT NULL,
  title text NOT NULL,
  url text NOT NULL,
  retrieved_on date NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX legal_career_sources_uq ON legal_career_sources (career_id, url);
--> statement-breakpoint
-- Official labor-market figures (BLS / O*NET). One row per career, occupation code and
-- reference period, so a newer release never overwrites an older one.
CREATE TABLE legal_career_labor_statistics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  career_id uuid NOT NULL REFERENCES legal_careers(id) ON DELETE CASCADE,
  soc_code text NOT NULL,
  occupation_title text NOT NULL,
  reference_period text NOT NULL,
  median_annual_wage integer,
  outlook_percent numeric(5,1),
  outlook_period text,
  outlook_text text,
  typical_entry_education text,
  source_organization text NOT NULL,
  source_url text NOT NULL,
  retrieved_on date NOT NULL,
  verification_status verification_status NOT NULL DEFAULT 'unverified',
  verified_at timestamptz,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT career_labor_wage CHECK (median_annual_wage is null or median_annual_wage > 0),
  CONSTRAINT career_labor_soc CHECK (soc_code ~ '^\d{2}-\d{4}(\.\d{2})?$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX legal_career_labor_statistics_uq
  ON legal_career_labor_statistics (career_id, soc_code, reference_period);
--> statement-breakpoint
GRANT SELECT ON legal_careers, legal_career_practice_areas, legal_career_relationships,
  legal_career_sources, legal_career_labor_statistics
TO prelaw_app_user;
