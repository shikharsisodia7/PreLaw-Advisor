-- Bar admission requirements per jurisdiction (2026-12). Additive only.
--
-- One row per published fact: jurisdiction, field, a structured value, the plain-language
-- summary shown on the site, its source (URL, organization, page date) and the date it was read.
-- A changed value never overwrites the old row: the old row is marked superseded and kept, so
-- history survives. Facts are loaded by `npm run data:bar-requirements` from the reviewed seed.
ALTER TYPE ingestion_job ADD VALUE IF NOT EXISTS 'bar_requirements';
--> statement-breakpoint
CREATE TABLE bar_jurisdiction_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jurisdiction_code text NOT NULL REFERENCES bar_jurisdictions(code),
  field text NOT NULL,
  value jsonb NOT NULL,
  summary text NOT NULL,
  detail text,
  effective_month text,
  source_url text NOT NULL,
  source_title text NOT NULL,
  source_organization text NOT NULL,
  source_modified_on date,
  extra_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  remark_fingerprint text,
  retrieved_on date NOT NULL,
  verification_status verification_status NOT NULL DEFAULT 'unverified',
  review_note text,
  verified_at timestamptz,
  superseded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bar_jurisdiction_facts_field CHECK (field in ('exam_format','mpre_validity','education','foreign_education','admission_on_motion','ube_transfer','character_fitness','nextgen_exam','nextgen_transfer')),
  CONSTRAINT bar_jurisdiction_facts_month CHECK (effective_month is null or effective_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT bar_jurisdiction_facts_url CHECK (source_url ~* '^https://'),
  CONSTRAINT bar_jurisdiction_facts_superseded CHECK ((superseded_at is null) = (verification_status <> 'superseded'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX bar_jurisdiction_facts_active ON bar_jurisdiction_facts (jurisdiction_code, field) WHERE superseded_at IS NULL;
--> statement-breakpoint
GRANT SELECT ON bar_jurisdiction_facts TO prelaw_app_user;
