-- Advisor invitations: a one-time link token is required to see, accept or decline (2026-12).
-- Additive: one column, one index, new functions. No data is removed.
--
-- 0024 matched an invitation to a student by account email alone. With no email provider no
-- account is verified, so anyone who signed up with a student's address could read the
-- invitation and accept it. Now:
--   * The advisor's create call stores only the SHA-256 (hex) of a random token; the app shows
--     the link once, to the advisor, who sends it to the student themselves.
--   * The student sees, accepts or declines an invitation only through functions that take the
--     raw token, hash it here and compare it, and that also require the invitation to be
--     pending, unexpired and addressed to the caller's account email. Every failure is the same
--     generic error (no_data_found), so a link reveals nothing about why it does not work.
--   * prelaw_app_user loses SELECT and UPDATE on advising_invitations (and the 0024 recipient
--     policies are dropped), so nothing is listed or answered by email match alone.
--   * The 0024 create and accept functions, which took no token, are dropped: they existed only
--     in 0024 and hold no data.

ALTER TABLE advising_invitations ADD COLUMN token_hash text;
--> statement-breakpoint
ALTER TABLE advising_invitations ADD CONSTRAINT advising_invitations_token_hash
  CHECK (token_hash IS NULL OR token_hash ~ '^[0-9a-f]{64}$');
--> statement-breakpoint
CREATE UNIQUE INDEX advising_invitations_token_uq ON advising_invitations (token_hash)
  WHERE token_hash IS NOT NULL;
--> statement-breakpoint
REVOKE SELECT, UPDATE ON advising_invitations FROM prelaw_app_user;
--> statement-breakpoint
DROP POLICY IF EXISTS advising_invitations_recipient_read ON advising_invitations;
--> statement-breakpoint
DROP POLICY IF EXISTS advising_invitations_recipient_answer ON advising_invitations;
--> statement-breakpoint
DROP FUNCTION IF EXISTS app_create_advising_invitation(text, text);
--> statement-breakpoint
DROP FUNCTION IF EXISTS app_accept_advising_invitation(uuid);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_invitation_token_hash(token text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN token ~ '^[A-Za-z0-9_-]{43}$'
              THEN encode(sha256(convert_to(token, 'UTF8')), 'hex') END
$$;
--> statement-breakpoint
-- Same outcomes as 0024 ('created' | 'already_invited' | 'limit' | 'self'), none of which
-- depends on whether an account uses the address. The hash is stored only when created.
CREATE OR REPLACE FUNCTION app_create_advising_invitation(invitee text, note text, link_token_hash text)
  RETURNS text
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me text := app_current_user_id();
  addr text := lower(btrim(invitee));
  open_count integer;
BEGIN
  IF me IS NULL OR NOT app_is_active_advisor(me) THEN
    RAISE EXCEPTION 'only an active advisor can invite students' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF link_token_hash IS NULL OR link_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'an invitation needs a link token' USING ERRCODE = 'check_violation';
  END IF;
  IF addr = app_current_user_email() THEN
    RETURN 'self';
  END IF;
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
  INSERT INTO advising_invitations (advisor_id, email, message, token_hash)
  VALUES (me, addr, nullif(btrim(note), ''), link_token_hash);
  RETURN 'created';
END
$$;
--> statement-breakpoint
-- The invitation behind a link, for the signed-in student: one row only when the token matches,
-- the invitation is pending and unexpired, it is addressed to the caller's account email, and
-- the advisor is active. Otherwise no row, whatever the reason.
CREATE OR REPLACE FUNCTION app_invitation_by_token(token text)
  RETURNS TABLE (id uuid, message text, created_at timestamptz, expires_at timestamptz,
                 advisor_id text, advisor_name text, advisor_role text, advisor_title text,
                 advisor_institution text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.id, i.message, i.created_at, i.expires_at,
         p.user_id, p.display_name, p.role, p.title, p.institution
    FROM advising_invitations i
    JOIN advisor_profiles p ON p.user_id = i.advisor_id AND p.status = 'active'
   WHERE app_current_user_id() IS NOT NULL
     AND i.token_hash IS NOT NULL
     AND i.token_hash = app_invitation_token_hash(token)
     AND i.email = app_current_user_email()
     AND i.status = 'pending'
     AND i.expires_at > now()
     AND i.advisor_id <> app_current_user_id()
$$;
--> statement-breakpoint
-- Lock and return the invitation id for a valid link, or raise the one generic error.
CREATE OR REPLACE FUNCTION app_claim_invitation_token(token text) RETURNS uuid
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv_id uuid;
BEGIN
  SELECT i.id INTO inv_id
    FROM advising_invitations i
   WHERE app_current_user_id() IS NOT NULL
     AND i.token_hash IS NOT NULL
     AND i.token_hash = app_invitation_token_hash(token)
     AND i.email = app_current_user_email()
     AND i.status = 'pending'
     AND i.expires_at > now()
     AND i.advisor_id <> app_current_user_id()
     AND app_is_active_advisor(i.advisor_id)
   FOR UPDATE;
  IF inv_id IS NULL THEN
    RAISE EXCEPTION 'this invitation link is not valid for your account' USING ERRCODE = 'no_data_found';
  END IF;
  RETURN inv_id;
END
$$;
--> statement-breakpoint
-- Accept by link: creates (or activates) an ACTIVE relationship with requested_by = 'advisor'
-- and no grants, and marks the invitation accepted. No token, no acceptance.
CREATE OR REPLACE FUNCTION app_accept_advising_invitation(token text) RETURNS uuid
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me text := app_current_user_id();
  inv_id uuid;
  inv advising_invitations%ROWTYPE;
  rel advising_relationships%ROWTYPE;
  rel_id uuid;
BEGIN
  inv_id := app_claim_invitation_token(token);
  SELECT * INTO inv FROM advising_invitations WHERE id = inv_id;
  SELECT * INTO rel FROM advising_relationships r
   WHERE r.student_id = me AND r.advisor_id = inv.advisor_id AND r.status IN ('pending', 'active')
   FOR UPDATE;
  IF FOUND THEN
    rel_id := rel.id;
    IF rel.status = 'pending' THEN
      -- Both sides asked for the connection; see 0024 for why this update runs unscoped.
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
-- Decline by link. The advisor keeps seeing it as waiting until it expires (0024).
CREATE OR REPLACE FUNCTION app_decline_advising_invitation(token text) RETURNS void
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv_id uuid := app_claim_invitation_token(token);
BEGIN
  UPDATE advising_invitations
     SET status = 'declined', responded_at = now()
   WHERE id = inv_id;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_invitation_token_hash(text), app_create_advising_invitation(text, text, text),
  app_invitation_by_token(text), app_claim_invitation_token(text),
  app_accept_advising_invitation(text), app_decline_advising_invitation(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_create_advising_invitation(text, text, text), app_invitation_by_token(text),
  app_accept_advising_invitation(text), app_decline_advising_invitation(text) TO prelaw_app_user;
