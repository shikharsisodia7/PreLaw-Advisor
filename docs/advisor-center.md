# Prelaw Advisor Center (human advisors)

A place for students to work with human prelaw advisors: connect, choose what to share,
book appointments, attend events and read resources. It is separate from the AI advisor at
`/advisor`, which it does not touch.

## Roles

| Role                    | Who                         | Can                                                                                                                                            |
| ----------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Student                 | any signed-in user          | connect to advisors, answer invitations, grant and revoke sharing, request appointments, register for events                                   |
| `peer_advisor`          | row in `advisor_profiles`   | the Advisor Portal: roster, invitations by email, read what students shared, notes, appointments, events, resources, cohort report             |
| `faculty_advisor`       | row in `advisor_profiles`   | the same as a peer advisor                                                                                                                     |
| `faculty_administrator` | row in `advisor_profiles`   | the same, plus the institution aggregate report                                                                                                |
| Platform administrator  | `user_roles.role = 'admin'` | `/admin/advisors`: grant, update, deactivate and reactivate advisor roles, replace invite codes. No access to student records via this feature |

Only a platform administrator creates advisor profiles (`prelaw_app_user` has no INSERT on
`advisor_profiles`). Every change is written to `admin_audit_log` (`advisor_role_granted`,
`advisor_role_updated`, `advisor_deactivated`, `advisor_reactivated`,
`advisor_invite_code_regenerated`). Invite codes are 10 characters from A–Z and 0–9, drawn with
`crypto.randomInt` (`src/lib/advising/invite.ts`).

## Privacy model

Defined in `drizzle/0016_advising.sql` and extended in `drizzle/0018_advising_reports.sql`,
`drizzle/0024_advising_invitations.sql`, `drizzle/0025_appointment_time_zone.sql` and
`drizzle/0027_invitation_token.sql`.

1. **Connecting shares nothing.** A student connects by invite code or from the directory
   (advisors who set `listed_in_directory`; invite codes are never shown there), and the advisor
   accepts or declines. Or an advisor invites the student's email address and the student
   accepts or declines (see [Invitations by email](#invitations-by-email)).
2. **The student grants one scope or item at a time**: `profile`, `lsat`, `saved_schools`,
   `applications`, `deadlines`, `progress`, or one `essay` / one `document`. The sharing page
   lists, in plain language, exactly what the advisor will see for each scope
   (`SCOPE_INFO` in `src/lib/advising/scopes.ts`; the advisor's student page renders only those
   fields). The `lsat` scope covers every test score the student entered: LSAT attempts, and
   official GRE, JD-Next and MPRE rows, each in its own table (JD-Next on its own 400–1,000
   scale, never with the LSAT).
3. **The database decides visibility.** Student tables have SELECT-only `*_advisor_share`
   policies that call `app_has_share(owner, scope, item)`: true only for an active advisor with
   an active relationship and an unrevoked grant. Advisors have no INSERT, UPDATE or DELETE on
   student data.
4. **Every grant and revocation is logged** by a trigger into `advisor_sharing_events`, which is
   append-only (a trigger refuses UPDATE; `prelaw_app_user` has no INSERT/UPDATE/DELETE on it). A
   revoked grant cannot be un-revoked.
5. **Ending or declining a relationship revokes every grant** (trigger). Deactivating an advisor
   hides everything at once (`app_has_active_relationship` requires an active profile).

All advisor reads run through `withUserScope(advisor.id, …)` (`src/server/advising.ts`), and
queries also filter by the student id because an advisor is a user too. Student names and
emails are read from `auth_user` only for ids that came from `advising_relationships` under the
advisor's own scope (pending or active), so an event host sees names only for registrants who are
connected to them.

### Transition rules

Pure functions in `src/lib/advising/rules.ts`, applied by every action:

- Relationships: only the party who did not send a pending request accepts or declines it; the
  sender may withdraw; either party ends an active one; declined and ended are final (a new
  request creates a new relationship with nothing shared). `0018` adds a trigger that enforces
  the same rules in the database, because the 0016 UPDATE policy lets either party write
  `status`.
- Invitations: pending → accepted | declined (the invited student, with the link, before it
  expires) |
  withdrawn (the advisor, also from declined) | expired (30 days after creation). Accepted,
  withdrawn and expired are final, and declined is final for the student. Enforced by the guard
  trigger in `0024`.
- Appointments: requested → confirmed (advisor; start time required) | declined (advisor) |
  cancelled (either); confirmed → confirmed (reschedule) | completed (advisor, after it starts) |
  cancelled. Declined, cancelled and completed are final.
- Events: draft → published | cancelled; published → cancelled. Only drafts can be deleted.
  Registration needs a published event that has not started and has room; capacity is enforced
  by a trigger that locks the event row (`0018`).
- Attendance: once a published event has started, the host marks a registrant attended or undoes
  it (`setAttendance`, buttons on `/advisor-portal/events/[id]`), only for students with an active
  connection to the host. A registrant can only cancel or re-register, never mark attendance, and
  cannot change a recorded attendance. Both rules are enforced by the guard trigger and host
  policy in `0023_event_attendance.sql`. Unconnected registrants stay anonymous, so their
  attendance is not recorded.

### Essay comments

Defined in `drizzle/0037_jd_next_essay_comments.sql`. An advisor can comment on a saved version
of an essay the student shares with them (`/advisor-portal/students/[id]`, under each shared
essay; the form targets the latest version). The student sees every comment in the essay editor
(`/essays/[id]`, "Advisor comments"), each marked with the version it was made on and whether that
is an earlier version, and marks it resolved or reopens it.

- `essay_version_comments` rows belong to the student (`user_id`) and record the advisor
  (`author_id`) and their display name at the time (`author_name`, set by a trigger). A composite
  foreign key to `essay_versions (id, essay_id, user_id)` stops a comment pointing at another
  student's essay or at a version of a different essay.
- The advisor reads and inserts only their own comments, and only while
  `app_has_share(student, 'essay', essay_id)` is true. A second advisor connected to the same
  student never sees them. Revoking the essay or ending the connection hides them from the
  advisor on the next request; `addEssayComment` reads the version under the advisor's scope
  first and answers "This essay is not shared with you."
- The student may update only `resolved_at` and `resolved_by` (column grant). Nobody under the
  app role can edit a comment's text or delete a comment, so the comments stay with the student
  after sharing ends. Deleting the essay itself (the student's own action) removes its versions
  and their comments.
- Tests: `tests/integration/essay-comments.test.ts` (all checks as `prelaw_app_user` through
  `withUserScope`) and the round trip in `tests/e2e/advising.spec.ts`.

### Documents

`src/lib/storage.ts` `createDownloadUrl` and `/api/documents/[id]/download` accept the owner or an
advisor for whom `app_has_share(owner, 'document', id)` is true (`documentReadableBy`), on top of
RLS. Signed URLs stay bound to the requesting user and expire after 60 seconds. With the database
or local driver the route re-checks access when the signed URL is used, so a revoked grant fails
even with a link already issued. With the S3 driver a presigned URL already issued keeps working
until it expires (at most 60 seconds); no new URL can be issued after revocation.

## Invitations by email

An active advisor invites a student at `/advisor-portal/invitations` by typing an email address
and an optional message (up to 500 characters). PreLaw Advisor sends no email. Saving gives the
advisor a one-time link, `/advising/invitations/<token>`, shown once on that page with a copy
button, which the advisor sends to the student themselves (for example from their institutional
email). Two things must hold: the advisor never learns which addresses have accounts, and only
the real owner of the address can act on the invitation.

**One-time link (`0027`).** The token is 32 random bytes (`crypto.randomBytes`, base64url,
`src/lib/advising/invitation-token.ts`). Only its SHA-256 hex digest is stored
(`advising_invitations.token_hash`). The token is never logged, never put in a redirect or flash
message, and never shown again: the advisor's list says "Link shown once at creation", and the
advisor can withdraw and invite again to get a new link. The student's page looks the
invitation up with `app_invitation_by_token(token)`, which hashes the token in the database and
returns a row only when it matches a **pending, unexpired** invitation **addressed to the
signed-in account's email** from an active advisor. Anything else (unknown, used, withdrawn,
expired, or another account's link) is the same 404 with one message, "This invitation link is
not valid for your account" (`not-found.tsx` beside the page; the lookup runs in
`generateMetadata`, and there is no `loading.tsx` above the route, so the 404 status is sent
before streaming). Accept and Decline on that page call `app_accept_advising_invitation(token)`
and `app_decline_advising_invitation(token)`, which re-check all of this under a row lock and
raise the same generic error for every failure. No token, no acceptance: `prelaw_app_user` has
no privileges on `advising_invitations` at all, and `/advising` no longer lists invitations
(it tells the student to open the link their advisor sent).

This closes the unverified-email impostor problem. Production has no email provider, so no
account is verified, and someone could sign up with a student's address. Without the link, which
only the advisor and the person they sent it to have, that account sees nothing and can accept
nothing. The link also only works for the account with the invited address, so a forwarded or
leaked link is useless to anyone else.

**No account enumeration.**

- **Same answer either way.** The advisor creates, lists and withdraws only through SECURITY
  DEFINER functions (`app_create_advising_invitation`, `app_advisor_invitations`,
  `app_withdraw_advising_invitation`) whose results never depend on whether an account uses the
  address. Creating returns `created` (with a fresh random link), `already_invited` (an open
  invitation for that address exists; no new link), `limit` or `self`.
- **A decline looks like silence.** `app_advisor_invitations()` masks the status in the database:
  pending and declined both read **Waiting** until the invitation expires, then **Expired**.
  `responded_at` is never returned, re-inviting a declined address answers `already_invited`
  just like an unanswered one, and withdrawing works on both.
- **No name before acceptance.** The list shows only the email the advisor typed. The student's
  id comes back only once the invitation is accepted, and the name only while the connection is
  open.

**Accepting.** `app_accept_advising_invitation(token)` creates an **active** relationship with
`requested_by = 'advisor'` and no grants (connecting shares nothing). If the student already
sent that advisor a pending request, it activates that request instead. The link then stops
working.

**Limits and checks.** One open (pending or declined) invitation per advisor and address, at most
50 open per advisor (checked under an advisory lock in the create function, the only insert
path), expiry 30 days after creation (a CHECK constraint), and the `0024` guard trigger on every
status change. The actions never log the address or the token and never read `auth_user` for an
invitation. Invitations created before `0027` have no token hash and can never be accepted;
advisors can withdraw them.

**Residual exposure.** The token is in the link's path, so it appears in the hosting platform's
request logs and the student's browser history. Anyone holding the link still needs to be signed
in to the account with the invited address. The page sets a `no-referrer` referrer policy (a `<meta name="referrer">` tag), so following a link from it does not send the URL.

## Appointment time zones

`advising_appointments.time_zone` (nullable; a CHECK allows only the zones in `TIME_ZONES`,
`src/lib/advising/time.ts`) records the zone an appointment is shown in. A student picks the zone
their preferred times are in when requesting; when the advisor confirms or reschedules, the zone
the advisor scheduled in replaces it, and both sides then see the time in that zone with its
label. The confirm form defaults to the stored zone. Rows created before `0025` have no zone;
they render in `NEXT_PUBLIC_DEFAULT_TIME_ZONE`, marked "site default", and the page says so
(`appointmentZone()`).

A student may also give a preferred day (`advising_appointments.preferred_date`, `0041`). It is
date-only and must be today or later in the student's zone. While the request is unconfirmed, the
student's calendar shows it on that day as an "Unconfirmed appointment" with no time, and the
calendar export writes it as an all-day `STATUS:TENTATIVE` event that says it is not a booking.
Once the advisor confirms, the timed appointment replaces it (same event UID). The advisor sees
the preferred day with the request; the day is kept after confirmation as a record of the ask.

## Reports and small-cell suppression

- **Cohort report** (every advisor): distinct-student counts computed only from rows the advisor
  can read under RLS: connected students, students sharing each scope, highest official
  completed LSAT in bands (students sharing LSAT history only), students per application status
  (students sharing applications only), students per appointment status.
- **Institution report** (`faculty_administrator` only): `app_institution_report()` (SECURITY
  DEFINER, `0018`) aggregates the same measures across active advisors whose `institution`
  matches the caller's (ignoring case and leading or trailing spaces), using only data students shared with one
  of those advisors. It returns no names, ids or text, and returns NULL for any count below 5.
  `0018` revokes advisors' UPDATE on `institution`, so only a platform administrator can move an
  advisor into an institution's report.
- **Suppression** (`src/lib/advising/suppression.ts`, k = 5): any count below 5, including zero,
  is shown as "Fewer than 5 — hidden to protect privacy". If exactly one cell in a table would be
  hidden, the next smallest is hidden too, and a table whose total is below 5 is hidden entirely.
- **CSV export** (`/advisor-portal/reports/export?scope=cohort|institution`) contains the
  suppressed aggregate table only.

## Routes

Student (`src/app/(workspace)/advising`): `/advising` (connections, invite code, directory, past
connections), `/advising/invitations/[token]` (one advisor invitation, by its one-time link; a
generic 404 otherwise), `/advising/sharing` (what each advisor sees, full history),
`/advising/sharing/[advisorId]` (choose scopes, essays, documents; revoke), `/advising/appointments`,
`/advising/events`, `/advising/resources` (published resources and notes shared with the student).

Advisor (`src/app/advisor-portal`, own layout; every page calls `requireAdvisorPage`):
`/advisor-portal` (requests, the most recent connected students with scope chips, upcoming
appointments, recent sharing changes), `/advisor-portal/students` (every connected student and
what each shares; `?q=` searches names, emails and shared categories of connected students only),
`/advisor-portal/students/[id]` (404 without an active relationship; each
section says "Shared since" or "Not shared"), `/advisor-portal/students/[id]/print` (printable
advising summary) and `/advisor-portal/students/[id]/readiness` (printable application-readiness
report: applications by stage with open checklist items, overdue and next-60-day deadlines by
calendar date, highest completed official LSAT),
`/advisor-portal/invitations`, `/advisor-portal/appointments`, `/advisor-portal/events`, `/advisor-portal/events/[id]`,
`/advisor-portal/resources`, `/advisor-portal/profile`, `/advisor-portal/reports`.

Admin: `/admin/advisors`.

## Printable summaries

Both printouts read `getAdvisorStudent` on every request (no cache), so they contain exactly
what the student shares at that moment: a section whose scope is not granted prints "Not shared
by the student" and no data. The summary lists shared essays by title, status and word count
(never their text) and only notes marked shared with the student; advisor-only notes are left
out. "Print or save as PDF" uses the browser's dialog, and the portal tabs are hidden in print.

## Revocation is immediate

There is no cache between a grant and an advisor's page: every portal page is
`force-dynamic` and reads under `withUserScope(advisor)`, where `app_has_share` is evaluated by
the database on each query. `tests/integration/advising-access.test.ts` proves it per scope
(granted: rows visible to `prelaw_app_user` and in the loader; revoked: zero rows and a null
section on the very next call), for the single-grant Revoke button, for both printouts, and for
an ended connection (404). `tests/e2e/advising.spec.ts` does the same through the browser: the
student revokes, and the advisor's next load shows "Not shared"; the student ends the
connection, and the advisor's next load is a 404.

## Tests

- `tests/unit/advising.test.ts`: transition rules, grant diff, suppression, report building,
  invite codes, time-zone conversion, CSV escaping, invitation input and advisor-facing text, link tokens (format, randomness, hash parity with Postgres),
  appointment zone fallback and rendering, and the `0025` zone list matching `TIME_ZONES`.
- `tests/integration/advising.test.ts` (real Postgres with RLS): role enforcement, sharing grants,
  revocation, student privacy, advisor never writes, another advisor sees nothing, document
  download (granted, ungranted, revoked with a live link, replayed by another user), essay grant
  scope, relationship end revokes grants, append-only log, appointments, events and capacity,
  notes, deactivation, and suppression in both reports. Invitations: identical advisor result
  for an address with and without an account (apart from the random link), only the token's
  SHA-256 stored, no table access and no listing by email, no name before acceptance, a link
  shown only to the invited account, the same generic answer for an unknown, malformed,
  wrong-account, withdrawn or expired link, the database refusing acceptance with no token, a
  wrong token, the hash or the wrong account, a link working once, a decline (by link only)
  indistinguishable from waiting until both expire, activation of a pending request, and the
  50-invitation limit. Appointment zones: stored on request and confirm, invalid zones refused by
  Zod and by the CHECK constraint.

```bash
npx vitest run --project unit tests/unit/advising.test.ts
env -u DATABASE_URL TEST_DATABASE_URL=postgres://prelaw:prelaw@localhost:55432/prelaw_test_advising \
  npx vitest run --project integration tests/integration/advising.test.ts
```
