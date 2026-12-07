-- Advisor-initiated invitations without account enumeration (2026-12). Additive only.
--
-- An active advisor types a student's email. The invitation is stored against that email, and
-- the advisor's view of it never depends on whether an account uses the address:
--   * prelaw_app_user has no INSERT and no advisor SELECT policy on advising_invitations. The
--     advisor creates, lists and withdraws invitations only through the SECURITY DEFINER
--     functions below, which return the same results for an address with or without an account.
--   * app_advisor_invitations() masks the status: a declined invitation reads 'waiting' until it
--     expires, then 'expired', exactly like one nobody answered. responded_at is never returned.
--     The student's id is returned only after the student accepts.
--   * The student sees (RLS) only invitations whose email equals their own account email
--     (app_current_user_email(), SECURITY DEFINER, because prelaw_app_user cannot read
--     auth_user), and may only move a pending, unexpired one to 'declined' or 'accepted'.
--     Accepting goes through app_accept_advising_invitation(), which creates an ACTIVE
--     relationship with requested_by = 'advisor'. Connecting shares nothing: no grant is created.
--   * A guard trigger enforces the allowed transitions for every user-scoped write.
--   * Limits: one open (pending or declined) invitation per advisor and email; at most 50 open
--     invitations per advisor; invitations expire 30 days after they are created.
--
-- The email is matched whether or not auth_user.email_verified is true. Better Auth requires
-- verification only when an email provider is configured (src/lib/auth.ts), and then an
-- unverified account cannot sign in at all; without a provider no account is ever verified, so
-- requiring it would hide every invitation. See docs/advisor-center.md for the residual risk.

CREATE TABLE advising_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advisor_id text NOT NULL REFERENCES advisor_profiles(user_id) ON DELETE CASCADE,
  email text NOT NULL,
  message text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  responded_at timestamptz,
  relationship_id uuid REFERENCES advising_relationships(id) ON DELETE SET NULL,
  CONSTRAINT advising_invitations_status CHECK (status in ('pending','accepted','declined','withdrawn','expired')),
  CONSTRAINT advising_invitations_email CHECK (
    email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 254 AND email ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
  CONSTRAINT advising_invitations_message_len CHECK (message IS NULL OR char_length(message) BETWEEN 1 AND 500),
  CONSTRAINT advising_invitations_expiry CHECK (expires_at = created_at + interval '30 days'),
  CONSTRAINT advising_invitations_responded CHECK (status NOT IN ('accepted','declined') OR responded_at IS NOT NULL)
);
--> statement-breakpoint
-- Declined counts as open, so re-inviting a declined address gives the same answer as
-- re-inviting one that has not responded.
CREATE UNIQUE INDEX advising_invitations_open_uq ON advising_invitations (advisor_id, email)
  WHERE status IN ('pending','declined');
--> statement-breakpoint
CREATE INDEX advising_invitations_email_idx ON advising_invitations (email) WHERE status = 'pending';
--> statement-breakpoint
CREATE INDEX advising_invitations_advisor_idx ON advising_invitations (advisor_id, created_at);
--> statement-breakpoint
-- The signed-in user's own account email, lower-cased. Returns nothing about anyone else.
CREATE OR REPLACE FUNCTION app_current_user_email() RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT lower(btrim(u.email)) FROM auth_user u WHERE u.id = app_current_user_id()
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_current_user_email() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_current_user_email() TO prelaw_app_user;
--> statement-breakpoint
-- ── Transition guard (every user-scoped UPDATE, including those made inside the functions) ──
CREATE OR REPLACE FUNCTION advising_invitation_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  uid text := app_current_user_id();
BEGIN
  -- Owner-connection maintenance (no user scope) is not restricted here.
  IF uid IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.id <> OLD.id OR NEW.advisor_id <> OLD.advisor_id OR NEW.email <> OLD.email
     OR NEW.message IS DISTINCT FROM OLD.message OR NEW.created_at <> OLD.created_at
     OR NEW.expires_at <> OLD.expires_at THEN
    RAISE EXCEPTION 'an invitation cannot be edited' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;
  IF OLD.status NOT IN ('pending', 'declined') THEN
    RAISE EXCEPTION 'this invitation is closed' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status = 'withdrawn' THEN
    IF uid <> OLD.advisor_id THEN
      RAISE EXCEPTION 'only the advisor can withdraw an invitation' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.status = 'expired' THEN
    IF OLD.expires_at > now() THEN
      RAISE EXCEPTION 'this invitation has not expired' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.status IN ('accepted', 'declined') THEN
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'only a pending invitation can be answered' USING ERRCODE = 'check_violation';
    END IF;
    IF app_current_user_email() IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'only the invited person can answer this invitation' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.expires_at <= now() THEN
      RAISE EXCEPTION 'this invitation has expired' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'accepted' AND NOT EXISTS (
      SELECT 1 FROM advising_relationships r
       WHERE r.student_id = uid AND r.advisor_id = OLD.advisor_id AND r.status = 'active') THEN
      RAISE EXCEPTION 'accepting an invitation requires an active connection' USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    RAISE EXCEPTION 'an invitation cannot return to %', NEW.status USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER advising_invitations_guard
  BEFORE UPDATE ON advising_invitations
  FOR EACH ROW EXECUTE FUNCTION advising_invitation_guard();
--> statement-breakpoint
-- ── Advisor functions ───────────────────────────────────────────────────────────────────────
-- Returns 'created', 'already_invited' (an open invitation for this address exists), 'limit'
-- (50 open invitations) or 'self'. None of these depends on whether an account uses the address.
CREATE OR REPLACE FUNCTION app_create_advising_invitation(invitee text, note text DEFAULT NULL) RETURNS text
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me text := app_current_user_id();
  addr text := lower(btrim(invitee));
  open_count integer;
BEGIN
  IF me IS NULL OR NOT app_is_active_advisor(me) THEN
    RAISE EXCEPTION 'only an active advisor can invite students' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF addr = app_current_user_email() THEN
    RETURN 'self';
  END IF;
  -- Serialize one advisor's invitations so the limit cannot be raced.
  PERFORM pg_advisory_xact_lock(hashtext('advising_invitations:' || me));
  UPDATE advising_invitations SET status = 'expired'
   WHERE advisor_id = me AND status IN ('pending', 'declined') AND expires_at <= now();
  IF EXISTS (SELECT 1 FROM advising_invitations i
              WHERE i.advisor_id = me AND i.email = addr AND i.status IN ('pending', 'declined')) THEN
    RETURN 'already_invited';
  END IF;
  SELECT count(*) INTO open_count FROM advising_invitations i
   WHERE i.advisor_id = me AND i.status IN ('pending', 'declined');
  IF open_count >= 50 THEN
    RETURN 'limit';
  END IF;
  INSERT INTO advising_invitations (advisor_id, email, message)
  VALUES (me, addr, nullif(btrim(note), ''));
  RETURN 'created';
END
$$;
--> statement-breakpoint
-- The advisor's own invitations with a masked status: 'waiting' | 'accepted' | 'withdrawn' |
-- 'expired'. A declined invitation is indistinguishable from an unanswered one.
CREATE OR REPLACE FUNCTION app_advisor_invitations()
  RETURNS TABLE (id uuid, email text, message text, display_status text,
                 created_at timestamptz, expires_at timestamptz, student_id text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.id, i.email, i.message,
         CASE
           WHEN i.status = 'accepted' THEN 'accepted'
           WHEN i.status = 'withdrawn' THEN 'withdrawn'
           WHEN i.status = 'expired' OR i.expires_at <= now() THEN 'expired'
           ELSE 'waiting'
         END,
         i.created_at, i.expires_at,
         CASE WHEN i.status = 'accepted' THEN r.student_id END
    FROM advising_invitations i
    LEFT JOIN advising_relationships r ON r.id = i.relationship_id
   WHERE app_current_user_id() IS NOT NULL AND i.advisor_id = app_current_user_id()
   ORDER BY i.created_at DESC
   LIMIT 500
$$;
--> statement-breakpoint
-- Withdraw an open, unexpired invitation (pending OR declined, so the answer is the same).
CREATE OR REPLACE FUNCTION app_withdraw_advising_invitation(invitation uuid) RETURNS boolean
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me text := app_current_user_id();
BEGIN
  IF me IS NULL THEN
    RETURN false;
  END IF;
  UPDATE advising_invitations SET status = 'withdrawn'
   WHERE id = invitation AND advisor_id = me
     AND status IN ('pending', 'declined') AND expires_at > now();
  RETURN FOUND;
END
$$;
--> statement-breakpoint
-- ── Student: accept ─────────────────────────────────────────────────────────────────────────
-- Creates (or activates) the relationship and marks the invitation accepted, atomically.
-- prelaw_app_user cannot insert a relationship as requested_by = 'advisor' for itself, so this
-- runs as the owner after checking that the invitation is addressed to the caller's email, is
-- pending and unexpired, and that the advisor is active. No sharing grant is created.
CREATE OR REPLACE FUNCTION app_accept_advising_invitation(invitation uuid) RETURNS uuid
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me text := app_current_user_id();
  my_email text := app_current_user_email();
  inv advising_invitations%ROWTYPE;
  rel advising_relationships%ROWTYPE;
  rel_id uuid;
BEGIN
  IF me IS NULL OR my_email IS NULL THEN
    RAISE EXCEPTION 'invitation not found' USING ERRCODE = 'no_data_found';
  END IF;
  SELECT * INTO inv FROM advising_invitations i
   WHERE i.id = invitation AND i.email = my_email
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invitation not found' USING ERRCODE = 'no_data_found';
  END IF;
  IF inv.status <> 'pending' OR inv.expires_at <= now() THEN
    RAISE EXCEPTION 'this invitation is no longer open' USING ERRCODE = 'check_violation';
  END IF;
  IF inv.advisor_id = me THEN
    RAISE EXCEPTION 'you cannot accept your own invitation' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT app_is_active_advisor(inv.advisor_id) THEN
    RAISE EXCEPTION 'this advisor is no longer active' USING ERRCODE = 'check_violation';
  END IF;
  SELECT * INTO rel FROM advising_relationships r
   WHERE r.student_id = me AND r.advisor_id = inv.advisor_id AND r.status IN ('pending', 'active')
   FOR UPDATE;
  IF FOUND THEN
    rel_id := rel.id;
    IF rel.status = 'pending' THEN
      -- Both sides have now asked for the connection. The 0018 transition trigger lets only the
      -- non-requesting party answer a pending request, so this one update runs without a user
      -- scope (as owner maintenance), then the caller's scope is restored.
      PERFORM set_config('app.user_id', '', true);
      UPDATE advising_relationships
         SET status = 'active', responded_at = now(), updated_at = now()
       WHERE id = rel.id;
      PERFORM set_config('app.user_id', me, true);
    END IF;
  ELSE
    INSERT INTO advising_relationships (student_id, advisor_id, status, requested_by, message, responded_at)
    VALUES (me, inv.advisor_id, 'active', 'advisor', inv.message, now())
    RETURNING id INTO rel_id;
  END IF;
  UPDATE advising_invitations
     SET status = 'accepted', responded_at = now(), relationship_id = rel_id
   WHERE id = inv.id;
  RETURN rel_id;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_create_advising_invitation(text, text), app_advisor_invitations(),
  app_withdraw_advising_invitation(uuid), app_accept_advising_invitation(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_create_advising_invitation(text, text), app_advisor_invitations(),
  app_withdraw_advising_invitation(uuid), app_accept_advising_invitation(uuid) TO prelaw_app_user;
--> statement-breakpoint
-- ── Grants and policies: the recipient only ─────────────────────────────────────────────────
GRANT SELECT ON advising_invitations TO prelaw_app_user;
--> statement-breakpoint
GRANT UPDATE (status, responded_at) ON advising_invitations TO prelaw_app_user;
--> statement-breakpoint
ALTER TABLE advising_invitations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY advising_invitations_recipient_read ON advising_invitations FOR SELECT TO prelaw_app_user
  USING (email = app_current_user_email());
--> statement-breakpoint
CREATE POLICY advising_invitations_recipient_answer ON advising_invitations FOR UPDATE TO prelaw_app_user
  USING (email = app_current_user_email() AND status = 'pending')
  WITH CHECK (email = app_current_user_email() AND status IN ('accepted', 'declined'));
