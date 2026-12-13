-- JD-Next scores and advisor comments on an essay version (2026-12). Additive only; no existing
-- row is changed.
--
-- 1. JD-Next as an official-only test. JD-Next reports a scaled score of 400-1,000 in 10-point
--    increments (https://jdnext.org/explore-jd-next/admissions-test/test-format-and-scoring/,
--    read 2026-12-12: "a scaled score (400–1,000 in 10-point increments), with 1,000 as the
--    highest"). The existing test_non_lsat_official check already keeps every non-LSAT test
--    official, so JD-Next can never be a practice, diagnostic or simulated attempt. Advisors read
--    it under the existing 'lsat' scope, through the applicant_test_scores_advisor_share policy
--    from 0016; nothing changes there.
ALTER TABLE applicant_test_scores ADD COLUMN IF NOT EXISTS jd_next_score integer;
--> statement-breakpoint
ALTER TABLE applicant_test_scores DROP CONSTRAINT IF EXISTS test_kind;
--> statement-breakpoint
ALTER TABLE applicant_test_scores
  ADD CONSTRAINT test_kind CHECK (test in ('lsat','gre','mpre','jd_next')),
  ADD CONSTRAINT jd_next_range CHECK (
    jd_next_score is null or (jd_next_score between 400 and 1000 and jd_next_score % 10 = 0)),
  -- A JD-Next score belongs only on a JD-Next row.
  ADD CONSTRAINT jd_next_score_test CHECK (jd_next_score is null or test = 'jd_next');
--> statement-breakpoint
-- 2. essay_version_comments: an advisor's comment on one saved version of a student's essay.
--    The row belongs to the student (user_id) and records the advisor who wrote it (author_id)
--    with their display name at the time (author_name, set by a trigger so it cannot be
--    spoofed). The composite foreign key ties the version, the essay and the student together,
--    so a comment can never point at another student's essay or at a version of a different
--    essay. Comments are never deleted when sharing ends: revoking the essay grant only hides
--    them from the advisor. If the advisor's account is deleted, author_id becomes null and the
--    comment stays with the student. Deleting the essay (the student's own action) removes its
--    versions and their comments.
CREATE UNIQUE INDEX IF NOT EXISTS essay_versions_identity_uq
  ON essay_versions (id, essay_id, user_id);
--> statement-breakpoint
CREATE TABLE essay_version_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  essay_id uuid NOT NULL REFERENCES user_essays(id) ON DELETE CASCADE,
  essay_version_id uuid NOT NULL,
  author_id text REFERENCES auth_user(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT '',
  body text NOT NULL,
  resolved_at timestamptz,
  resolved_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT essay_version_comments_version_fk FOREIGN KEY (essay_version_id, essay_id, user_id)
    REFERENCES essay_versions (id, essay_id, user_id) ON DELETE CASCADE,
  CONSTRAINT essay_version_comments_body_len CHECK (char_length(btrim(body)) between 1 and 5000),
  CONSTRAINT essay_version_comments_not_self CHECK (author_id is null or author_id <> user_id),
  CONSTRAINT essay_version_comments_resolved_pair CHECK ((resolved_at is null) = (resolved_by is null))
);
--> statement-breakpoint
CREATE INDEX essay_version_comments_essay_idx
  ON essay_version_comments (user_id, essay_id, created_at);
--> statement-breakpoint
CREATE INDEX essay_version_comments_author_idx
  ON essay_version_comments (author_id, user_id);
--> statement-breakpoint
-- The author's display name, the creation time and an open state are set here, whatever the
-- caller sent.
CREATE OR REPLACE FUNCTION essay_version_comments_stamp() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.author_name := coalesce(
    (SELECT p.display_name FROM advisor_profiles p WHERE p.user_id = NEW.author_id), '');
  NEW.created_at := now();
  NEW.resolved_at := NULL;
  NEW.resolved_by := NULL;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER essay_version_comments_stamp BEFORE INSERT ON essay_version_comments
  FOR EACH ROW EXECUTE FUNCTION essay_version_comments_stamp();
--> statement-breakpoint
-- The student may only resolve or reopen; nobody under the app role may delete a comment.
GRANT SELECT, INSERT ON essay_version_comments TO prelaw_app_user;
--> statement-breakpoint
GRANT UPDATE (resolved_at, resolved_by) ON essay_version_comments TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE essay_version_comments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- The student reads every comment on their essays, including ones from advisors they no longer
-- share with or are no longer connected to.
CREATE POLICY essay_version_comments_owner_read ON essay_version_comments FOR SELECT
  TO prelaw_app_user USING (user_id = app_current_user_id());
--> statement-breakpoint
CREATE POLICY essay_version_comments_owner_resolve ON essay_version_comments FOR UPDATE
  TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND (resolved_by IS NULL OR resolved_by = app_current_user_id()));
--> statement-breakpoint
-- An advisor reads only their own comments, and only while the student shares that essay with
-- them. Revoking the grant or ending the connection hides them on the next request.
CREATE POLICY essay_version_comments_advisor_read ON essay_version_comments FOR SELECT
  TO prelaw_app_user
  USING (author_id = app_current_user_id() AND app_has_share(user_id, 'essay', essay_id));
--> statement-breakpoint
CREATE POLICY essay_version_comments_advisor_write ON essay_version_comments FOR INSERT
  TO prelaw_app_user
  WITH CHECK (author_id = app_current_user_id() AND app_has_share(user_id, 'essay', essay_id));
