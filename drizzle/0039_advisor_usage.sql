-- One row per AI advisor model call, so the cost of each answer is on record.
-- Holds no user id and no question or answer text: only the model, the outcome, token counts
-- and the cost the AI Gateway reported. Written by the advisor action; read by admins.
CREATE TABLE IF NOT EXISTS "advisor_usage" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "model" text NOT NULL,
  "outcome" text NOT NULL,
  "input_tokens" integer,
  "output_tokens" integer,
  "cost_usd" numeric(12, 8),
  "generation_id" text,
  CONSTRAINT "advisor_usage_outcome_ck" CHECK ("outcome" IN ('answered', 'withheld', 'failed')),
  CONSTRAINT "advisor_usage_tokens_ck" CHECK (
    ("input_tokens" IS NULL OR "input_tokens" >= 0) AND ("output_tokens" IS NULL OR "output_tokens" >= 0)
  ),
  CONSTRAINT "advisor_usage_cost_ck" CHECK ("cost_usd" IS NULL OR "cost_usd" >= 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "advisor_usage_created_idx" ON "advisor_usage" USING btree ("created_at");
