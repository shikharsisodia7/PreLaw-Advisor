-- Advising events: hosts mark attendance; students cannot mark themselves attended.
-- Additive: one policy, one guard trigger. 0016's self policy (FOR ALL) let a registrant write
-- any status on their own row, including 'attended'; the guard below closes that.
CREATE POLICY advising_event_registrations_host_attendance ON advising_event_registrations
  FOR UPDATE TO prelaw_app_user
  USING (
    EXISTS (SELECT 1 FROM advising_events e
             WHERE e.id = event_id AND e.created_by = app_current_user_id())
    AND app_is_active_advisor(app_current_user_id())
    AND app_has_active_relationship(user_id, app_current_user_id()))
  WITH CHECK (
    EXISTS (SELECT 1 FROM advising_events e
             WHERE e.id = event_id AND e.created_by = app_current_user_id())
    AND app_is_active_advisor(app_current_user_id())
    AND app_has_active_relationship(user_id, app_current_user_id()));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION advising_event_registration_guard() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid text := app_current_user_id();
  ev_status text;
  ev_start timestamptz;
BEGIN
  -- Owner-connection maintenance (no user scope) is not restricted here.
  IF uid IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'registered' THEN
      RAISE EXCEPTION 'a new registration must be registered' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.event_id <> OLD.event_id OR NEW.user_id <> OLD.user_id THEN
    RAISE EXCEPTION 'a registration cannot move to another event or person'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;
  IF uid = OLD.user_id THEN
    -- The registrant may cancel or re-register, never record attendance.
    IF (OLD.status, NEW.status) IN (('registered', 'cancelled'), ('cancelled', 'registered')) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'only the host records attendance' USING ERRCODE = 'check_violation';
  END IF;
  -- Anyone else reaching this point passed the host policy.
  IF (OLD.status, NEW.status) NOT IN (('registered', 'attended'), ('attended', 'registered')) THEN
    RAISE EXCEPTION 'the host can only mark or unmark attendance' USING ERRCODE = 'check_violation';
  END IF;
  SELECT e.status, e.starts_at INTO ev_status, ev_start FROM advising_events e WHERE e.id = NEW.event_id;
  IF ev_status IS DISTINCT FROM 'published' OR ev_start > now() THEN
    RAISE EXCEPTION 'attendance can be recorded once a published event has started'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS advising_event_registrations_guard ON advising_event_registrations;
--> statement-breakpoint
CREATE TRIGGER advising_event_registrations_guard
  BEFORE INSERT OR UPDATE ON advising_event_registrations
  FOR EACH ROW EXECUTE FUNCTION advising_event_registration_guard();
