-- Human Prelaw Advisor Center (2026-12). Additive only.
--
-- Privacy model:
--   * Advisor roles are granted only by a platform administrator (owner-role code, audited).
--   * A student connects to an advisor (by the advisor's invite code or the directory); the
--     advisor accepts. Nothing is shared by connecting.
--   * The student then grants scopes one at a time (profile, lsat, saved_schools, applications,
--     deadlines, progress) or single items (one essay, one document). Grants are revocable,
--     never deleted, and every grant and revocation is logged by a trigger into an append-only
--     table.
--   * The database enforces it: the policies below give an advisor SELECT on a student's rows
--     only while app_has_share(...) is true. Advisors never get INSERT/UPDATE/DELETE on student
--     data, and administrators get no student-document access from this feature.

CREATE TABLE advisor_profiles (
  user_id text PRIMARY KEY REFERENCES auth_user(id) ON DELETE CASCADE,
  role text NOT NULL,
  display_name text NOT NULL,
  title text,
  institution text,
  bio text,
  contact_email text,
  accepting_students boolean NOT NULL DEFAULT true,
  listed_in_directory boolean NOT NULL DEFAULT false,
  invite_code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active',
  granted_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT advisor_profiles_role CHECK (role in ('peer_advisor','faculty_advisor','faculty_administrator')),
  CONSTRAINT advisor_profiles_status CHECK (status in ('active','inactive')),
  CONSTRAINT advisor_profiles_invite CHECK (invite_code ~ '^[A-Z0-9]{8,16}$'),
  CONSTRAINT advisor_profiles_bio_len CHECK (bio is null or char_length(bio) <= 2000)
);
--> statement-breakpoint
CREATE TABLE advising_relationships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  advisor_id text NOT NULL REFERENCES advisor_profiles(user_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  requested_by text NOT NULL DEFAULT 'student',
  message text,
  responded_at timestamptz,
  ended_at timestamptz,
  ended_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT advising_relationships_status CHECK (status in ('pending','active','declined','ended')),
  CONSTRAINT advising_relationships_requested_by CHECK (requested_by in ('student','advisor')),
  CONSTRAINT advising_relationships_not_self CHECK (student_id <> advisor_id),
  CONSTRAINT advising_relationships_message_len CHECK (message is null or char_length(message) <= 1000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX advising_relationships_open_uq ON advising_relationships (student_id, advisor_id)
  WHERE status in ('pending','active');
--> statement-breakpoint
CREATE INDEX advising_relationships_advisor_idx ON advising_relationships (advisor_id, status);
--> statement-breakpoint
CREATE TABLE advisor_sharing_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  advisor_id text NOT NULL REFERENCES advisor_profiles(user_id) ON DELETE CASCADE,
  scope text NOT NULL,
  item_id uuid,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by text REFERENCES auth_user(id) ON DELETE SET NULL,
  CONSTRAINT advisor_sharing_scope CHECK (scope in ('profile','lsat','saved_schools','applications','deadlines','progress','essay','document')),
  CONSTRAINT advisor_sharing_item CHECK ((scope in ('essay','document')) = (item_id is not null)),
  CONSTRAINT advisor_sharing_revoked CHECK (revoked_at is null or revoked_at >= granted_at)
);
--> statement-breakpoint
CREATE UNIQUE INDEX advisor_sharing_grants_active_uq ON advisor_sharing_grants
  (student_id, advisor_id, scope, coalesce(item_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE revoked_at IS NULL;
--> statement-breakpoint
CREATE INDEX advisor_sharing_grants_lookup_idx ON advisor_sharing_grants (advisor_id, student_id, scope) WHERE revoked_at IS NULL;
--> statement-breakpoint
CREATE TABLE advisor_sharing_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grant_id uuid NOT NULL REFERENCES advisor_sharing_grants(id) ON DELETE CASCADE,
  student_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  advisor_id text NOT NULL,
  scope text NOT NULL,
  item_id uuid,
  event text NOT NULL,
  actor_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT advisor_sharing_events_event CHECK (event in ('granted','revoked'))
);
--> statement-breakpoint
CREATE INDEX advisor_sharing_events_student_idx ON advisor_sharing_events (student_id, created_at);
--> statement-breakpoint
CREATE INDEX advisor_sharing_events_advisor_idx ON advisor_sharing_events (advisor_id, created_at);
--> statement-breakpoint
CREATE TABLE advising_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  advisor_id text NOT NULL REFERENCES advisor_profiles(user_id) ON DELETE CASCADE,
  topic text NOT NULL,
  student_note text,
  preferred_times text,
  mode text NOT NULL DEFAULT 'video',
  status text NOT NULL DEFAULT 'requested',
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  location text,
  advisor_response text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT advising_appointments_mode CHECK (mode in ('in_person','video','phone')),
  CONSTRAINT advising_appointments_status CHECK (status in ('requested','confirmed','declined','cancelled','completed')),
  CONSTRAINT advising_appointments_times CHECK (scheduled_end is null or scheduled_start is null or scheduled_end > scheduled_start),
  CONSTRAINT advising_appointments_confirmed CHECK (status <> 'confirmed' or scheduled_start is not null),
  CONSTRAINT advising_appointments_text_len CHECK (
    char_length(topic) between 1 and 200
    and (student_note is null or char_length(student_note) <= 2000)
    and (advisor_response is null or char_length(advisor_response) <= 2000))
);
--> statement-breakpoint
CREATE INDEX advising_appointments_advisor_idx ON advising_appointments (advisor_id, status, scheduled_start);
--> statement-breakpoint
CREATE INDEX advising_appointments_student_idx ON advising_appointments (student_id, created_at);
--> statement-breakpoint
CREATE TABLE advising_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advisor_id text NOT NULL REFERENCES advisor_profiles(user_id) ON DELETE CASCADE,
  student_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  body text NOT NULL,
  visibility text NOT NULL DEFAULT 'advisor_only',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT advising_notes_visibility CHECK (visibility in ('advisor_only','shared_with_student')),
  CONSTRAINT advising_notes_body_len CHECK (char_length(body) between 1 and 5000)
);
--> statement-breakpoint
CREATE INDEX advising_notes_idx ON advising_notes (advisor_id, student_id, created_at);
--> statement-breakpoint
CREATE TABLE advising_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by text NOT NULL REFERENCES advisor_profiles(user_id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  kind text NOT NULL DEFAULT 'workshop',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  time_zone text NOT NULL DEFAULT 'America/Los_Angeles',
  location text,
  virtual_url text,
  capacity integer,
  audience text NOT NULL DEFAULT 'my_students',
  status text NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT advising_events_kind CHECK (kind in ('workshop','info_session','recruitment','panel','office_hours','other')),
  CONSTRAINT advising_events_audience CHECK (audience in ('public','my_students')),
  CONSTRAINT advising_events_status CHECK (status in ('draft','published','cancelled')),
  CONSTRAINT advising_events_times CHECK (ends_at is null or ends_at > starts_at),
  CONSTRAINT advising_events_capacity CHECK (capacity is null or capacity between 1 and 5000),
  CONSTRAINT advising_events_url CHECK (virtual_url is null or virtual_url ~* '^https://'),
  CONSTRAINT advising_events_text_len CHECK (char_length(title) between 1 and 200 and (description is null or char_length(description) <= 4000))
);
--> statement-breakpoint
CREATE INDEX advising_events_upcoming_idx ON advising_events (status, starts_at);
--> statement-breakpoint
CREATE TABLE advising_event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES advising_events(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'registered',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT advising_event_registrations_status CHECK (status in ('registered','cancelled','attended'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX advising_event_registrations_uq ON advising_event_registrations (event_id, user_id);
--> statement-breakpoint
CREATE TABLE advising_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by text NOT NULL REFERENCES advisor_profiles(user_id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  url text,
  kind text NOT NULL DEFAULT 'link',
  audience text NOT NULL DEFAULT 'my_students',
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT advising_resources_kind CHECK (kind in ('guide','worksheet','link','video','template','other')),
  CONSTRAINT advising_resources_audience CHECK (audience in ('public','my_students')),
  CONSTRAINT advising_resources_url CHECK (url is null or url ~* '^https?://'),
  CONSTRAINT advising_resources_text_len CHECK (char_length(title) between 1 and 200 and (description is null or char_length(description) <= 4000))
);
--> statement-breakpoint
CREATE INDEX advising_resources_idx ON advising_resources (created_by, published);
--> statement-breakpoint
-- ── Helper functions (SECURITY DEFINER: they read advising tables as the owner) ─────────────
CREATE OR REPLACE FUNCTION app_is_active_advisor(uid text) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM advisor_profiles p WHERE p.user_id = uid AND p.status = 'active')
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_has_active_relationship(student text, advisor text) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM advising_relationships r
    JOIN advisor_profiles p ON p.user_id = r.advisor_id AND p.status = 'active'
    WHERE r.student_id = student AND r.advisor_id = advisor AND r.status = 'active')
$$;
--> statement-breakpoint
-- True when the current user is an active advisor with an active relationship to `owner` and an
-- unrevoked grant for `share_scope` (and, for essays and documents, that exact item).
CREATE OR REPLACE FUNCTION app_has_share(owner text, share_scope text, item uuid DEFAULT NULL) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT app_current_user_id() IS NOT NULL
    AND owner <> app_current_user_id()
    AND app_has_active_relationship(owner, app_current_user_id())
    AND EXISTS (
      SELECT 1 FROM advisor_sharing_grants g
      WHERE g.student_id = owner
        AND g.advisor_id = app_current_user_id()
        AND g.scope = share_scope
        AND g.revoked_at IS NULL
        AND g.item_id IS NOT DISTINCT FROM item)
$$;
--> statement-breakpoint
-- Progress counts for a student who granted 'progress' (or 'applications'). Returns no row
-- otherwise. Counts only, never titles or text.
CREATE OR REPLACE FUNCTION app_student_progress(student text)
  RETURNS TABLE (applications integer, submitted integer, decided integer,
                 checklist_total integer, checklist_done integer,
                 essays_total integer, essays_final integer,
                 deadlines_next_30 integer)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT count(*)::int FROM applications a WHERE a.user_id = student),
    (SELECT count(*)::int FROM applications a WHERE a.user_id = student
       AND a.status NOT IN ('planning','in_progress')),
    (SELECT count(*)::int FROM admissions_decisions d WHERE d.user_id = student),
    (SELECT count(*)::int FROM application_checklist_items c WHERE c.user_id = student
       AND c.status <> 'not_applicable'),
    (SELECT count(*)::int FROM application_checklist_items c WHERE c.user_id = student
       AND c.status IN ('submitted','complete')),
    (SELECT count(*)::int FROM user_essays e WHERE e.user_id = student),
    (SELECT count(*)::int FROM user_essays e WHERE e.user_id = student AND e.status = 'final'),
    (SELECT count(*)::int FROM user_deadlines u WHERE u.user_id = student AND u.completed_at IS NULL
       AND u.due_date BETWEEN current_date AND current_date + 30)
  WHERE app_has_share(student, 'progress') OR app_has_share(student, 'applications')
$$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_is_active_advisor(text), app_has_active_relationship(text, text),
  app_has_share(text, text, uuid), app_student_progress(text) TO prelaw_app_user;
--> statement-breakpoint
-- ── Triggers: sharing log, and ending a relationship revokes its grants ─────────────────────
CREATE OR REPLACE FUNCTION advisor_sharing_log() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO advisor_sharing_events (grant_id, student_id, advisor_id, scope, item_id, event, actor_id)
    VALUES (NEW.id, NEW.student_id, NEW.advisor_id, NEW.scope, NEW.item_id, 'granted', app_current_user_id());
  ELSIF TG_OP = 'UPDATE' AND OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL THEN
    INSERT INTO advisor_sharing_events (grant_id, student_id, advisor_id, scope, item_id, event, actor_id)
    VALUES (NEW.id, NEW.student_id, NEW.advisor_id, NEW.scope, NEW.item_id, 'revoked',
            coalesce(NEW.revoked_by, app_current_user_id()));
  ELSIF TG_OP = 'UPDATE' AND OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
    RAISE EXCEPTION 'a revoked grant cannot be changed; create a new grant';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER advisor_sharing_grants_log
  AFTER INSERT OR UPDATE ON advisor_sharing_grants
  FOR EACH ROW EXECUTE FUNCTION advisor_sharing_log();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION advisor_sharing_events_append_only() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'advisor_sharing_events is append-only';
END
$$;
--> statement-breakpoint
CREATE TRIGGER advisor_sharing_events_no_update
  BEFORE UPDATE ON advisor_sharing_events
  FOR EACH ROW EXECUTE FUNCTION advisor_sharing_events_append_only();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION advising_relationship_ended() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IN ('ended','declined') AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE advisor_sharing_grants
       SET revoked_at = now(), revoked_by = coalesce(NEW.ended_by, app_current_user_id())
     WHERE student_id = NEW.student_id AND advisor_id = NEW.advisor_id AND revoked_at IS NULL;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER advising_relationships_end_revokes
  AFTER UPDATE ON advising_relationships
  FOR EACH ROW EXECUTE FUNCTION advising_relationship_ended();
--> statement-breakpoint
-- ── Grants and policies on the new tables ───────────────────────────────────────────────────
GRANT SELECT ON advisor_profiles TO prelaw_app_user;
--> statement-breakpoint
GRANT UPDATE (display_name, title, institution, bio, contact_email, accepting_students, listed_in_directory, updated_at)
  ON advisor_profiles TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advisor_profiles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Students may see active advisors (the invite code is filtered out by the loaders).
CREATE POLICY advisor_profiles_read ON advisor_profiles FOR SELECT TO prelaw_app_user
  USING (status = 'active' OR user_id = app_current_user_id());
--> statement-breakpoint
CREATE POLICY advisor_profiles_self_update ON advisor_profiles FOR UPDATE TO prelaw_app_user
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON advising_relationships TO prelaw_app_user;
--> statement-breakpoint
GRANT UPDATE (status, responded_at, ended_at, ended_by, updated_at) ON advising_relationships TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advising_relationships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY advising_relationships_parties ON advising_relationships FOR SELECT TO prelaw_app_user
  USING (student_id = app_current_user_id() OR advisor_id = app_current_user_id());
--> statement-breakpoint
CREATE POLICY advising_relationships_request ON advising_relationships FOR INSERT TO prelaw_app_user
  WITH CHECK (status = 'pending' AND (
    (requested_by = 'student' AND student_id = app_current_user_id() AND app_is_active_advisor(advisor_id))
    OR (requested_by = 'advisor' AND advisor_id = app_current_user_id() AND app_is_active_advisor(advisor_id))));
--> statement-breakpoint
CREATE POLICY advising_relationships_update ON advising_relationships FOR UPDATE TO prelaw_app_user
  USING (student_id = app_current_user_id() OR advisor_id = app_current_user_id())
  WITH CHECK (student_id = app_current_user_id() OR advisor_id = app_current_user_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON advisor_sharing_grants TO prelaw_app_user;
--> statement-breakpoint
GRANT UPDATE (revoked_at, revoked_by) ON advisor_sharing_grants TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advisor_sharing_grants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY advisor_sharing_grants_parties ON advisor_sharing_grants FOR SELECT TO prelaw_app_user
  USING (student_id = app_current_user_id() OR advisor_id = app_current_user_id());
--> statement-breakpoint
-- Only the student grants, only to an advisor they are actively connected with, and only items
-- they own (the EXISTS runs under the student's own RLS).
CREATE POLICY advisor_sharing_grants_insert ON advisor_sharing_grants FOR INSERT TO prelaw_app_user
  WITH CHECK (student_id = app_current_user_id()
    AND revoked_at IS NULL
    AND app_has_active_relationship(student_id, advisor_id)
    AND (scope <> 'essay' OR EXISTS (SELECT 1 FROM user_essays e WHERE e.id = item_id AND e.user_id = app_current_user_id()))
    AND (scope <> 'document' OR EXISTS (SELECT 1 FROM user_documents d WHERE d.id = item_id AND d.user_id = app_current_user_id())));
--> statement-breakpoint
-- Revocation: the student only.
CREATE POLICY advisor_sharing_grants_revoke ON advisor_sharing_grants FOR UPDATE TO prelaw_app_user
  USING (student_id = app_current_user_id())
  WITH CHECK (student_id = app_current_user_id() AND revoked_at IS NOT NULL);
--> statement-breakpoint
GRANT SELECT ON advisor_sharing_events TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advisor_sharing_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY advisor_sharing_events_parties ON advisor_sharing_events FOR SELECT TO prelaw_app_user
  USING (student_id = app_current_user_id() OR advisor_id = app_current_user_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON advising_appointments TO prelaw_app_user;
--> statement-breakpoint
GRANT UPDATE (status, scheduled_start, scheduled_end, location, advisor_response, mode, updated_at) ON advising_appointments TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advising_appointments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY advising_appointments_parties ON advising_appointments FOR SELECT TO prelaw_app_user
  USING (student_id = app_current_user_id() OR advisor_id = app_current_user_id());
--> statement-breakpoint
CREATE POLICY advising_appointments_request ON advising_appointments FOR INSERT TO prelaw_app_user
  WITH CHECK (student_id = app_current_user_id() AND status = 'requested'
    AND app_has_active_relationship(student_id, advisor_id));
--> statement-breakpoint
CREATE POLICY advising_appointments_update ON advising_appointments FOR UPDATE TO prelaw_app_user
  USING (student_id = app_current_user_id() OR advisor_id = app_current_user_id())
  WITH CHECK (student_id = app_current_user_id() OR advisor_id = app_current_user_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON advising_notes TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advising_notes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY advising_notes_author ON advising_notes FOR ALL TO prelaw_app_user
  USING (advisor_id = app_current_user_id())
  WITH CHECK (advisor_id = app_current_user_id() AND app_has_active_relationship(student_id, advisor_id));
--> statement-breakpoint
CREATE POLICY advising_notes_shared ON advising_notes FOR SELECT TO prelaw_app_user
  USING (student_id = app_current_user_id() AND visibility = 'shared_with_student');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON advising_events TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advising_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY advising_events_read ON advising_events FOR SELECT TO prelaw_app_user
  USING (created_by = app_current_user_id()
    OR (status IN ('published','cancelled') AND (audience = 'public'
        OR app_has_active_relationship(app_current_user_id(), created_by))));
--> statement-breakpoint
CREATE POLICY advising_events_write ON advising_events FOR ALL TO prelaw_app_user
  USING (created_by = app_current_user_id())
  WITH CHECK (created_by = app_current_user_id() AND app_is_active_advisor(created_by));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON advising_event_registrations TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advising_event_registrations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY advising_event_registrations_self ON advising_event_registrations FOR ALL TO prelaw_app_user
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id()
    AND EXISTS (SELECT 1 FROM advising_events e WHERE e.id = event_id AND e.status = 'published'));
--> statement-breakpoint
CREATE POLICY advising_event_registrations_host ON advising_event_registrations FOR SELECT TO prelaw_app_user
  USING (EXISTS (SELECT 1 FROM advising_events e WHERE e.id = event_id AND e.created_by = app_current_user_id()));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON advising_resources TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advising_resources ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY advising_resources_read ON advising_resources FOR SELECT TO prelaw_app_user
  USING (created_by = app_current_user_id()
    OR (published AND (audience = 'public' OR app_has_active_relationship(app_current_user_id(), created_by))));
--> statement-breakpoint
CREATE POLICY advising_resources_write ON advising_resources FOR ALL TO prelaw_app_user
  USING (created_by = app_current_user_id())
  WITH CHECK (created_by = app_current_user_id() AND app_is_active_advisor(created_by));
--> statement-breakpoint
-- ── Advisor read access to shared student data (SELECT only, per scope) ────────────────────
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('applicant_profiles', 'profile'),
    ('applicant_profile_majors', 'profile'),
    ('applicant_practice_interests', 'profile'),
    ('applicant_test_scores', 'lsat'),
    ('lsat_section_results', 'lsat'),
    ('lsat_targets', 'lsat'),
    ('lsat_study_plans', 'lsat'),
    ('lsat_study_sessions', 'lsat'),
    ('saved_schools', 'saved_schools'),
    ('applications', 'applications'),
    ('application_checklist_items', 'applications'),
    ('application_status_history', 'applications'),
    ('admissions_decisions', 'applications'),
    ('user_deadlines', 'deadlines')
  ) AS v(tbl, scope) LOOP
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR SELECT TO prelaw_app_user USING (app_has_share(user_id, %L))',
      r.tbl || '_advisor_share', r.tbl, r.scope);
  END LOOP;
END
$$;
--> statement-breakpoint
CREATE POLICY user_essays_advisor_share ON user_essays FOR SELECT TO prelaw_app_user
  USING (app_has_share(user_id, 'essay', id));
--> statement-breakpoint
CREATE POLICY essay_versions_advisor_share ON essay_versions FOR SELECT TO prelaw_app_user
  USING (app_has_share(user_id, 'essay', essay_id));
--> statement-breakpoint
CREATE POLICY user_documents_advisor_share ON user_documents FOR SELECT TO prelaw_app_user
  USING (app_has_share(user_id, 'document', id));
--> statement-breakpoint
CREATE POLICY user_document_blobs_advisor_share ON user_document_blobs FOR SELECT TO prelaw_app_user
  USING (app_has_share(user_id, 'document', document_id));
