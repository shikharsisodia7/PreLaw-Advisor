# Admin console

`/admin` is available only to users holding the `admin` role in `user_roles`. Everyone else gets a permission-denied page. Grant the role from a machine with database access:

```bash
npm run admin:grant -- person@example.com
```

Every admin mutation re-checks the role on the server (`assertAdmin`) and writes `admin_audit_log`.

| Page                                                    | Purpose                                                                                                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Overview** `/admin`                                   | Pending review count, recent runs, open errors, stale schools                                                                                                                   |
| **Review queue** `/admin/changes`                       | Candidate changes from ingestion and crawling, filterable by school/table/field. Each shows old → new value, validation failures, confidence and a link to the source snapshot. |
| **Data health** `/admin/health`, `/admin/health/[slug]` | Per-school coverage by dataset and year, crawl-target health, open errors                                                                                                       |
| **Crawl** `/admin/crawl`                                | Crawl targets per school: last success, last error, blocked and unreachable sites                                                                                               |
| **Runs** `/admin/runs`                                  | Ingestion runs with counts, errors and summaries                                                                                                                                |
| **Sources** `/admin/sources`, `/admin/sources/[id]`     | Registered data sources and their stored snapshots (hash, size, retrieval time)                                                                                                 |
| **Overrides** `/admin/overrides`                        | Manual corrections with a required reason and official source URL                                                                                                               |
| **Audit log** `/admin/audit`                            | Every admin action with actor, time and details                                                                                                                                 |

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

`admissions-digest.ts` saves each page as a snapshot and prints numbered sentences (`P2.14`). `admissions-record.ts` records a value by pointing at the sentence that states it, refuses anything the sentence does not print (a fee, the day or year of a date), refuses dates outside the cycle, and refuses an inferred year on a page that names only an earlier cycle. Every record is approved in the reviewer's name with the quoted sentence as evidence. Findings files are described at the top of the script (`req`, `deadlines`, `tests`, `essays`, `recs`, `site`, `notPublished`).

Rules used:

- A value is recorded only when the school's own J.D. page states it. Transfer, visiting, LL.M., part-time-only and other programs are ignored.
- A page that prints a date without a year is read as the next such date in the cycle, and the record says so.
- `--browser` reads a page in installed Chrome only after the plain crawler was refused (HTTP 403, or a certificate chain Node cannot verify). robots.txt is read in the same browser and still decides; a disallowed path, an unreadable robots.txt or a challenge page leaves the school `retrieval_blocked`. Snapshots read this way carry the parser version `reviewer-digest-browser-v1`.
- `site` corrects a school's web address when the recorded one no longer answers; the change goes through review like any other.
- Schools with no readable pages stay unresolved. Nothing is filled in.

### Reading world schools' admissions pages

```bash
npx tsx scripts/admin/world-digest.ts <dir> --countries GB,IE,AU
npx tsx scripts/admin/world-record.ts <dir> <findings.json> --reviewer "Name (role)" [--dry-run]
```

The digest prints numbered sentences from each school's own pages (English wording only). `findings.json` is `{ "Q123": [["admission_test", "CLAT", "P2.25"]] }`. The recorder refuses a fact when the sentence does not exist, the value is long, or a figure in the value is not printed in the cited sentence. A university-wide page is not evidence about a law programme, so facts are recorded only when the sentence is about the law programme or the school applies it to law applicants. Most schools yield nothing, and they stay "Not recorded".
