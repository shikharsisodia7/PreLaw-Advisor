-- Human Prelaw Advisor Center: reporting and event capacity (2026-12). Additive only.
--
-- 1. The institution an advisor belongs to defines the boundary of the faculty-administrator
--    aggregate report, so it is set by a platform administrator only. Advisors keep UPDATE on
--    every other column 0016 granted them.
-- 2. app_institution_report(): aggregates (distinct-student counts) for a faculty_administrator
--    across the active advisors who share their institution. It reads only data the students
--    granted to one of those advisors, returns no names, ids or text, and returns NULL for every
--    count below 5 (small-cell suppression is enforced here, not only in the UI).
-- 3. Event registrations: capacity is enforced by a trigger (students cannot count other
--    students' registrations under RLS), and app_event_registration_count() returns a count only
--    for an event the caller can see.
-- 4. Relationship status transitions are enforced by a trigger (see the end of this file).

REVOKE UPDATE (institution) ON advisor_profiles FROM prelaw_app_user;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_institution_report()
  RETURNS TABLE (metric text, bucket text, students integer)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me text := app_current_user_id();
  inst text;
BEGIN
  IF me IS NULL THEN
    RETURN;
  END IF;
  SELECT lower(btrim(p.institution)) INTO inst
    FROM advisor_profiles p
   WHERE p.user_id = me
     AND p.status = 'active'
     AND p.role = 'faculty_administrator'
     AND p.institution IS NOT NULL
     AND btrim(p.institution) <> '';
  IF inst IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
  WITH advisors AS (
    SELECT a.user_id FROM advisor_profiles a
     WHERE a.status = 'active' AND lower(btrim(a.institution)) = inst
  ), rels AS (
    SELECT DISTINCT r.student_id, r.advisor_id
      FROM advising_relationships r
      JOIN advisors a ON a.user_id = r.advisor_id
     WHERE r.status = 'active'
  ), grants AS (
    SELECT DISTINCT g.student_id, g.scope
      FROM advisor_sharing_grants g
      JOIN rels r ON r.student_id = g.student_id AND r.advisor_id = g.advisor_id
     WHERE g.revoked_at IS NULL AND g.item_id IS NULL
  ), lsat AS (
    SELECT g.student_id,
           (SELECT max(s.lsat_score) FROM applicant_test_scores s
             WHERE s.user_id = g.student_id AND s.test = 'lsat' AND s.attempt_kind = 'official'
               AND s.attempt_status = 'completed' AND NOT s.is_planned
               AND s.lsat_score IS NOT NULL) AS best
      FROM grants g WHERE g.scope = 'lsat'
  ), raw(m, b, n) AS (
    SELECT 'students'::text, 'active'::text, count(DISTINCT rels.student_id)::int FROM rels
    UNION ALL
    SELECT 'sharing', g.scope, count(DISTINCT g.student_id)::int FROM grants g GROUP BY g.scope
    UNION ALL
    SELECT 'lsat_band', x.band, count(*)::int FROM (
      SELECT CASE
               WHEN l.best IS NULL THEN 'none'
               WHEN l.best < 145 THEN '120-144'
               WHEN l.best < 150 THEN '145-149'
               WHEN l.best < 155 THEN '150-154'
               WHEN l.best < 160 THEN '155-159'
               WHEN l.best < 165 THEN '160-164'
               WHEN l.best < 170 THEN '165-169'
               ELSE '170-180'
             END AS band
        FROM lsat l) x
     GROUP BY x.band
    UNION ALL
    SELECT 'application_status', ap.status::text, count(DISTINCT ap.user_id)::int
      FROM applications ap
      JOIN grants g ON g.student_id = ap.user_id AND g.scope = 'applications'
     GROUP BY ap.status
    UNION ALL
    SELECT 'appointments', appt.status, count(DISTINCT appt.student_id)::int
      FROM advising_appointments appt
      JOIN rels r ON r.student_id = appt.student_id AND r.advisor_id = appt.advisor_id
     GROUP BY appt.status
  )
  SELECT raw.m, raw.b, CASE WHEN raw.n < 5 THEN NULL ELSE raw.n END FROM raw;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_institution_report() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_institution_report() TO prelaw_app_user;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_event_registration_count(event uuid) RETURNS integer
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM advising_event_registrations r
   WHERE r.event_id = event
     AND r.status IN ('registered', 'attended')
     AND EXISTS (
       SELECT 1 FROM advising_events e
        WHERE e.id = event
          AND (e.created_by = app_current_user_id()
               OR (e.status IN ('published', 'cancelled')
                   AND (e.audience = 'public'
                        OR app_has_active_relationship(app_current_user_id(), e.created_by)))))
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_event_registration_count(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_event_registration_count(uuid) TO prelaw_app_user;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION advising_event_capacity_check() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  cap integer;
  st text;
  taken integer;
BEGIN
  IF NEW.status <> 'registered' OR (TG_OP = 'UPDATE' AND OLD.status IN ('registered', 'attended')) THEN
    RETURN NEW;
  END IF;
  -- Lock the event row so two registrations cannot both take the last place.
  SELECT e.capacity, e.status INTO cap, st FROM advising_events e WHERE e.id = NEW.event_id FOR UPDATE;
  IF st IS DISTINCT FROM 'published' THEN
    RAISE EXCEPTION 'event is not open for registration' USING ERRCODE = 'check_violation';
  END IF;
  IF cap IS NOT NULL THEN
    SELECT count(*) INTO taken FROM advising_event_registrations r
     WHERE r.event_id = NEW.event_id AND r.status IN ('registered', 'attended') AND r.id <> NEW.id;
    IF taken >= cap THEN
      RAISE EXCEPTION 'event is full' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER advising_event_registrations_capacity
  BEFORE INSERT OR UPDATE OF status ON advising_event_registrations
  FOR EACH ROW EXECUTE FUNCTION advising_event_capacity_check();
--> statement-breakpoint
-- Relationship transitions, enforced in the database as well as in the server actions (the 0016
-- UPDATE policy lets either party write `status`): declined and ended are final, and only the
-- party who did not send a pending request may accept or decline it.
CREATE OR REPLACE FUNCTION advising_relationship_transition() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  me text := app_current_user_id();
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;
  IF OLD.status IN ('declined', 'ended') THEN
    RAISE EXCEPTION 'a closed advising relationship cannot be reopened; send a new request'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status = 'pending' THEN
    RAISE EXCEPTION 'an advising relationship cannot return to pending' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status IN ('active', 'declined') THEN
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'only a pending request can be answered' USING ERRCODE = 'check_violation';
    END IF;
    IF me IS NOT NULL AND ((OLD.requested_by = 'student' AND me <> OLD.advisor_id)
                           OR (OLD.requested_by = 'advisor' AND me <> OLD.student_id)) THEN
      RAISE EXCEPTION 'only the other party can answer this request' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER advising_relationships_transition
  BEFORE UPDATE OF status ON advising_relationships
  FOR EACH ROW EXECUTE FUNCTION advising_relationship_transition();
