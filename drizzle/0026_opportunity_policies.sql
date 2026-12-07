-- Experience Finder policies (2026-12). Additive only; no earlier migration is edited.
--
-- 1. An edit by a data_reviewer (not an admin) to a PUBLISHED listing is stored here as a
--    pending revision. The live listing does not change until an administrator approves it.
--    At most one pending revision per listing; a newer reviewer edit supersedes the older one.
-- 2. The source registry is admin-only. Roles are enforced in the server actions (pipeline
--    tables are owner-role only and the app role has no grant on them), so no SQL change.
-- 3. legal_opportunities.last_auto_check_at / last_auto_check_result record the latest
--    automated fetch. They are NOT verification: last_verified_at stays human-only.

CREATE TABLE opportunity_listing_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES legal_opportunities(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  -- The full validated listing as the reviewer submitted it (listing columns + practiceAreaIds).
  proposed jsonb NOT NULL,
  -- Field-level diff against the live listing at submission: { field: { from, to } }.
  diff jsonb NOT NULL,
  submitted_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  decided_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_note text,
  CONSTRAINT opportunity_listing_revisions_status CHECK (status in ('pending','approved','rejected','superseded')),
  CONSTRAINT opportunity_listing_revisions_decided CHECK ((status = 'pending') = (decided_at is null)),
  CONSTRAINT opportunity_listing_revisions_note_len CHECK (decision_note is null or char_length(decision_note) <= 2000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX opportunity_listing_revisions_one_pending
  ON opportunity_listing_revisions (opportunity_id) WHERE status = 'pending';
--> statement-breakpoint
CREATE INDEX opportunity_listing_revisions_status_idx
  ON opportunity_listing_revisions (status, submitted_at);
--> statement-breakpoint
-- Reviewer-only, like the other pipeline tables: RLS on, no app-role policy, no grant.
ALTER TABLE opportunity_listing_revisions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Review-action vocabulary: a superset of 0015's list.
ALTER TABLE opportunity_review_actions DROP CONSTRAINT IF EXISTS opportunity_review_actions_action;
--> statement-breakpoint
ALTER TABLE opportunity_review_actions ADD CONSTRAINT opportunity_review_actions_action CHECK (action in (
  'candidate_created','marked_duplicate','needs_info','rejected','approved','edited','verified',
  'published','unpublished','reverified','marked_closed','reopened','archived','note',
  'report_received','edit_proposed','edit_approved','edit_rejected'));
--> statement-breakpoint
ALTER TABLE legal_opportunities ADD COLUMN IF NOT EXISTS last_auto_check_at timestamptz;
--> statement-breakpoint
ALTER TABLE legal_opportunities ADD COLUMN IF NOT EXISTS last_auto_check_result text;
--> statement-breakpoint
ALTER TABLE legal_opportunities ADD CONSTRAINT legal_opportunities_auto_check_result CHECK (
  last_auto_check_result is null
  or last_auto_check_result in ('confirmed','changed','not_found','fetch_failed','blocked'));
--> statement-breakpoint
-- Backfill from the automated checks already recorded (latest per listing).
UPDATE legal_opportunities o
   SET last_auto_check_at = v.checked_at, last_auto_check_result = v.result
  FROM (
    SELECT DISTINCT ON (opportunity_id) opportunity_id, checked_at, result
      FROM opportunity_verifications
     WHERE method = 'automated_fetch'
       AND result in ('confirmed','changed','not_found','fetch_failed','blocked')
     ORDER BY opportunity_id, checked_at DESC
  ) v
 WHERE v.opportunity_id = o.id;
