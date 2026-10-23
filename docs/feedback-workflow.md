# Advisor feedback workflow

How feedback from advisors (for example screen-recorded walkthroughs, meeting notes and shared
source documents) becomes tracked work, and how it is checked before the next student pilot.

Nothing here assumes access to anyone's private files. A transcript or document enters only
when someone with permission puts it in place; uploaded material is never treated as an
official source.

## 1. Receive the recording or transcript

- Ask the advisor to share the video or its transcript through a channel they choose (shared
  drive, email). Keep the original file outside the repository.
- If only a video arrives, create a transcript with any tool you are allowed to use for that
  material. Do not send student information to an outside service without permission.
- Name the file so it can be cited, e.g. `matt-2026-10-21-directory-walkthrough.mp4`.

## 2. Pull out actionable requests

Read the transcript and write one line per request. A request is actionable when you can say
what page it is about and what should change. Note the timestamp. Example:

| Timestamp | Page              | Request                                  |
| --------- | ----------------- | ---------------------------------------- |
| 04:12     | `/schools`        | Filter by intellectual property clinics  |
| 09:40     | `/schools/<slug>` | Deadline shown is last year's            |
| 13:05     | `/compare`        | Show scholarship medians next to tuition |

Opinions ("looks busy") become a request only once you can state the change.

## 3. Turn each request into a tracked item

In **Admin → Issue reports**, open **Add an item from advisor feedback or a transcript** and fill
in one item per request:

- **Origin:** _Advisor feedback_ or _Video transcript_.
- **Reference:** file name and timestamp, e.g. `matt-2026-10-21.mp4 at 04:12`.
- **Feature or page / Page path:** what it affects, e.g. `directory filters`, `/schools?area=tax-law`.
- **Priority:** _High_ for anything that must be done before the next pilot session.

Data corrections from feedback follow the same rule as student reports: check the official
source and correct the record through the review queue or a manual override. A statement in a
video is not a source.

## 4. Link the work

- Code change: put `Feedback #<number>` in the commit message or pull request, and paste the
  pull request link into the item's _Linked record or source_ field.
- Data change: paste the review item id into _Linked review item id_.

## 5. Track completion

Set the item to _Under review_ while it is being worked on and _Resolved_ with a note when it
ships (what changed and where). Use _Rejected_ with a reason when it will not be done, and
_Duplicate_ with the other item's number when it repeats.

## 6. Review before the next pilot

Before each pilot session:

1. Filter **Admin → Issue reports** by _Open_ and _Priority: High_; every high item is resolved
   or deliberately deferred with a note.
2. Run the pilot checks in [pilot.md](pilot.md#before-each-pilot-session).
3. Send the advisor a short list of what changed, with links to the pages.

## Shared source documents (intake folder)

Documents an advisor shares (a school's PDF brochure, a checklist) can be registered so they are
not lost, without being published:

```bash
INTAKE_DIR="/path/to/approved/shared/folder" INTAKE_LABEL="advisor-shared" \
  npx tsx scripts/admin/intake-import.ts [--dry-run]
```

The script only reads the folder named in `INTAKE_DIR` (never a default location), records each
file's name, size, type and SHA-256 in `intake_documents` with the status _unverified_, and
skips files it has already seen. It does not copy the file contents into the database. A
reviewer then uses the document as a lead and records any fact only from the school's or the
ABA's own published page.

## Granting an advisor access

Accounts are never created or upgraded automatically. Once the site owner approves:

1. The advisor signs up on the site (if `PILOT_SIGNUP_ALLOWLIST` is set, add their address first).
2. The owner runs, from a trusted machine:
   ```bash
   PRELAW_ENV_FILE=.env.neon-prod npm run admin:grant -- advisor@example.edu
   ```
3. To remove access: `PRELAW_ENV_FILE=.env.neon-prod npm run admin:grant -- advisor@example.edu --revoke` (both are written to the audit log).
