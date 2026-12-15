# Review decisions for replay

Each JSON file here holds the review decisions one reviewer made on a clone of production's public data. The files are written by `npm run admin:review -- export`. Records are named by natural keys: schools by slug, cycles by label, programs by school, kind and name. The files hold no database ids and no private data. Evidence passages are the schools' own public words.

## 2026-12-12-delegated-review.json

**Reviewer:** Claude (AI assistant) - delegated review for the site owner.

**What was done:** a third pass over current-cycle (2026-2027) deadlines, program offerings, area-of-law links and the remaining admissions requirement gaps. Every value was read on the school's own site. Each approval note gives the page and the words read, and each rejection note gives the ground. The working method and the rules used are in [`docs/admin.md`](../../admin.md#third-pass-deadlines-programs-and-area-links-2026-12-12).

### Decisions

| Table | Approved | Rejected |
| --- | ---: | ---: |
| `application_deadlines` | 159 | 0 |
| `admissions_requirements` | 7 | 0 |
| `test_policies` | 6 | 0 |
| `essay_prompts` | 5 | 0 |
| `recommendation_requirements` | 3 | 0 |
| `law_schools` (web address corrections) | 4 | 0 |
| `programs` | 198 | 106 |
| `program_practice_area_links` | 88 | 2 |
| **Total** | **470** | **108** |

The 4 web address corrections:

- Creighton: `www.law.creighton.edu`, which no longer resolves, becomes `www.creighton.edu/law`.
- Villanova: `www1.villanova.edu`, which redirects, becomes `www.villanova.edu`.
- Thurgood Marshall: the recorded `index.php` returns 404, so the address becomes the section root.
- Ohio Northern: the address becomes `law.onu.edu`, not the university's home page.

There are also 2 coverage states, both `verified_not_published` for `applicationDeadline`:

- Widener Delaware: the only dates given are for GRE applicants.
- Wilmington: an opening date is given but no closing date.

### Coverage on the working clone (198 schools)

Value is the share of schools with a verified value. Resolved also counts explained states: rolling with no fixed deadline, not published, or not applicable.

| Dimension | Value before | Value after | Resolved before | Resolved after |
| --- | ---: | ---: | ---: | ---: |
| Current-cycle application deadline | 57.1% | 81.8% | 90.4% | 96.5% |
| Program offerings | 81.8% | 89.4% | 81.8% | 89.4% |
| Area-of-law mapping | 77.8% | 84.3% | 81.8% | 89.4% |
| Admissions requirements | 95.5% | 97.5% | 96.0% | 98.0% |
| Test policy | 94.9% | 97.0% | 95.5% | 97.5% |
| Essays | 90.9% | 92.9% | 91.4% | 93.4% |
| Recommendations | 85.9% | 87.4% | 86.4% | 87.9% |

Unresolved school/dimension pairs fell from 154 to 97. The "before" figures match production's report of 2026-10-23. `docs/coverage/COVERAGE.md` and `coverage.json` were regenerated on the working clone. Production reaches those figures only after the replay below.

Deadline states after the pass:

| State | Schools |
| --- | ---: |
| `verified_present` | 162 |
| `verified_rolling_no_fixed_deadline` | 26 |
| `verified_not_published` | 2 |
| `verified_not_applicable` (teach-out) | 1 |
| `parse_failed` | 4 |
| `retrieval_blocked` | 3 |

### Still unresolved, and why

**Deadlines (7)**

- **Faulkner and West Virginia:** the sites answer the crawler with HTTP 403. Both were read in a browser on 2026-12-14 (see the section at the end): West Virginia's deadlines are recorded, and Faulkner admits on a rolling basis with no published deadline.
- **Inter American:** the site now reads, but its admissions page gives intake terms (August and January) and no date.
- **Drexel:** the J.D. dates on the how-to-apply page print no year ("March 1", "April 1: we cannot guarantee applications will be read past this date"). The same page also lists a fall 2026 master's deadline, so the recorder refuses to infer the year. A reviewer who confirms the cycle can record them.
- **Illinois:** the "general timeline" gives "March 15: preferred deadline". The page also links to a fall 2026 schedule, so no year is inferred, and a preferred date is not a deadline in any case.
- **Regent and St. Thomas (Florida):** the pages that were read print no deadline. The St. Thomas page sits under a `__trashed` path. Neither page is evidence of absence.

**Program offerings (21)**

- **Refused with HTTP 403 (13):** American, Baylor, Faulkner, Gonzaga, Southern, Stetson, UC Davis, Michigan, North Carolina, Penn, Virginia, Vermont, West Virginia. 11 were read in a browser on 2026-12-14 (see the section at the end). Virginia showed a bot check and Southern's program page is gone, so those two stay unresolved.
- **Texas A&M:** the site answers any request that is not from a browser with 404. Read in a browser on 2026-12-14: 13 clinics recorded.
- **Pages read but no specific program found (7):**
  - BYU: script-built pages, and no listing URL could be found.
  - Jacksonville and Lincoln Memorial: only externship pages and dual-degree marketing pages.
  - South Dakota and Wilmington: no program listing pages.
  - Drexel: 14 pages, none naming a specific program.
  - Golden Gate: on a teach-out.

**Area-of-law mapping (21):** the same 21 schools, which have no verified programs to link. Their mapping state now carries the program reason, and they stay unresolved.

**Requirements:** recommendations 24, essays 13, test policy 5, requirements 4. Most pages that were read mention letters or statements but give no count or requirement, for example "letters of recommendation may be sent ..." or "Who should write my letters?". Those were left unrecorded instead of guessed.

## 2026-12-13-contacts-review.json

**Reviewer:** Claude (AI assistant) - delegated review for the site owner.

**What was done:** the admissions job's contacts stage (`npm run data:admissions -- --contacts-only`) read each school's own admissions and financial aid pages, with robots.txt respected. It proposed an admissions email and a financial aid page for review. Nothing was published by the crawler. Each proposal was then checked against the stored page:

- An email was approved only when the page gives it as the law school's admissions address.
- An aid page was approved only when it is the law school's own financial aid page.

Each approval note gives the page and the words read. Each rejection note gives the ground.

### Decisions

| Field | Approved | Rejected |
| --- | ---: | ---: |
| `law_schools.admissions_email` | 133 | 15 |
| `law_schools.financial_aid_url` | 117 | 23 |
| **Total** | **250** | **38** |

Grounds for rejection:

- **Emails:**
  - a university-wide, undergraduate or readmission address (Drake, Golden Gate, High Point, McGeorge, NCCU, NKU, Regent, Thurgood Marshall, Ohio Northern)
  - a named person's address (Campbell, Mississippi College, UMKC)
  - the registrar (William & Mary)
  - the LL.M./S.J.D. contact (Tulane)
  - an address the page hides with ROT13 (Charleston)
- **Aid pages:**
  - the university's aid office, which does not name the law school (17)
  - another program's aid page: J.S.D., international applicants, public policy (3)
  - a summer-only aid page (Suffolk)
  - a forms list (Seattle)
  - the admissions index (New Mexico)

### Coverage on the working clone (198 schools)

| Field | Before | After |
| --- | ---: | ---: |
| Admissions email | 0 (0%) | 133 (67.2%) |
| Financial aid page | 0 (0%) | 117 (59.1%) |

95 schools have both, and 43 have neither. The admissions email column is new (migration `0038_admissions_contact`). Contacts are not a coverage dimension, so `COVERAGE.md` does not change.

### Still unresolved, and why

- **The homepage refused the crawler (20).**
  - HTTP 403: American, Baylor, Buffalo, Denver, Faulkner, Gonzaga, Michigan, North Carolina, Southern, Stetson, UC Davis, Vermont, Virginia, Washington University, West Virginia.
  - HTTP 404: Texas A&M.
  - robots.txt refusals: Cleveland State, Creighton, Thurgood Marshall's law section, Washburn.
  - Appalachian and Utah were read on the first run, and their values are approved. Their robots.txt (fetched again on 2026-12-13) allows the pages read. A later run got HTTP 406 for Appalachian's robots.txt, and the fetcher treats that as a refusal.
  - None of these refusals was bypassed.
- **No address on the pages read.** Many schools hide their addresses behind Cloudflare email protection, use a contact form, or list only staff members' own addresses. The parser does not decode hidden addresses, and it refuses personal ones.
- **Rejected proposals (38)** leave the field empty. Where a page also gave the office's own address and it was not proposed (UMKC gives `law@umkc.edu`), a later run or a manual entry can fill it.

### Replaying this file

Deploy migration `0038_admissions_contact` and the contacts code first. Then follow the steps below with this file in place of the 2026-12-12 one. For `law_schools` contacts, the re-read checks that the address is still on the page, or that the aid page still reads as a financial aid page. A changed page is skipped, not overwritten. Against the clone, `--dry-run --no-refetch` reports `already_published` 250 and `nothing_pending` 38.

## Replaying against production

Run every command from the repository root. Do a dry run first, read the tally, then run for real.

1. **Deploy the code first.** The replay needs:
   - `admin:review export|replay`;
   - the recorder and digest changes;
   - the date-line parser;
   - the program site-scoping fix;
   - the area-mapping state change.

2. **Build the certificate bundle for the re-reads.** Many school sites send incomplete certificate chains. Without the bundle, Node cannot read their robots.txt and treats it as "disallow all". The bundle only completes verification. On macOS:

   ```bash
   mkdir -p .data/ca && cd .data/ca
   security find-certificate -a -p /System/Library/Keychains/SystemRootCertificates.keychain > macos-system-roots.pem
   curl -sO http://crt.sectigo.com/SectigoPublicServerAuthenticationCADVR36.crt
   curl -sO http://crt.sectigo.com/InCommonRSAServerCA2.crt
   curl -sO http://crt.sectigo.com/SectigoPublicServerAuthenticationRootR46.p7c
   openssl x509 -inform DER -in SectigoPublicServerAuthenticationCADVR36.crt -out SectigoPublicServerAuthenticationCADVR36.pem
   openssl x509 -inform DER -in InCommonRSAServerCA2.crt -out InCommonRSAServerCA2.pem
   openssl pkcs7 -inform DER -in SectigoPublicServerAuthenticationRootR46.p7c -print_certs -out R46-cross.pem
   cat macos-system-roots.pem SectigoPublicServerAuthenticationCADVR36.pem InCommonRSAServerCA2.pem R46-cross.pem > ../extra-ca.pem
   cd ../..
   ```

   On Linux, start from `/etc/ssl/certs/ca-certificates.crt` instead of the keychain export.

3. **Dry run against production.** Nothing is written:

   ```bash
   PRELAW_ENV_FILE=.env.neon-prod NODE_EXTRA_CA_CERTS=.data/extra-ca.pem \
     npm run admin:review -- replay docs/coverage/decisions/2026-12-12-delegated-review.json \
     --reviewer "Claude (AI assistant) - delegated review for the site owner" --dry-run
   ```

   Expect `would_apply` for most items. Before going on, read every `value_differs`, `missing_reference`, `evidence_not_found` and `source_unreadable` line. Those items are not applied; they need a fresh look.

4. **Apply** with the same command without `--dry-run`. On production, a value that is not already pending is re-read from the school's page before it is proposed, and the cited words must still be on the page. A school that has changed its page since 2026-12-12 is therefore skipped, not overwritten.

5. **Refresh the derived states and the report:**

   ```bash
   PRELAW_ENV_FILE=.env.neon-prod npm run data:admissions -- --skip-crawl
   PRELAW_ENV_FILE=.env.neon-prod npm run data:area-links
   PRELAW_ENV_FILE=.env.neon-prod npm run data:coverage
   ```

   `data:area-links` proposes links for any program that replay published. Links that this file already decided are matched and approved by the replay when they are pending.

To check the file against the clone it came from, run `--dry-run --no-refetch`. It reports `already_published` 470 and `nothing_pending` 108.

## Replayed on production (2026-12-13)

Both files were replayed against production after migrations 0031–0039 and the deploy.

| File                              | Applied                                       | Not applied                                                                               |
| --------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `2026-12-12-delegated-review.json` | 408 (404 on the first pass, 4 website URLs after the fix below) | 49 `evidence_not_found` (the page changed; most are Kansas), 13 `missing_reference` (links to programs that were not applied) |
| `2026-12-13-contacts-review.json`  | 250 (133 admissions emails, 117 aid pages)    | 38 rejections with nothing pending                                                        |

The first contacts run proposed every value but approved none, and wrote nothing public. `pendingFor` dropped `id` from the stored key, so it never matched a field keyed by the school's own id. That is fixed and covered by `tests/integration/review-replay.test.ts`. The 49 changed pages need a fresh read, not another replay.

## Fresh reads and the first refresh queue (2026-12-14)

These were decided directly on production with `npm run admin:review -- apply`, so there is no
replay file. Each decision carries its reason in `candidate_changes.review_note`.

| Queue                                     | Approved | Rejected | Notes                                                                                                                                                                                                                       |
| ----------------------------------------- | -------: | -------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First weekly refresh (admissions)         |       56 |      421 | Most rejections are wrong pages (undergraduate, LL.M., transfer, named pathways), removals with no grounds, navigation labels filed as policies and non-deadline dates. 11 approvals repeated a record under another label. |
| The 49 changed pages, re-crawled          |       41 |       33 | Kansas, Mercer, SMU and Thurgood Marshall. 8 approvals repeated a program already listed under other wording.                                                                                                              |
| School contacts the replay had left       |        4 |        6 | Rejected: named staff members' own addresses, a summer-only aid page, a forms page and a university-wide inbox.                                                                                                             |

The 19 repeats were removed the same day. Their approvals are marked `superseded` with the reason,
and each removal is in `admin_audit_log` (`remove_duplicate_record`). The crawler now reuses an
existing deadline's label and an essay's title (`tests/integration/admissions-dedupe.test.ts`), and
`scripts/admin/review-export.ts` lists each school's programs above its queue and files rewordings
of them as duplicates.

Of the 49 changed pages, UF, Villanova and San Diego (its 3 deadlines) at first looked blocked by
robots.txt, and Kentucky's page no longer linked its joint degrees. None of the three blocks
crawlers. All four were read later that day:
- UF: re-crawled, 7 approved.
- Villanova: its certificate chain fails in Node, so it was read in a browser (2 joint degrees).
- San Diego: the page is built by scripts, so it was read with `--render` (2 deadlines).
- Kentucky: read in a browser (4 joint degrees).

## Pages that refuse the crawler, read in a browser (2026-12-14)

**Reviewer:** Claude (AI assistant) - delegated review for the site owner.

These sites answer the crawler with HTTP 403. A page a person can open in an ordinary browser is
public, so each was opened in Chrome and read by hand. Where a site showed a bot check instead of
the page, it was left alone. Nothing was entered into any form.

**Programs** (`2026-12-14-browser-program-reads.json`, recorded with
`scripts/admin/program-record.ts`): 78 joint degrees at 11 schools, each with the listing page and
its own words. Texas A&M's 13 clinics were added the same way from its Legal Clinics page.

| School | Joint degrees | Page read |
| --- | ---: | --- |
| American | 5 | Domestic & International Dual Degrees |
| Baylor | 4 | Degree Programs |
| Faulkner | 1 | Admissions (Joint J.D./LL.M. in Dispute Resolution) |
| Gonzaga | 4 | Dual Degrees |
| Michigan | 10 | Dual Degrees and Certificate Programs |
| North Carolina | 10 | Dual Degree Programs |
| Penn | 24 | Joint Degrees & Certificates |
| Stetson | 5 | Dual/Joint Degrees and Special Programs |
| UC Davis | 2 | Combined Degrees |
| Vermont | 12 | Joint Degree and Dual Degrees pages |
| West Virginia | 1 | Curriculum (J.D./M.S.W.) |
| Texas A&M | 13 clinics | Legal Clinics |

Not recorded: Virginia (a "Performing security verification" page, not bypassed); Southern (its
J.D./M.P.A. page now returns "not found", and the only other sources are catalogs from 2020-22);
Vermont's J.D./Master I & II with Cergy-Pontoise (the page does not say what the master's is);
international exchange semesters that are not degrees.

**Admissions** (`2026-12-14-browser-admissions-and-links.json`, read with
`admissions-digest.ts --browser`, which still obeys robots.txt and stops at a challenge page, then
recorded with `admissions-record.ts`):

- West Virginia: "January 15 — Priority J.D. application deadline" and "May 31 — Final deadline
  for J.D. applications". The page prints no year. The recorder marks both as inferred: the page
  is a standing yearly calendar and applications for fall 2027 are open now.
- Faulkner: "Due to our rolling admissions process ...", and the application pages name no
  deadline. Recorded as rolling, with the deadline marked not published.

**Area-of-law links:** 25 of 26 keyword matches were approved because each program names the
area in its own title, for example "Tax Law Certificate" and Tax Law (Kansas 11, Texas A&M 12,
Thurgood Marshall 1, UF 1). Texas A&M's Tax Dispute Resolution Clinic was not linked to
Alternative Dispute Resolution: the disputes are tax controversies, not mediation or arbitration.

| Dimension (resolved) | Before | After |
| --- | ---: | ---: |
| Current-cycle application deadline | 96.5% | 97.5% |
| Program offerings | 89.4% | 95.5% |
| Area-of-law mapping | 89.4% | 95.5% |

Unresolved school/dimension pairs fell from 97 to 71.

## Weekly review (2026-12-15)

`2026-12-15-weekly-review.json` holds the decisions on the queue from the refresh started by hand
on 2026-12-15 (GitHub skipped the scheduled one). 139 pending: 17 approved, 122 rejected.

| Group                                                       | Decision | Count |
| ----------------------------------------------------------- | -------- | ----: |
| Clears a published value because one page was silent        | Reject   |    92 |
| Wrong kind of date (opening, LSAT, decisions, materials)    | Reject   |    12 |
| Other applicant group, other program or earlier cycle       | Reject   |    10 |
| Contradicts the quote, mislabels the date, or weaker source | Reject   |     7 |
| A staff member's own email as the admissions contact        | Reject   |     1 |
| Deadline, deposit or year note stated for the current cycle | Approve  |     9 |
| Better source page for the same value                       | Approve  |     6 |
| Financial aid page on the school's own domain               | Approve  |     2 |
