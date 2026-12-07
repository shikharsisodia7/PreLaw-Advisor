# Experience Finder

Verified prelaw opportunities for undergraduates: internships, court and government programs,
legal aid and civil-rights work and similar experiences. The rule is the same as for school
data. **Nothing is shown publicly until a person has read the organization's own application
page, and an administrator has published the listing.**

Schema: `drizzle/0015_opportunities.sql`, `drizzle/0026_opportunity_policies.sql`,
`src/db/schema/opportunities.ts`.

## Pipeline

```
registry source ─┐
student suggests ─┼─> opportunity_candidates ──(reviewer reads the official page)──> legal_opportunities (draft)
reviewer adds   ─┘        new / in_review /             create or merge                verified ──(admin)──> published
                          needs_info / duplicate /                                              re-verified on a schedule
                          rejected / approved
```

1. **Candidates** (`opportunity_candidates`) are leads only. They come from registry discovery
   (`origin = discovery`), from students (`student_suggestion`) or from reviewers
   (`admin_entry`). Each gets a dedupe key and, when an exact match exists, a
   `duplicate_of_*` flag. Proposed values are never shown publicly.
2. **Review** (`/admin/opportunities/candidates/[id]`). A reviewer starts review, asks for
   information, rejects (a note is required), marks it a duplicate or merges it into an existing
   listing, or creates a listing. The form holds every listing field, an evidence excerpt and
   the confirmation "I read the official application page on <date>". With the confirmation,
   the listing is `verified` (`last_verified_at` set). Without it, the listing stays
   `pending_review`. A new listing is never published.
3. **Publish** (`/admin/opportunities/[id]`, administrators only). Only verified listings can be
   published: the action checks this, and so does the database constraint
   `legal_opportunities_published_verified`. A listing whose fixed deadline has passed cannot be
   published. Unpublishing needs a reason.
4. **Edits after publication.** An administrator's edit goes live at once. A reviewer's edit to a
   published listing is stored as a pending revision (`opportunity_listing_revisions`) and the
   public page keeps showing the current listing until an administrator approves it on
   `/admin/opportunities/[id]` (see [Policy decisions](#policy-decisions-2026-12)). Reviewers'
   edits to listings that are not public apply directly, because nothing becomes public without
   an administrator publishing it.
5. **Re-verification.** Published listings carry `next_check_due`. Reviewers record manual
   checks (confirmed, changed, closed, not found). The CLI records automated checks. A failed
   check never changes availability, verification or publication. It increments
   `consecutive_check_failures`, and at 3 or more the listing appears in the "Flagged by failed
   checks" queue for a person to decide.

Every step writes an append-only `opportunity_review_actions` row with the actor, action,
from/to status, note and field diff. A trigger rejects UPDATE and DELETE. Mutations also write
`admin_audit_log` (`opportunity.*`, `opportunity_candidate.*`, `opportunity_source.*`). Proposed
edits add `edit_proposed`, `edit_approved` and `edit_rejected` review actions and the audit
actions `opportunity.edit_propose`, `opportunity.edit_approve` and `opportunity.edit_reject`.

## Roles

| Who               | Can                                                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Signed-in student | Suggest a URL (5/hour, 15/day), save published listings (private, RLS), report a problem                                                                                              |
| `data_reviewer`   | Everything in the review queue: candidates, create/edit/verify listings, manual checks, close/reopen. Edits to a **published** listing wait for an administrator. Registry: read-only |
| `admin`           | All of the above, plus **publish and unpublish**, **approve or reject reviewers' edits** to published listings, and **add or edit registry sources**; admin edits go live at once     |

`src/lib/opportunities/auth.ts` provides `checkReviewer`, `assertReviewer`, `assertPublisher`
and `requireReviewerPage`. `src/lib/opportunities/edit-policy.ts` decides whether an edit applies
or becomes a proposal (`editDecision`). Every page and action calls them itself, because the admin layout
is not a security boundary. A visitor without the role gets a 404, and a signed-out visitor is
sent to sign-in. Grant a role with `npm run admin:grant -- someone@example.com --role=data_reviewer`.

## Display honesty rules (`src/lib/opportunities/availability.ts`)

- A fixed deadline in the past shows **"Deadline passed"** and is never "accepting".
- **"Accepting applications"** is shown only when the listing is verified, its availability
  is `accepting`, and a person verified it within the source's
  `verification_frequency_days` (30 when no source is linked). Otherwise the page shows
  **"Last verified <date> — check the official page"**, or "Not verified — check the official
  page" when it was never verified.
- The "currently accepting" directory filter applies the same rule in SQL.
- Deadlines are date-only strings: fixed date, "Rolling" or "Not published". Compensation shows
  only when it is published.
- An automated fetch that succeeds resets the failure counter. It does **not** refresh "last
  verified", because only a person reading the page counts as verification.
- Each automated re-check also sets `last_auto_check_at` and `last_auto_check_result`. Reviewers
  see them on the admin listing page and in the queue tables as **"Last automatic check"**,
  marked "not a verification". They are never shown publicly.
- **Closed or expired.** A listing recorded closed, or whose fixed deadline is before today
  (date-only comparison, `listingClosure`), is hidden from the directory by default. Its page
  stays reachable and opens with "Deadline passed on <date>" or "Closed — recorded on <date>".
  Nothing is unpublished automatically.

## Public pages

- `/experience`: the directory of published listings, with filters passed as GET params (`q`,
  `state`, `city`, `mode`, `pay`, `category`, `area`, `employer`, `undergrad=1`, `year`,
  `majorReq`, `expReq`, `before`, `accepting=1`, `closed=1`, `term`, `commitment`, `page`).
  Closed and expired listings are left out unless `closed=1` ("Include closed listings"); the
  page says how many matching listings that hides and links to include them. Category counts
  are open listings. It has an honest empty state and a category explainer. Every public query filters
  `publication_status = 'published'` explicitly, because public loaders use the owner
  connection. RLS (`legal_opportunities_public`) is a second line of defense.
- `/experience/[slug]`: every listing field, the official application and source links
  (`safeExternalUrl`), the source authority label, retrieved and last-verified dates, a Save
  button and "Report a problem". A closed or expired listing still resolves (saved links keep
  working) and carries the closure notice with its date.
- `/experience/[slug]/report`: the report form. It posts to the existing `submitIssueReport`
  with the listing slug and stores `issue_reports.opportunity_id`. Categories are
  `opportunity_closed`, `opportunity_incorrect`, `broken_source_link` and `other`. A
  `report_received` review action is added to the listing's history, and the admin issue page
  links back to the listing.
- `/experience/suggest`: signed in and rate limited. It creates a `student_suggestion`
  candidate.
- `/saved-opportunities` (workspace): saved listings with a status (interested, applying,
  applied, not pursuing) and private notes. If a listing is unpublished, the item says so and
  can only be removed: the RLS `WITH CHECK` refuses edits that point at a listing the student
  can no longer see. A closed or expired listing stays editable and is labelled with the date;
  the dashboard's saved-opportunities panel labels it "Closed" or "Deadline passed" and lists
  open ones first.

## Source registry and CLI

`/admin/opportunity-sources` lists the registry: organization, URL, type, authority 1–8,
automated access (allowed / disallowed / unknown), terms note, check frequency, active flag,
and the last success and failure. Only administrators add or edit sources (`saveSource` checks
the role). Reviewers see the same list and a read-only detail page, with no add or save form.
Sources are deactivated, never deleted.

```bash
npm run data:opportunities -- discover --seed-registry [--dry-run]  # add missing curated sources only; fetch nothing
npm run data:opportunities -- discover [--source <id>] [--limit N] [--dry-run]
npm run data:opportunities -- reverify [--limit N] [--dry-run]
```

- `discover --seed-registry` inserts entries from `src/ingest/opportunities/registry-seed.ts`
  whose URL is not in the registry yet, compared by `urlKey` (so an entry an administrator
  re-saved as `https://example.org/x/` instead of `https://www.example.org/x` is not added
  twice). It is idempotent and insert-only: it never updates or reactivates an existing source,
  creates no candidates or listings, marks nothing verified, and fetches nothing. With
  `--dry-run` it only reports how many entries are missing.
- Plain `discover` does **not** seed. It fetches each active source with
  `automated_access = 'allowed'` through `politeFetch(..., { respectRobots: true })`. A failure
  is recorded on the source (`last_failure_*`, `consecutive_failures`) and as an ingestion
  error. Links that look like programs on the same host, or on a known application system
  (Greenhouse, USAJOBS and similar), become `discovery` candidates. These are deduplicated
  against listings and candidates. Unchecked open candidates on those hosts get a fetch status.
  Discovery never creates or publishes a listing.
- `reverify` re-checks published listings that are due. It fetches the application URL (or the
  source URL), writes `opportunity_verifications` (`confirmed`, `changed` when the evidence
  excerpt is gone, `not_found`, `blocked` or `fetch_failed`), and sets the counters, the next
  check date and the "last automatic check" fields. It changes nothing else.
- Sources marked `disallowed` or `unknown` are manual review only. **lsac.org is never fetched
  automatically**, whatever the registry row says (`isNeverAutoFetchHost`).

### Seeded registry (checked 2026-12-05)

Each entry was fetched with the crawler User-Agent: HTTP status, final URL, title, and the
page's undergraduate wording. The site's robots.txt was evaluated with the project's own
parser. The full record of each check is stored in the source's `notes`.

| Organization                                        | Page                                    | Access                    |
| --------------------------------------------------- | --------------------------------------- | ------------------------- |
| Supreme Court of the United States                  | Supreme Court Internship Program        | allowed                   |
| U.S. House of Representatives                       | College Internships                     | allowed                   |
| U.S. Attorney's Office, S.D.N.Y.                    | Undergraduate Internships               | allowed                   |
| U.S. Attorney's Office, District of Columbia        | Student Volunteer Intern Positions      | allowed                   |
| Supreme Court of Ohio                               | Internship/Externship Opportunities     | allowed                   |
| Judicial Branch of California                       | Student Volunteers and Interns          | allowed                   |
| San Francisco District Attorney's Office            | College Internships                     | allowed                   |
| Dallas County Public Defender's Office              | Internship Program                      | allowed                   |
| Maricopa County Office of the Public Defender       | Student Opportunities                   | allowed                   |
| The Leadership Conference on Civil and Human Rights | Internships                             | allowed                   |
| American Civil Liberties Union                      | ACLU Internships job board (Greenhouse) | allowed                   |
| The Legal Aid Society (New York City)               | Internships                             | allowed                   |
| LSAC                                                | Plus, Guided Journey (formerly PLUS)    | disallowed (project rule) |

The seed does not insert opportunities, and nothing in it is verified. On the first local
discovery run, justice.gov (both U.S. Attorney pages) and civilrights.org answered the job's
requests with HTTP 403. A direct check with the same User-Agent returned 200. The failures are
recorded on those sources, so treat them as manual-review sources unless that changes.

## Policy decisions (2026-12)

The site owner left these questions open. Each was resolved with the safest default: a
machine-discovered or edited listing never goes live without an administrator's decision,
stale information is never shown as current, and robots.txt and site terms are respected.

1. **Reviewer edits to a published listing: pending revision, not re-review.** Chosen over
   moving the listing back to "verified, awaiting publish", which would remove a correct live
   listing from the directory (and from students' saved lists) for a typo fix. The revision
   holds the full validated form and a field diff against the live listing. Approving applies
   only the fields the reviewer changed; if any of those fields changed on the live listing
   since (for example an administrator's own edit), approval is refused and the administrator
   rejects it and asks for a fresh edit, so nothing is silently overwritten. A newer reviewer
   edit supersedes the older pending one, and the database allows one pending revision per
   listing (`opportunity_listing_revisions_one_pending`). Rejecting needs a reason. Verification,
   manual checks and close/reopen stay reviewer actions on published listings: they record what
   a person read on the official page, and closing or reopening only removes a claim. Enforced in
   `updateListing`, `approveListingRevision` and `rejectListingRevision`; tested in
   `tests/integration/opportunities.test.ts`.
2. **Source registry: administrators only.** A source marked "allowed" is fetched automatically,
   so adding or changing one is an administrator's decision. Roles in this app are enforced in
   server actions, which use the owner connection; the database cannot see the app role of the
   person acting. The registry and revision tables have RLS on with no app-role policy and no
   grant, so a user-scoped session cannot read or write them at all (tested). Enforcement is
   therefore `saveSource` plus integration tests. Reviewers get read-only pages with no form.
3. **"Last verified" stays human-only.** Automated checks are recorded separately in
   `last_auto_check_at` / `last_auto_check_result` (additive columns, backfilled from existing
   automated `opportunity_verifications`), shown to reviewers as "Last automatic check" and
   never to the public, and never as verification. "Accepting applications" still needs a person
   to have verified within the source's window.
4. **Closed and expired listings are hidden by default, never unpublished.** The directory and
   its counts leave out listings recorded closed or with a fixed deadline before today
   (date-only SQL: `deadline >= today::date`; the deadline day itself is still open). "Include
   closed listings" (`closed=1`) shows them after the open ones. Detail pages, saved lists and
   the dashboard keep them and label them with the date. Unpublishing stays an administrator's
   decision.
5. **`--seed-registry`: explicit, insert-only, idempotent.** Reviewed and tightened. Before,
   every `discover` run re-inserted any curated entry whose exact URL was missing, so an entry an
   administrator had re-saved under a slightly different URL came back as a new active "allowed"
   source and was fetched in the same run. Now seeding happens only with `--seed-registry`,
   compares URLs by `urlKey`, never updates or reactivates a row, never creates candidates or
   listings, never marks anything verified, fetches nothing, and supports `--dry-run`.

## Tests

- Unit: `tests/unit/opportunities.test.ts` covers normalization, dedupe, the availability
  rules, closed/expired rules and the include-closed filter, the edit policy (decision,
  conflicts, patch), filters, validation, diffs, lead extraction and the registry seed.
- Integration (real Postgres with RLS): `tests/integration/opportunities.test.ts`, including
  pending revisions (live content unchanged until an admin approves, conflicts, rejection),
  admin-only sources, hidden closed listings and the idempotent seed.

```bash
npx vitest run --project unit tests/unit/opportunities.test.ts
TEST_DATABASE_URL=postgres://prelaw:prelaw@localhost:55432/prelaw_test_opportunities \
  env -u DATABASE_URL npx vitest run --project integration tests/integration/opportunities.test.ts
```
