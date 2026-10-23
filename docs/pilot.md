# Pilot readiness, privacy and hosting

The first launch is a small, controlled pilot with invited students, not a public university-wide
release. PreLaw Advisor stays an independent tool: nothing here says or implies that Santa Clara
University or any other institution runs, endorses or has reviewed it.

## Turning on controlled access

Set `PILOT_SIGNUP_ALLOWLIST` (Vercel → Project → Settings → Environment Variables, Production) to
the invited addresses and/or domains, then redeploy:

```
PILOT_SIGNUP_ALLOWLIST="@scu.edu, advisor@example.com, student@example.org"
```

- Only listed addresses can create an account; the sign-up page explains this.
- Every research page (search, map, school profiles, comparison, report form) stays public.
- Existing accounts keep working. Removing the variable reopens sign-up.
- The check runs on the server inside Better Auth's user-creation hook (`src/lib/pilot.ts`), so it
  cannot be bypassed from the browser.

## Before each pilot session

1. `npm run data:verify && npm run data:coverage` against production (`PRELAW_ENV_FILE=.env.neon-prod`)
   and read the "unresolved" list.
2. `npm run data:links` and fix or re-check every broken link it reports (Admin overview shows the count).
3. Admin → Issue reports: no open _High_ items.
4. Admin → Review queue: nothing pending that students will see on the schools in the session.
5. Public browser checks on the live site: `E2E_BASE_URL=https://prelaw-advisor.vercel.app npx playwright test tests/e2e/public.spec.ts tests/e2e/mobile.spec.ts tests/e2e/pilot.spec.ts`.
6. Confirm the deadlines students will look at show "verified for the 2026–2027 cycle" or an
   explained state (rolling, not published), never an unlabelled date.

## What personal information is stored

| Data                                                                                             | Who can read it                                                                     | Where                                                   |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Account: email, name, password hash, sessions                                                    | The user; admins only through the database                                          | `auth_*` tables                                         |
| Profile: test scores, GPA, undergraduate major, areas of interest, preferences                   | Only the user (Postgres row-level security)                                         | `applicant_*` tables                                    |
| Applications, essays and versions, recommenders, deadlines, decisions, scholarship offers, notes | Only the user (row-level security)                                                  | workspace tables                                        |
| Uploaded documents (resume, statements)                                                          | Only the user, through short-lived signed links                                     | Postgres (`user_document_blobs`) or a private S3 bucket |
| Issue reports                                                                                    | Admins. Anonymous unless the reporter was signed in (then the account id is linked) | `issue_reports`                                         |
| Advisor questions to the optional AI advisor                                                     | Sent to the configured model through Vercel AI Gateway for that answer only         | not stored by PreLaw Advisor beyond the request         |

Not collected: Social Security numbers, LSAC account credentials, financial account details,
transcripts from schools, or anything from LSAC.

Rules that apply in code:

- Workspace tables are read only through `withUserScope` (RLS); integration tests prove one user
  cannot read or change another's rows.
- Account deletion removes all private rows (cascade) and stored files.
- Test fixtures never contain real user documents, and production user data is not used to test
  or train any AI model.

## FERPA and a future university deployment

PreLaw Advisor is not a university system today, and nothing about the current deployment should
be assumed FERPA-compliant. Students enter their own information voluntarily; the site does not
receive education records from any school. If a university wants to host it, link it to student
accounts (SSO), receive records, or have staff view student workspaces, that integration needs a
privacy and IT review first (data processing terms, retention, access logging, incident response).
Flag any such request to the site owner before building it.

## Hosting audit (October 2026)

| Area                | Current state                                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hosting             | Vercel (Node.js runtime) + Neon Postgres (free tier, 512 MB). No move planned without approval.                                                                                               |
| Connection pooling  | Neon pooled connection string; app pool `DATABASE_POOL_MAX` defaults to 3 on Vercel.                                                                                                          |
| Ingestion           | CLI only. Web requests never fetch or parse sources; admins queue jobs (`ingestion_job_requests`) that `npm run data:queue` runs on a trusted machine.                                        |
| Repeated extraction | Snapshots are hashed; unchanged ABA files produce "unchanged" records. Crawled pages are cached for 72 hours (`CRAWL_CACHE_TTL_HOURS`).                                                       |
| AI cost control     | Optional advisor uses `google/gemini-2.5-flash` (AI Gateway free tier), 30 questions per user per hour, 2,048 output tokens per answer. No paid model is called unless `AI_MODEL` is changed. |
| Rate limits         | Postgres-backed: sign-up 10/hour/IP, sign-in 8/min, report form 8/hour/IP and 300/day overall, quick search and advisor limits.                                                               |
| Security headers    | Per-request nonce CSP, set in `src/proxy.ts`.                                                                                                                                                 |
| Admin access        | `admin` role granted only from the CLI (`npm run admin:grant`); every admin page and action re-checks the role; actions are audited.                                                          |
| Backups             | Before each schema release: `pg_dump` of production to a file outside the repository (`docker run --rm postgres:18 pg_dump …`). Neon also keeps its own point-in-time history on its plan.    |
| Monitoring          | Vercel runtime logs; admin overview shows ingestion errors, schema changes, broken links and data freshness.                                                                                  |
| Secrets             | Only in Vercel environment variables and git-ignored `.env.*` files; production credentials live in `.env.neon-prod`, never `.env.production.local`.                                          |

## What still needs a person

- Approving production deployment and the pilot start date.
- Choosing the invited addresses for `PILOT_SIGNUP_ALLOWLIST`.
- Any statement about university involvement (requires institutional authorization).
- Granting admin access to advisors (`npm run admin:grant`).
