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
