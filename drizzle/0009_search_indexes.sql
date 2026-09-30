-- Trigram indexes so case-insensitive substring searches (ILIKE '%text%') on names use an index
-- instead of scanning every row. Additive only.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS law_schools_name_trgm ON law_schools USING gin (name gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS law_schools_city_trgm ON law_schools USING gin (city gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS law_school_aliases_alias_trgm ON law_school_aliases USING gin (alias gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS world_law_schools_name_trgm ON world_law_schools USING gin (name gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS world_law_schools_country_trgm ON world_law_schools USING gin (country_name gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS practice_areas_name_trgm ON practice_areas USING gin (name gin_trgm_ops);
