# Deployment

The production target is **Vercel** (Node.js runtime / Fluid Compute) plus a managed **PostgreSQL** (Neon in the reference deployment; any Postgres 15+ with `CREATEROLE` for the migrating user works).

## 1. Database

1. Create a Postgres database. On Neon, use the pooled connection string for the app.
2. Apply migrations from a trusted machine. Keep production credentials in a file Next.js never auto-loads (for example `.env.neon-prod`). **Do not** name it `.env.production.local`: `next start` loads that file ahead of `.env.local`, so local production builds and E2E runs would silently hit the production database.
   ```bash
   PRELAW_ENV_FILE=.env.neon-prod npm run db:migrate
   ```
3. Load data. Ingestion is a CLI job, not a web request:
   ```bash
   PRELAW_ENV_FILE=.env.neon-prod npm run data:refresh
   PRELAW_ENV_FILE=.env.neon-prod npm run data:aba509 -- --years 2017-2024
   PRELAW_ENV_FILE=.env.neon-prod npm run data:employment -- --years 2011-2024
   PRELAW_ENV_FILE=.env.neon-prod npm run data:bar -- --years 2018-2025
   PRELAW_ENV_FILE=.env.neon-prod npm run data:admissions
   PRELAW_ENV_FILE=.env.neon-prod npm run data:coverage
   ```
   Alternatively, copy a verified local database with `pg_dump --no-owner --no-privileges` of the public-data tables. Never copy `auth_*` or workspace tables between environments.
4. Grant the first admin after they sign up: `PRELAW_ENV_FILE=… npm run admin:grant -- email@example.com`.

### Neon free plan limit

The reference deployment runs on Neon's free plan, installed through the Vercel Marketplace. Each Neon project gets 100 compute-hours, 5 GB of network transfer (data read out of the database) and 0.5 GB of storage. When a monthly allowance runs out, Neon refuses connections until the next billing period starts. Every page that reads data then fails with `53000 Your account or project has exceeded the quota`, and the scheduled data jobs end with a warning. No data is lost. A database that grows past its storage allowance is blocked the same way until space is freed.

This happened on 2026-12-19, when the network transfer ran out. Crawlers requested school profiles thousands of times a day, and every request read the database again. Three things now keep it within the plan:

- Public reads go through `src/lib/public-cache.ts`: each server instance keeps them in memory for up to a day, so a repeat request reads nothing. It does not use Vercel's data cache, which is billed per read and write. Admin publish actions and data jobs bump the one-row `public_data_version` table (migration 0042), and every instance drops its copy within 30 seconds.
- `src/app/robots.ts` blocks every URL with a query string and asks SEO-tool crawlers to stay out entirely, and `src/app/sitemap.ts` lists the real pages.
- The scheduled jobs keep only page bytes that published or pending data cites, and stop at 90% of the storage allowance (see `docs/ingestion.md#scheduled-refresh`).

To check usage, open Vercel → Storage → the Neon database → Open in Neon; the banner and the Projects page show the allowances and the reset date. If one runs out again, the free choice is to wait for the reset; upgrading the Neon plan brings the database back right away but costs money.

## 2. Vercel project

| Variable                       | Value                                                                                                                                                                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                 | Pooled Postgres URL (Sensitive)                                                                                                                                                                                                                                        |
| `BETTER_AUTH_SECRET`           | `openssl rand -base64 32` (Sensitive)                                                                                                                                                                                                                                  |
| `BETTER_AUTH_URL`              | `https://<production domain>`                                                                                                                                                                                                                                          |
| `TRUSTED_ORIGINS`              | Optional extra origins, e.g. a custom domain during cut-over                                                                                                                                                                                                           |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional. Enables verification and reset email. Without them, reset links are only logged, so set them before real users sign up.                                                                                                                                      |
| `STORAGE_*`                    | Optional S3-compatible private bucket. Without it, documents are stored in Postgres (`database` driver, 4 MB limit).                                                                                                                                                   |
| `AI_GATEWAY_API_KEY`           | Optional. On Vercel the AI advisor authenticates with OIDC automatically once AI Gateway is enabled for the team.                                                                                                                                                      |
| `AI_MODEL`                     | Optional gateway model id for the advisor (default `google/gemini-2.5-flash`). Production uses the default. Paid models such as `anthropic/claude-haiku-5.5` need AI Gateway credit; on the free tier the gateway refuses them and the advisor shows only the records. |
| `AI_ADVISOR_DISABLED`          | Optional. `1` turns the AI explanation off; the advisor then shows only the verified records.                                                                                                                                                                          |

Each advisor model call writes one row to `advisor_usage` (model, outcome, tokens and the cost the gateway reports, with no user id or question text). The admin overview shows the last 30 days, and gateway requests are tagged `advisor` for the gateway's own spend report.

Deploy with Git integration or `vercel deploy --prod`. The build command is `next build`, and no `vercel.json` is required.

## 3. Verify

- `/` shows live dataset counts. `/schools` lists all schools, and `/schools/<slug>` shows sourced figures.
- Security headers: `curl -sI https://<domain>/ | grep -i content-security-policy`.
- Sign up, create an application, upload a document, then sign in as a second user and confirm the first user's URLs 404.
- `E2E_BASE_URL=https://<domain> npm run test:e2e` runs the Playwright suite against the deployment. The admin-grant step needs direct database access. Once email is configured, sign-up requires email verification, so run the signed-in specs against an environment without `RESEND_API_KEY` (local or a preview), and only the public specs (`public.spec.ts`, `mobile.spec.ts`) against production.

## Refreshing data

Hosted free-tier databases cannot hold the raw source archive (PDF/XLSX evidence), so the reference deployment ingests locally and copies the public data up:

```bash
npm run data:refresh            # plus data:admissions etc., against the local Docker database
bash scripts/db/sync-public-data.sh .env.neon-prod
```

The script replaces only public reference tables (never accounts or workspaces), strips binary snapshot bytes (hashes and URLs are kept), and runs in one transaction that re-validates every foreign key.

It refuses to run when production holds a manual override, or a review decision that the local database does not hold with the same outcome. To carry production's decisions, export them and replay them locally first (`npm run admin:review -- apply decisions.json`), then copy.

### Order for a release that changes the schema

1. Back up production: `pg_dump` to a file outside the repository.
2. Apply migrations to production. Migrations are written so the running release keeps working on the new schema.
3. Copy public data.
4. Merge to `main`, which deploys.
5. Check the live site.

### Scheduled refreshes

`.github/workflows/data-refresh.yml` runs the data jobs weekly once the owner adds the `PRELAW_DATABASE_URL` repository secret (see [ingestion.md](ingestion.md#scheduled-refresh)). They can also be run by hand from a trusted machine. New candidate changes appear in **Admin → Review queue**. `.github/workflows/data-jobs.yml` uses the same secret to run the jobs admins queue in **Admin → Data jobs** every six hours; Vercel itself never runs them.
