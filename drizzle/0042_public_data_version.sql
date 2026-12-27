-- One-row counter for the public-page cache (src/lib/public-cache.ts). Each server instance keeps
-- public reads in memory and drops them when this number changes. Admin publish actions and every
-- data job that writes (scripts/data/cli.ts) add one to it. It holds no personal data.
CREATE TABLE IF NOT EXISTS public_data_version (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  version bigint NOT NULL DEFAULT 0,
  bumped_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
INSERT INTO public_data_version (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON public_data_version TO prelaw_ingest;
