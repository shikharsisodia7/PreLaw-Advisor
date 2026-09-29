-- Taxonomy: areas of law, program types, undergraduate fields (NCES CIP), applicant
-- selections and coverage states. Additive only: no existing column or row is dropped.
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'majors';
--> statement-breakpoint
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'practice_areas';
--> statement-breakpoint
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'programs';
--> statement-breakpoint
CREATE TABLE program_types (
  key text PRIMARY KEY,
  name text NOT NULL,
  plural_name text NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  aba_relationship text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT program_types_category CHECK (category in ('jd_format','post_jd','non_jd_masters','certificate','joint_degree','curricular','experiential','center','cocurricular','other'))
);
--> statement-breakpoint
-- Keys of the former program_kind enum, so existing program rows keep a valid type. Names and
-- descriptions are maintained by the taxonomy seed (npm run data:practice-areas).
INSERT INTO program_types (key, name, plural_name, category, description, sort_order) VALUES
  ('jd_full_time', 'Full-time J.D.', 'Full-time J.D. programs', 'jd_format', 'Juris Doctor studied full time.', 10),
  ('jd_part_time', 'Part-time J.D.', 'Part-time J.D. programs', 'jd_format', 'Juris Doctor studied part time.', 20),
  ('jd_hybrid', 'Hybrid J.D.', 'Hybrid J.D. programs', 'jd_format', 'Juris Doctor combining on-campus and distance instruction.', 40),
  ('joint_degree', 'Joint degree', 'Joint and dual degrees', 'joint_degree', 'A J.D. pursued together with another degree.', 100),
  ('certificate', 'Certificate', 'Certificates', 'certificate', 'A credential awarded for a defined set of courses.', 110),
  ('concentration', 'Concentration', 'Concentrations', 'curricular', 'A defined course of study within the J.D.', 120),
  ('clinic', 'Clinic', 'Clinics', 'experiential', 'Supervised practice for academic credit.', 200),
  ('externship', 'Externship', 'Externships', 'experiential', 'Field placement for academic credit.', 210),
  ('journal', 'Journal', 'Journals', 'cocurricular', 'A student-edited legal publication.', 300),
  ('moot_court', 'Moot court', 'Moot court and advocacy', 'cocurricular', 'Appellate or trial advocacy competition programs.', 310),
  ('study_abroad', 'Study abroad', 'Study abroad', 'curricular', 'Study at a partner institution outside the United States.', 320),
  ('other', 'Other program', 'Other programs', 'other', 'A structured offering that fits no other type.', 900)
ON CONFLICT (key) DO NOTHING;
--> statement-breakpoint
DROP INDEX IF EXISTS programs_uq;
--> statement-breakpoint
DROP INDEX IF EXISTS programs_kind_idx;
--> statement-breakpoint
ALTER TABLE programs ALTER COLUMN kind TYPE text USING kind::text;
--> statement-breakpoint
DROP TYPE IF EXISTS program_kind;
--> statement-breakpoint
ALTER TABLE programs
  ADD CONSTRAINT programs_kind_program_types_key_fk FOREIGN KEY (kind) REFERENCES program_types(key),
  ADD COLUMN degree_pairing text,
  ADD COLUMN source_url text,
  ADD COLUMN evidence_excerpt text,
  ADD COLUMN status text NOT NULL DEFAULT 'active',
  ADD COLUMN first_seen_at timestamptz,
  ADD COLUMN last_seen_at timestamptz,
  ADD COLUMN removed_at timestamptz,
  ADD CONSTRAINT programs_status CHECK (status in ('active','removed'));
--> statement-breakpoint
CREATE UNIQUE INDEX programs_uq ON programs (law_school_id, kind, name);
--> statement-breakpoint
CREATE INDEX programs_kind_idx ON programs (kind);
--> statement-breakpoint
CREATE INDEX programs_pairing_idx ON programs (degree_pairing);
--> statement-breakpoint
CREATE TABLE practice_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  short_description text NOT NULL,
  overview text,
  typical_work text[] NOT NULL DEFAULT '{}'::text[],
  work_settings text[] NOT NULL DEFAULT '{}'::text[],
  parent_id uuid REFERENCES practice_areas(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active',
  sort_order integer NOT NULL DEFAULT 0,
  featured integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT practice_areas_status CHECK (status in ('active','draft','retired')),
  CONSTRAINT practice_areas_not_own_parent CHECK (parent_id is null or parent_id <> id)
);
--> statement-breakpoint
CREATE INDEX practice_areas_parent_idx ON practice_areas (parent_id);
--> statement-breakpoint
CREATE INDEX practice_areas_search_idx ON practice_areas USING gin (to_tsvector('english', name || ' ' || short_description));
--> statement-breakpoint
CREATE TABLE practice_area_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_area_id uuid NOT NULL REFERENCES practice_areas(id) ON DELETE CASCADE,
  alias text NOT NULL,
  normalized text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX practice_area_aliases_area_idx ON practice_area_aliases (practice_area_id);
--> statement-breakpoint
CREATE TABLE practice_area_relationships (
  area_id uuid NOT NULL REFERENCES practice_areas(id) ON DELETE CASCADE,
  related_area_id uuid NOT NULL REFERENCES practice_areas(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (area_id, related_area_id),
  CONSTRAINT practice_area_rel_ordered CHECK (area_id < related_area_id)
);
--> statement-breakpoint
CREATE TABLE practice_area_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_area_id uuid NOT NULL REFERENCES practice_areas(id) ON DELETE CASCADE,
  organization text NOT NULL,
  title text NOT NULL,
  url text NOT NULL,
  retrieved_on date NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX practice_area_sources_uq ON practice_area_sources (practice_area_id, url);
--> statement-breakpoint
CREATE TABLE program_practice_area_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  law_school_id uuid NOT NULL REFERENCES law_schools(id) ON DELETE CASCADE,
  practice_area_id uuid NOT NULL REFERENCES practice_areas(id) ON DELETE CASCADE,
  match_method text NOT NULL,
  matched_term text,
  source_url text,
  snapshot_id uuid REFERENCES source_snapshots(id) ON DELETE RESTRICT,
  verification_status verification_status NOT NULL DEFAULT 'unverified',
  verified_at timestamptz,
  parser_version text,
  confidence real,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT program_area_match_method CHECK (match_method in ('keyword','manual'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX program_practice_area_links_uq ON program_practice_area_links (program_id, practice_area_id);
--> statement-breakpoint
CREATE INDEX program_practice_area_links_area_idx ON program_practice_area_links (practice_area_id, verification_status);
--> statement-breakpoint
CREATE INDEX program_practice_area_links_school_idx ON program_practice_area_links (law_school_id);
--> statement-breakpoint
CREATE TABLE cip_fields (
  code text PRIMARY KEY,
  level smallint NOT NULL,
  title text NOT NULL,
  series_code text NOT NULL,
  parent_code text REFERENCES cip_fields(code),
  cip_version text NOT NULL,
  search_text text NOT NULL,
  snapshot_id uuid REFERENCES source_snapshots(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cip_fields_level CHECK (level in (2, 4, 6))
);
--> statement-breakpoint
CREATE INDEX cip_fields_level_idx ON cip_fields (level, series_code);
--> statement-breakpoint
CREATE INDEX cip_fields_parent_idx ON cip_fields (parent_code);
--> statement-breakpoint
CREATE INDEX cip_fields_search_idx ON cip_fields USING gin (to_tsvector('simple', search_text));
--> statement-breakpoint
CREATE TABLE cip_field_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL REFERENCES cip_fields(code) ON DELETE CASCADE,
  alias text NOT NULL,
  normalized text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX cip_field_aliases_uq ON cip_field_aliases (code, normalized);
--> statement-breakpoint
CREATE INDEX cip_field_aliases_norm_idx ON cip_field_aliases (normalized);
--> statement-breakpoint
CREATE TABLE applicant_profile_majors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  kind text NOT NULL,
  cip_code text REFERENCES cip_fields(code) ON DELETE SET NULL,
  custom_name text,
  original_text text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT applicant_major_kind CHECK (kind in ('primary_major','additional_major','minor')),
  CONSTRAINT applicant_major_named CHECK (cip_code is not null or custom_name is not null or original_text is not null)
);
--> statement-breakpoint
CREATE INDEX applicant_profile_majors_user_idx ON applicant_profile_majors (user_id);
--> statement-breakpoint
CREATE TABLE applicant_practice_interests (
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  practice_area_id uuid NOT NULL REFERENCES practice_areas(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, practice_area_id)
);
--> statement-breakpoint
ALTER TABLE applicant_profiles
  ADD COLUMN career_settings text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN format_preferences text[] NOT NULL DEFAULT '{}'::text[];
--> statement-breakpoint
-- Existing free-text majors become a primary-major row that keeps the applicant's wording.
-- The majors job later links rows whose wording exactly matches a CIP title or alias.
INSERT INTO applicant_profile_majors (user_id, kind, custom_name, original_text, position)
SELECT user_id, 'primary_major', btrim(undergraduate_major), btrim(undergraduate_major), 0
FROM applicant_profiles
WHERE undergraduate_major IS NOT NULL AND btrim(undergraduate_major) <> '';
--> statement-breakpoint
-- Every value the old "career interests" checklist offered was a work setting, not an area of
-- law, so each maps to a career setting. Unrecognised values are left in career_interests.
UPDATE applicant_profiles p SET career_settings = coalesce((
  SELECT array_agg(DISTINCT m.setting ORDER BY m.setting)
  FROM unnest(p.career_interests) AS c(v)
  JOIN (VALUES
    ('Public interest', 'public_interest'),
    ('Government', 'government'),
    ('Big Law', 'large_firm'),
    ('Small / mid-size firm', 'small_mid_firm'),
    ('Judicial clerkship', 'judiciary_clerkship'),
    ('Business / in-house', 'in_house'),
    ('Academia', 'academia'),
    ('Policy', 'policy'),
    ('Undecided', 'undecided')
  ) AS m(label, setting) ON m.label = c.v
), '{}'::text[])
WHERE cardinality(p.career_interests) > 0;
--> statement-breakpoint
UPDATE applicant_profiles SET format_preferences = CASE ft_pt_preference
  WHEN 'full_time' THEN ARRAY['full_time']
  WHEN 'part_time' THEN ARRAY['part_time']
  WHEN 'either' THEN ARRAY['full_time','part_time']
  ELSE '{}'::text[] END
WHERE ft_pt_preference IS NOT NULL;
--> statement-breakpoint
CREATE TABLE school_coverage_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  law_school_id uuid NOT NULL REFERENCES law_schools(id) ON DELETE CASCADE,
  cycle_id uuid REFERENCES admissions_cycles(id),
  dimension text NOT NULL,
  state text NOT NULL,
  reason text NOT NULL,
  source_url text,
  snapshot_id uuid REFERENCES source_snapshots(id) ON DELETE SET NULL,
  run_id uuid REFERENCES ingestion_runs(id) ON DELETE SET NULL,
  determined_by text NOT NULL,
  determined_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_coverage_state_value CHECK (state in ('verified_present','verified_not_published','verified_not_applicable','verified_rolling_no_fixed_deadline','verified_source_unavailable','retrieval_blocked','pending_review','parse_failed','stale'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX school_coverage_states_uq ON school_coverage_states (law_school_id, coalesce(cycle_id, '00000000-0000-0000-0000-000000000000'::uuid), dimension);
--> statement-breakpoint
CREATE INDEX school_coverage_states_dim_idx ON school_coverage_states (dimension, state);
--> statement-breakpoint
-- A school is connected to an area of law only through verified evidence: a verified link on
-- a verified, still-listed program from the school's own site.
CREATE VIEW school_practice_area_evidence AS
SELECT l.id AS link_id, l.law_school_id, l.practice_area_id, l.program_id,
  p.kind AS relationship_type, p.name AS evidence_title, p.url AS program_url,
  coalesce(l.source_url, p.source_url) AS source_url, p.evidence_excerpt,
  l.snapshot_id, l.verified_at, l.match_method
FROM program_practice_area_links l
JOIN programs p ON p.id = l.program_id
WHERE l.verification_status = 'verified' AND p.verification_status = 'verified' AND p.status = 'active';
