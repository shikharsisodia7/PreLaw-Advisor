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
- **IDOR:** ids in URLs are validated as UUIDs, and lookups run under RLS. Another user's application or essay renders the 404 page, and another user's document download returns 403/404. Covered by `tests/integration/rls.test.ts`, `tests/integration/actions.test.ts` and `tests/e2e/security.spec.ts`.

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

## AI advisor

- The advisor answers only from records retrieved from PreLaw Advisor's own database, and cites them. It is instructed not to predict admission odds or give legal advice.
- It is rate limited per user and is optional: the UI explains when it is not configured.

## Reporting

This is a private repository. Report issues to the repository owner.
