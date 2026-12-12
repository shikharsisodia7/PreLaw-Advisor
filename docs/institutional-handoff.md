# Infrastructure and institutional handoff

This document is for a university office (for example a pre-law advising office or IT department)
that wants to evaluate, pilot or take over PreLaw Advisor. It describes how the system runs today,
what an institution would need to decide and provide, and what has **not** happened.

## Current status (2026-12)

- PreLaw Advisor is an independent project run by its owner. No university, including Santa Clara
  University, runs, hosts, funds, endorses or has reviewed it.
- No institutional approval, security review, accessibility review, privacy review or data-sharing
  agreement has been requested or obtained. Nothing in the repository or on the site should be read
  as a claim of institutional compliance.
- The footer and `/about` say so in a fixed independence notice, which must stay verbatim while
  this is true.

## How it runs today

| Part              | Service                                                           | Notes                                                                                              |
| ----------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Web application   | Vercel (Next.js 16, Node.js functions on Fluid Compute)           | Project `prelaw-advisor`; deploys from `main`                                                      |
| Database          | Neon Postgres 18                                                  | Public data and private workspaces in one database; private tables protected by row-level security |
| Authentication    | Better Auth (email and password), sessions in Postgres            | Sign-up can be limited to invited addresses or domains (`PILOT_SIGNUP_ALLOWLIST`)                  |
| Email             | Resend                                                            | Password reset and notifications                                                                   |
| Private documents | Postgres (`user_document_blobs`) or an optional private S3 bucket | Downloaded through short-lived signed links checked under RLS                                      |
| AI advisor        | Vercel AI Gateway (optional)                                      | Off unless a model is configured; answers only from cited records; see `docs/security.md`          |
| Data refresh      | GitHub Actions (`data-refresh.yml`), inert until a secret is set  | Publishes nothing automatically; changes go to a review queue                                      |
| Source code       | Public GitHub repository                                          | CI runs lint, typecheck, unit, integration and build checks; CodeQL and Dependabot are on          |

Configuration lives in Vercel environment variables (`docs/deployment.md` lists each). No secret is
stored in the repository.

## Data the system holds

See `docs/pilot.md` for the full table. In short:

- **Public data:** school facts from ABA disclosures and schools' own sites, each with its source and
  report year. Corrections are reviewed and keep history.
- **Student data:** account, profile, test scores, school lists, applications, essays, documents,
  deadlines and notes. Visible only to the student, enforced by Postgres row-level security and
  tested by integration tests.
- **Advisor access:** only what a student grants, one scope or item at a time, revocable, with an
  append-only log.
- **Not collected:** Social Security numbers, LSAC credentials, financial account details, or any
  data from LSAC.

## Decisions an institution would need to make

1. **Scope.** A pilot for invited students and advisors, or a service for all students.
2. **Hosting.** Keep the current Vercel and Neon setup under the institution's own accounts, or
   move to institution-managed infrastructure. Both work: the app needs Node.js 22+, Postgres 17+
   and an SMTP-compatible or Resend email sender.
3. **Sign-in.** Email and password today. Campus single sign-on (SAML or OIDC) would be new work.
4. **Privacy review.** Whether student workspace data counts as education records for the
   institution, what notice students receive, retention periods, and how deletion requests are
   handled. This needs the institution's privacy office; the project makes no claim here.
5. **Accessibility review.** The site is built and tested against WCAG 2.2 AA with automated checks
   (`tests/e2e/a11y.spec.ts`) and keyboard checks in the end-to-end tests. No independent or institutional audit has been done.
6. **Branding.** The site uses its own seal and an independent identity. Any institutional branding
   requires the institution's written permission and brand-office guidance.
7. **People.** Someone to review queued data changes (Admin → Review queue), answer issue reports,
   and manage advisor roles (Admin → Advisors).

## Taking over operation

1. Create institution-owned Vercel and Neon (or equivalent) accounts.
2. Restore a `pg_dump` of the public tables (not student data unless students consent to a move).
3. Set the environment variables from `docs/deployment.md`; generate new secrets.
4. Run `npm run db:migrate`, then deploy.
5. Add the `PRELAW_DATABASE_URL` secret to enable the weekly data refresh, or run the data jobs by
   hand.
6. Grant admin and advisor roles from the admin console.
7. Update the independence notice only when an affiliation actually exists, in wording the
   institution approves.

## Running costs

The current deployment runs on usage-based plans. The main cost drivers are function execution,
database compute and storage, outbound email and, if enabled, AI model calls (rate limited to 30
questions per student per hour). An institution should size these against its expected number of
students.

## Contacts and next steps

Questions go to the repository owner. No institutional contact has been designated.
