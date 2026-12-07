-- Data source registry (2026-12). Additive only: new nullable/defaulted columns on data_sources.
--
-- authority_level is the evidence hierarchy used by the ingest store (src/ingest/store.ts):
--   1 official law school pages · 2 LSAC publications · 3 ABA publications · 4 NCBE publications ·
--   5 other official government sources · 6 state bar authorities · 7 authorized institutional
--   publications · 8 clearly labeled secondary sources.
-- A value from a lower-authority source (higher number) never silently replaces a value that
-- came from a higher-authority source; the change goes to the review queue instead.

ALTER TABLE data_sources
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS authority_level smallint NOT NULL DEFAULT 8,
  ADD COLUMN IF NOT EXISTS data_categories text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS retrieval_method text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS automated_access text NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS terms_note text,
  ADD COLUMN IF NOT EXISTS verification_frequency_days integer;
--> statement-breakpoint
ALTER TABLE data_sources
  ADD CONSTRAINT data_sources_type CHECK (source_type in ('law_school','lsac','aba','ncbe','government','state_bar','institution','secondary','other')),
  ADD CONSTRAINT data_sources_authority CHECK (authority_level between 1 and 8),
  ADD CONSTRAINT data_sources_method CHECK (retrieval_method in ('api','download','crawl','browser','manual')),
  ADD CONSTRAINT data_sources_access CHECK (automated_access in ('allowed','disallowed','unknown')),
  ADD CONSTRAINT data_sources_frequency CHECK (verification_frequency_days is null or verification_frequency_days between 1 and 730);
