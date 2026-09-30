-- The year a school closed, when Wikidata records one. Additive only.
ALTER TABLE world_law_schools ADD COLUMN IF NOT EXISTS dissolved_year smallint;
