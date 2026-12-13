# Security

## Authentication (Better Auth, `src/lib/auth.ts`)

- Email and password: minimum 10 characters, hashed by Better Auth (scrypt).
- Email verification is required when an email provider is configured (`RESEND_API_KEY` + `EMAIL_FROM`). Password reset links are single-use and expire.
- Sessions last 14 days and refresh daily. Cookies are `HttpOnly` and `SameSite=Lax`, and `Secure` on HTTPS origins.
- Account deletion (Settings) requires the password and removes the user, all workspace rows (FK cascades) and all stored documents.
- Better Auth rejects requests whose `Origin` is not the app URL or in `TRUSTED_ORIGINS` (CSRF defense for the auth API). Server Actions have Next.js's built-in origin check.

## Authorization

- `proxy.ts` only redirects visitors who have no session cookie. **It is not the security boundary.**
- Every protected page calls `requireUser()`. Every Server Action and route handler resolves the session itself. Admin pages and actions call `checkAdmin()` / `assertAdmin()` against `user_roles`.
- **Row-level security** (see [database.md](database.md)): all private reads and writes run through `withUserScope(userId)`, which sets `app.user_id` and switches to the `prelaw_app_user` role for the transaction. Postgres policies restrict every private table to the owner's rows. Child rows must reference a parent owned by the same user.
- **IDOR:** ids in URLs are validated as UUIDs, and lookups run under RLS. Another user's application, essay or essay print view renders the 404 page, another user's essay export (`/api/essays/[id]/export`) returns 404, and another user's document download returns 403/404. Covered by `tests/integration/rls.test.ts`, `tests/integration/actions.test.ts`, `tests/integration/portal.test.ts`, `tests/e2e/security.spec.ts` and `tests/e2e/portal.spec.ts`.

## Private documents (`src/lib/storage.ts`)

- Allowed types: PDF, DOCX, PNG and JPEG. The type is verified by **magic bytes**, not just the extension or the client MIME type. Maximum 4 MB by default (`DOCUMENT_MAX_BYTES`).
- File names are sanitized. Storage keys are random, and user-supplied names are never used as paths.
- Downloads use short-lived URLs. On S3 these are presigned URLs. With the database or local driver, the URL carries an HMAC signature (`DOCUMENT_URL_SECRET`) bound to the document **and the requesting user**, and is re-checked under RLS.
- Responses are `Content-Disposition: attachment` with `X-Content-Type-Options: nosniff`.

## Rate limits (`src/lib/rate-limit.ts`)

Atomic Postgres upsert counters (`rate_limits`) work across serverless instances:

| Key                                 | Limit              |
| ----------------------------------- | ------------------ |
| Auth API default                    | 100 / min per IP   |
| Sign-in                             | 8 / min per IP     |
| Sign-up                             | 10 / hour per IP   |
| Password reset / verification email | 5 / hour per IP    |
| Document upload                     | 60 / hour per user |
| AI advisor                          | 30 / hour per user |

## HTTP headers (`next.config.ts`)

- CSP: `default-src 'self'`, no third-party script origins, `frame-ancestors 'none'`, `form-action 'self'`, `object-src 'none'` and `upgrade-insecure-requests`.
- HSTS (2 years, preload), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`, and `Cross-Origin-Opener-Policy: same-origin`.
- `X-Powered-By` is removed.

## Redirects and external links

- `?next=` return paths go through `safeRedirectPath()`, which accepts only same-origin relative paths. `//evil.com`, `/\evil.com`, absolute URLs and control characters are rejected.
- External source links are rendered only if they parse as `http(s)` URLs (`safeExternalUrl`). They open with `rel="noopener noreferrer"`.

## Input validation

- All Server Action inputs are validated with Zod: length limits, enums, date formats and numeric ranges.
- Queries use Drizzle's parameterized builders. The few raw SQL fragments use bound parameters.

## Crawled content

- School pages are untrusted input. They are parsed as data with scripts, styles, forms and iframes removed, and are never executed or rendered as HTML. Extracted text is shown as plain text.
- The crawler follows links only within the law school's own site (`withinSchoolSite`), only over `http(s)`, and respects robots.txt.
- Program and source links are rendered only after `safeExternalUrl` accepts them.

## Public taxonomy endpoint

`GET /api/majors?q=` returns at most 12 matches, caps the query at 80 characters, uses bound parameters and is limited to 120 requests per minute per IP. It needs no session because the taxonomy is public reference data.

## Applicant selections

`applicant_profile_majors` and `applicant_practice_interests` are private tables under RLS. Submitted CIP codes and area slugs are checked against the catalog, and unknown values are dropped. Covered by `tests/integration/taxonomy.test.ts`.

## Secrets

- Secrets are read from environment variables on the server only. Only `NEXT_PUBLIC_DEFAULT_TIME_ZONE` reaches the browser.
- `.env*` is git-ignored (except `.env.example`). The AI advisor uses Vercel OIDC or `AI_GATEWAY_API_KEY` on the server, and model output is rendered as text, never HTML.

## Advisor sharing

- Nothing a student enters is visible to a human advisor by default. Access needs an accepted relationship and a grant for a specific scope (profile, LSAT, saved schools, applications, deadlines, progress) or a specific essay or document. Policies are SELECT-only, so advisors can never change student data.
- Ending or declining a relationship revokes its grants (trigger). Every grant and revocation is logged by a trigger into `advisor_sharing_events`, which cannot be updated.
- Document downloads re-check the grant when the signed link is used. Aggregate reports return NULL for any count below 5 from the database function itself.
- Administrators manage advisor accounts; they do not get a path to student essays or documents through the app.
- Advisor invitations by email never reveal whether an account uses an address: advisors have no direct access to `advising_invitations`, and the database functions they use return the same result either way and show a decline as waiting until it expires. A student can see, accept or decline an invitation only with its one-time link: 32 random bytes, shown once to the advisor, stored only as a SHA-256 hash, and accepted only by database functions that hash the presented token and require a pending, unexpired invitation addressed to the signed-in account's email. Every failure gives the same generic message and a 404. So an account registered with someone else's address (email is not verified while no provider is configured) cannot see or accept an invitation without the link. Tokens and invitation emails are never logged.

## Evidence hierarchy

- Each data source has an authority level (1 official law school page … 8 labeled secondary source). `applyRecord` sends a change from a lower-authority source to the review queue instead of applying it (`tests/integration/source-authority.test.ts`).
- Machine-discovered opportunities are candidates only. Publishing requires a reviewer's verification with a date, enforced by a CHECK constraint, and an admin's publish action. A reviewer's edit to a published listing is held as a pending revision until an admin approves it, and only admins add or edit the opportunity source registry (see [experience-finder.md](experience-finder.md#policy-decisions-2026-12)).

## AI advisor

- The advisor answers only from records retrieved from PreLaw Advisor's own database, and cites them. It is instructed not to predict admission odds or give legal advice.
- Student data is included only when the student ticks it for that question (highest official LSAT and GPA, LSAT history, saved opportunities, deadlines in the next 30 days), and always through `withUserScope`. Every record is labeled published, student-entered or calculated; the answer itself is labeled model-generated. Practice LSAT scores are never presented as official, and saved listings that are closed or past their deadline are marked CLOSED in the record text.
- Without `AI_GATEWAY_API_KEY`/OIDC, or when the model call fails, the records are shown without generated text.
- It is rate limited per user and is optional: the UI explains when it is not configured.
- Prompt injection (`src/lib/advisor/guard.ts`): records and the question are sent inside fenced `<records>` and `<question>` blocks with delimiter tags and control characters removed, and the system prompt treats their contents as data. The model has no tools, so injected text cannot fetch or change anything.
- Every generated answer is checked before it is shown. An admission chance, a best-school verdict, repeated instructions or a citation to a record that was not supplied withholds the answer; the student sees the verified records instead.

## Reporting

The repository is public. Report a vulnerability privately to the repository owner through
GitHub's "Report a vulnerability" (Security tab), not in a public issue or pull request.
