# Admin console

`/admin` is available only to users holding the `admin` role in `user_roles`. Everyone else gets a permission-denied page. Grant the role from a machine with database access:

```bash
npm run admin:grant -- person@example.com
```

After that, an administrator can grant and revoke the `admin` and `data_reviewer` roles on **Users** (`/admin/users`). Each change is written to `admin_audit_log` (`role_granted` / `role_revoked`), and nobody can revoke their own admin role.

Every admin mutation re-checks the role on the server (`assertAdmin`) and writes `admin_audit_log`.

| Page                                                                           | Purpose                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Overview** `/admin`                                                          | Tracked schools, accreditation breakdown, value vs resolved coverage over all schools with unresolved drill-down, new issue reports, queued jobs, broken links, parser failures and ABA schema changes, last successful refresh per job, CSV/JSON coverage export (`/api/admin/coverage`)                                                                  |
| **Issue reports** `/admin/issues`, `/admin/issues/[number]`                    | Student reports from the public form and advisor-feedback items: new, under review, resolved, duplicate, rejected. Closing needs a note; link a review item or record                                                                                                                                                                                      |
| **Data jobs** `/admin/jobs`                                                    | Queue a data job (optionally for one school). The scheduled Data jobs workflow (every 6 h, once `PRELAW_DATABASE_URL` is set) or an operator runs it with `npm run data:queue`; see [ingestion.md](ingestion.md#admin-requested-jobs-npm-run-dataqueue)                                                                                                    |
| **Review queue** `/admin/changes`                                              | Candidate changes from ingestion and crawling, filterable by school/table/field. Each shows old → new value, validation failures, confidence and a link to the source snapshot.                                                                                                                                                                            |
| **Data health** `/admin/health`, `/admin/health/[slug]`, `/admin/unresolved`   | Per-school coverage by dataset and year, crawl-target health, open errors. **Unresolved** lists every school and data category with neither a value nor an explanation, with the stored reason, source URL, snapshot, run and determined date from `school_coverage_states` (or the computed reason where nothing is stored); filter by category and state |
| **Crawl** `/admin/crawl`                                                       | Crawl targets per school: last success, last error, blocked and unreachable sites                                                                                                                                                                                                                                                                          |
| **Runs** `/admin/runs`                                                         | Ingestion runs with counts, errors and summaries                                                                                                                                                                                                                                                                                                           |
| **Sources** `/admin/sources`, `/admin/sources/[id]`                            | Registered data sources and their stored snapshots (hash, size, retrieval time)                                                                                                                                                                                                                                                                            |
| **Overrides** `/admin/overrides`                                               | Manual corrections with a required reason and official source URL                                                                                                                                                                                                                                                                                          |
| **Audit log** `/admin/audit`                                                   | Every admin action with actor, time and details                                                                                                                                                                                                                                                                                                            |
| **Revision history** `/admin/revisions`                                        | Every applied value from `record_revisions` across schools and tables, newest first; filter by school, table and field, 50 per page                                                                                                                                                                                                                        |
| **Problems** `/admin/problems?kind=broken_link\|parser_failure\|schema_change` | Broken source links from the latest link check, and unresolved parser failures and ABA schema changes from the latest run of each job, with school, URL, message, run and date. The overview counts link here and use the same conditions (`src/server/admin-problems.ts`)                                                                                 |
| **Users** `/admin/users`                                                       | Search accounts by email or name; grant or revoke the admin and data-reviewer roles (audited)                                                                                                                                                                                                                                                              |
| **Exports** `/api/admin/export/{issues\|audit\|changes}?format=csv\|json`      | Issue reports, the audit log and the review queue (`status` filter for issues and changes). Admin only. CSV cells are quoted and any cell starting with `=`, `+`, `-` or `@` gets a leading `'` (`src/lib/csv.ts`)                                                                                                                                         |

## Reviewing a change

- **Approve** applies the value in a transaction. It creates a `record_revisions` row and a `verification_records` row (`method: admin_review`), and marks the record `verified`. For a new record (`__record__`), the row and its child rows are inserted.
- **Reject** requires a reason. The published value is unchanged.

Before approving a crawled current-cycle requirement, open the linked snapshot or source URL and confirm the text on the school's own page. The crawler extracts candidates; it does not decide.

## Manual overrides

An override pins a field to an admin-supplied value with a reason and an official source URL. While an override is active, ingestion will not change that field. New source values arrive as pending candidates instead, unless the override allows automatic replacement. Revoking an override is audited.

## Reviewing from the command line

The same approve/reject logic is available without an admin login, for delegated reviewers:

```bash
PRELAW_ENV_FILE=.env.neon-prod npm run admin:review -- list --out queue.jsonl
PRELAW_ENV_FILE=.env.neon-prod npm run admin:review -- apply decisions.json --reviewer "Name (role)"
```

`decisions.json` is `[{ "id": "…", "decision": "approve" | "reject", "note": "…" }]`. Every decision needs a note. The reviewer's name is stored on the item and in the audit log.

### Reviewing a large queue

```bash
npx tsx scripts/admin/review-export.ts programs .data/review            # numbered list + index
npx tsx scripts/admin/review-export-admissions.ts .data/review           # the five admissions tables
# write .data/review/<table>.rejects.N.json: { "<reason>": [numbers] }
npx tsx scripts/admin/review-decide.ts programs .data/review decisions.json
npm run admin:review -- apply decisions.json --reviewer "Name (role)"
```

`review-decide.ts` rejects the listed numbers with the stated reason and approves the rest. Read every line before running it: anything not rejected is published.

### Carrying decisions to another database

Candidate ids differ between databases, so decisions made on a local clone are exported by natural key and replayed:

```bash
npm run admin:review -- export --reviewer "Name (role)" --since 2026-12-12 --out docs/coverage/decisions/<date>.json
PRELAW_ENV_FILE=.env.neon-prod npm run admin:review -- replay docs/coverage/decisions/<date>.json --reviewer "Name (role)" --dry-run
PRELAW_ENV_FILE=.env.neon-prod NODE_EXTRA_CA_CERTS=.data/extra-ca.pem npm run admin:review -- replay docs/coverage/decisions/<date>.json --reviewer "Name (role)"
```

Schools are named by slug, cycles by label, programs by school, kind and name; nothing private is exported. On the target, a pending candidate with the same table, key and field is approved or rejected as reviewed (`value_differs` when its value is not the one reviewed). A value that is not pending is proposed again only after its source page is re-read with robots.txt respected and every cited passage is found on it (`evidence_not_found`, `source_unreadable` otherwise); it then goes through `applyRecord` and is approved. Area-of-law links are replayed only when their program is verified on the target. Coverage states are applied unless the target already shows the value as present. `--no-refetch` decides only what is pending.

### Review standard used for the second pass (2026-09-28)

Reviewer: Claude (AI assistant), delegated by the site owner. Every decision carries a note and is in the audit log.

- **Programs (4,372 reviewed: 2,839 approved, 1,533 rejected).** Approved when the school's own page names a specific program of that type. Rejected as a generic heading, as navigation or news, as belonging to another organization or another part of the university, as a duplicate, as a course title or outside competition, or because the extracted name included text that is not part of the name.
- **Current-cycle admissions (424 reviewed: 227 approved, 197 rejected).** Same standard as the first pass. A record with several fields was rejected whole when any one field was wrong, because approval publishes every field. A fee that the page says is waived was not published as the fee.
- **Area-of-law links (1,688 reviewed: 1,490 approved, 198 rejected).** Approved when the program's name states the area. Rejected when the match rested on a general word or the term meant something else in context.

### Review standard used for the first pass (2026-09-23)

- **ABA records that failed validation.** Approved when the only problem was an internal arithmetic mismatch within 5% (the ABA's figures, published as reported). Rejected when a value was impossible or self-contradictory (percentages over 100, unordered percentiles, "filled" greater than "available") or a mismatch exceeded 5%.
- **Crawled current-cycle findings.** Every value was checked against the stored evidence sentence from the school's official page. Rejected when the page belonged to another program (LL.M., transfer, undergraduate, part-time or special programs), when the date fell outside the 2026-2027 cycle, when the text was advisory ("recommended", "encouraged", "typical length") rather than a requirement, or when the evidence did not show the value.

### Reading current-cycle admissions by hand (2026-09-29)

Crawled admissions values are only candidates, so the remaining gaps were closed by reading each school's own first-year J.D. pages. Two tools keep the evidence attached:

```bash
npx tsx scripts/admin/admissions-digest.ts <dir> [--slugs a,b] [--starts starts.json] [--browser] [--render] [--focus]
npx tsx scripts/admin/admissions-record.ts <dir> <findings.json> --reviewer "Name (role)" [--dry-run]
```

`admissions-digest.ts` saves each page as a snapshot and prints numbered sentences (`P2.14`). `admissions-record.ts` records a value by pointing at the sentence that states it, refuses anything the sentence does not print (a fee, the day or year of a date), refuses dates outside the cycle (fall deadlines through August 31 of the entry year are allowed), and refuses an inferred year on a page that names only an earlier cycle. Every record is approved in the reviewer's name with the quoted sentence as evidence. Findings files are described at the top of the script (`req`, `deadlines`, `tests`, `essays`, `recs`, `site`, `notPublished`; a `notPublished` entry may carry the reason the pages give instead of the default wording).

Rules used:

- A value is recorded only when the school's own J.D. page states it. Transfer, visiting, LL.M., part-time-only and other programs are ignored.
- A page that prints a date without a year is read as the next such date in the cycle, and the record says so.
- `--browser` reads a page in installed Chrome only after the plain crawler was refused (HTTP 403, or a certificate chain Node cannot verify). robots.txt is read in the same browser and still decides; a disallowed path, an unreadable robots.txt or a challenge page leaves the school `retrieval_blocked`. Snapshots read this way carry the parser version `reviewer-digest-browser-v1`.
- `site` corrects a school's web address when the recorded one no longer answers; the change goes through review like any other.
- Schools with no readable pages stay unresolved. Nothing is filled in.

### Third pass: deadlines, programs and area links (2026-12-12)

Reviewer: Claude (AI assistant) - delegated review for the site owner. Work was done on a clone of production's public data and is in `docs/coverage/decisions/` for replay (see that folder's README).

- Many sites send certificate chains Node's bundled roots cannot verify, and an unreadable robots.txt counts as "disallow all", so schools showed as `robots_disallowed` when they were not. Runs used `NODE_EXTRA_CA_CERTS` with the operating system's root certificates and the missing intermediates (fetched from the certificates' own AIA addresses). This only completes certificate verification. Sites that answered 403, a challenge page or a genuine `Disallow` stayed blocked; no browser was used to get past a refusal. `--render` was used only for script-built pages that the plain request had already fetched.
- Deadlines: a "recommended" or "suggested" date is recorded as kind `other` with its label and does not count as a deadline. Transfer, international and program-specific dates are `other`. A page that names only an earlier cycle gives no current-cycle date. Conflicting dates for the same kind were skipped.
- Programs: course numbers ("Externship I/II"), curricular pathways (advisory course lists), outside placements, headlines and mangled names were rejected. Approval notes give the page each name was read on.

### Reading world schools' admissions pages

```bash
npx tsx scripts/admin/world-digest.ts <dir> --countries GB,IE,AU
npx tsx scripts/admin/world-record.ts <dir> <findings.json> --reviewer "Name (role)" [--dry-run]
```

The digest prints numbered sentences from each school's own pages (English wording only). `findings.json` is `{ "Q123": [["admission_test", "CLAT", "P2.25"]] }`. The recorder refuses a fact when the sentence does not exist, the value is long, or a figure in the value is not printed in the cited sentence. A university-wide page is not evidence about a law programme, so facts are recorded only when the sentence is about the law programme or the school applies it to law applicants. Most schools yield nothing, and they stay "Not recorded".

## Issue reports (2026-10)

Students file reports from **Report an issue** (footer, every school section, every program row)
at `/report`. No account or personal information is needed; a signed-in reporter is linked by
account id only. The form is protected by a hidden field, a minimum fill time, per-address (8 per
hour) and site-wide (300 per day) limits and Zod validation; script URLs are refused.

A report never changes published data. To act on one:

1. Open it in **Admin > Issue reports** and set _Under review_.
2. Check the official source (the school's 509 PDF, the ABA compilation, the school's page).
3. If the source confirms a correction, make it through the review queue (re-run the school's
   data job from its data-health page) or a manual override with the source URL. Paste the review
   item id or record into the report.
4. Resolve, reject or mark duplicate with a note. Every change is in the audit log.

Advisor feedback and transcripts are tracked the same way; see [feedback-workflow.md](feedback-workflow.md).
