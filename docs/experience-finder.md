# Experience Finder

Verified prelaw opportunities for undergraduates: internships, court and government programs,
legal aid and civil-rights work and similar experiences. The rule is the same as for school
data. **Nothing is shown publicly until a person has read the organization's own application
page, and an administrator has published the listing.**

Schema: `drizzle/0015_opportunities.sql`, `drizzle/0026_opportunity_policies.sql`,
`drizzle/0033_opportunity_cycles.sql`, `src/db/schema/opportunities.ts`.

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

## Listing status: accepting vs recurring (2026-12, migration 0033)

Each listing carries `cycle` (the cycle the page names, e.g. "Summer 2027") and `recurrence`
(`recurring`, `one_time`, `unknown`). `listingStatus` (TypeScript) and `listingStatusSql` (SQL,
`src/server/opportunities.ts`) derive one status with the same rule; an integration test checks
that they agree on every combination.

| Status        | Rule                                                                                                                    |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `accepting`   | availability `accepting`, verified by a person within the source's window, fixed deadline (if any) not passed           |
| `upcoming`    | verified "not yet open" within the window, **or** any recurring program that is not confirmed open now (between cycles) |
| `unconfirmed` | a one-time or unknown-recurrence listing whose open status is not confirmed recently                                    |
| `closed`      | a one-time or unknown-recurrence listing recorded closed or past its fixed deadline                                     |

A recurring program is never shown as accepting unless its current cycle was verified open. When
its deadline passes or it is recorded closed it shows "Recurring program — current cycle closed"
and stays in the default directory under "Upcoming or recurring". One-time listings that close
are hidden by default, as before.

**Automated expiration.** `npm run data:opportunities -- expire` (run it daily from any
scheduler; it is idempotent) sets `availability = 'closed'` and `expired_at` on listings whose
fixed deadline is before today (date-only; the deadline day itself is still open) and writes an
append-only `expired` review action naming the deadline and cycle. It never unpublishes.

**Duplicates.** The dedupe key is organization | title | URL key, plus | cycle when a cycle is
named, so the same program in two cycles is two listings and the same organization, title and
cycle is one. `programKey` (organization, title, cycle without the URL) catches the same program
under two URLs. `urlKey` ignores scheme, `www.`, trailing slashes, index pages and fragments,
drops tracking parameters (`utm_*`, `gclid`, `fbclid`, …) and keeps identifying query parameters
in a stable order.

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
  `status` = accepting|upcoming|unconfirmed|closed, `type` (experience type: internship,
  volunteer, fellowship, pipeline, research, job), `category`, `area`, `employer`, `state`,
  `remote=1` (with a state: also remote listings), `city`, `mode`, `pay` (repeatable: paid,
  stipend, unpaid, credit, varies, not_stated — "not stated" is never folded into unpaid),
  `undergrad=1`, `year`, `majorReq`, `expReq`, `due` (30|60|90|rolling), `before`, `closed=1`,
  `term`, `commitment`, `sort`, `page`). Every view is a shareable URL; `accepting=1` still works
  as the older spelling of `status=accepting`. A status line shows how many published listings
  have each status.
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
- `/saved-opportunities` (workspace): saved listings with a status (interested, preparing,
  applied, interviewing, offer received, accepted, not selected, not pursuing), the student's
  own target date, the date they applied, and private notes. Upcoming published deadlines and
  target dates for items not yet applied to appear on this page, on `/deadlines`, in the `.ics`
  export (`/api/deadlines/calendar`, stable UIDs) and in the notification center
  (`opportunity_deadline`, `opportunity_target`). Owner-only RLS covers the new columns. If a listing is unpublished, the item says so and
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

## Curated listings (versioned files)

`src/ingest/opportunities/curated/*.json` holds listings a person (here: Claude, as a delegated
reviewer for the site owner) read on the organization's own page. Each entry records the page
(`sourceUrl`, HTTP status, final URL, retrieval time), a verbatim `evidenceExcerpt`, the read
date, and every listing field. The schema (`src/lib/opportunities/curated.ts`) refuses job boards
and aggregators (Indeed, LinkedIn, Handshake, Idealist, PSJD, …) and LSAC, pay without the page's
wording, fixed deadlines that had passed when read, and accepting recurring programs without a
cycle.

```bash
npx tsx scripts/dev/opportunity-fetch.ts <url> [--grep a,b] [--links]   # read a page politely (robots.txt)
npx tsx scripts/dev/opportunity-curated-check.ts [file ...]             # schema + excerpt + duplicate check
npm run data:opportunities -- curated [--file F] [--dry-run]            # load as verified, unpublished
npm run data:opportunities -- curated --publish [--actor admin@x]       # an administrator's decision to publish
```

The loader is idempotent and goes through the same tables as the review UI: sources are
insert-only (by `urlKey`); each entry becomes an approved `admin_entry` candidate, a verified
listing, a manual `opportunity_verifications` row and `candidate_created` / `approved` /
`verified` (/ `published`) review actions plus audit rows, all noted
`[Claude (AI assistant) - delegated review for the site owner]`. Before creating a listing it
looks for the evidence excerpt on the official page again (cached copy, else a polite fetch);
an entry whose page is blocked, gone or changed, or whose deadline passed before loading,
becomes a `needs_info` candidate for a person instead. Entries already present (same dedupe key
or organization + title + cycle) are skipped.

### Curated files (2026-12-13)

| File                                 | Listings | Sources | Skipped (with reason) |
| ------------------------------------ | -------- | ------- | --------------------- |
| `2026-12-civil-rights.json` (new)    | 40 (+26) | 40      | 80                    |
| `2026-12-federal.json`               | 40 (+3)  | 39      | 49                    |
| `2026-12-legal-aid.json`             | 41 (+10) | 39      | 75                    |
| `2026-12-pipeline.json`              | 40 (+4)  | 37      | 49                    |
| `2026-12-policy-research.json`       | 42 (+9)  | 41      | 48                    |
| `2026-12-prosecutors-defenders.json` | 41 (+3)  | 39      | 75                    |
| `2026-12-state-government.json`      | 46       | 31      | 28                    |

The civil-rights file covers the ACLU national office (a Summer 2027 undergraduate internship on
its own Greenhouse board), Asian Americans Advancing Justice (AAJC and Southern California),
Becket, the Human Rights Campaign, the Leadership Conference on Civil and Human Rights, the
Lawyers' Committee for Civil Rights Under Law, the National Women's Law Center, OCA (two
programs), SALDEF, Robert F. Kennedy Human Rights, The Advocates for Human Rights and the ACLU of
Minnesota. Status is recorded as each page states it (for example HRC "not currently accepting",
OCA open with a January 3, 2027 deadline, RFK's fellowship opening in February 2027). Of the
leads from the earlier search, SPLC answered 403; NAACP LDF's only internship is for law
students; Lambda Legal and MALDEF listed no undergraduate internship; Earthjustice posts its
undergraduate roles in February and gives no location; the Brennan Center was already in the
policy-research file. Each is in the file's `skipped` list.

On 2026-12-14 the three thin files were topped up from the organizations' own pages, read with
the crawler and robots.txt honored: civil rights 14 → 40, legal aid 31 → 41, policy research
33 → 42. Organizations that refused the crawler, posted only a PDF, or named no undergraduate
role are in each file's `skipped` list with the reason.

The files were loaded into the working database with `npm run data:opportunities -- curated`
(no `--publish`) on 2026-12-13: 245 listings created as verified and in review, 220 sources
added, none sent to review, none published. A second run created nothing. Publishing is the
owner's decision.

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
