/**
 * Controlled-pilot sign-up. When `PILOT_SIGNUP_ALLOWLIST` is set, only listed addresses or
 * domains may create an account; research pages stay public. Unset means open sign-up.
 *
 *   PILOT_SIGNUP_ALLOWLIST="advisor@example.edu, @example.edu, student@example.com"
 *
 * An entry starting with "@" allows the whole domain (exact match, not subdomains). Existing
 * accounts are never affected: the list is checked only when an account is created.
 */
export function parseAllowlist(raw: string | undefined | null): {
  emails: Set<string>;
  domains: Set<string>;
} | null {
  const entries = (raw ?? "")
    .split(/[,\s;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (entries.length === 0) return null;
  const emails = new Set<string>();
  const domains = new Set<string>();
  for (const e of entries) {
    if (e.startsWith("@") && e.length > 1) domains.add(e.slice(1));
    else if (/^[^@\s]+@[^@\s]+$/.test(e)) emails.add(e);
  }
  return { emails, domains };
}

export function signupAllowed(email: string, raw = process.env.PILOT_SIGNUP_ALLOWLIST): boolean {
  const list = parseAllowlist(raw);
  if (!list) return true;
  const e = email.trim().toLowerCase();
  if (list.emails.has(e)) return true;
  const domain = e.split("@")[1];
  return !!domain && list.domains.has(domain);
}

export function pilotMode(): boolean {
  return parseAllowlist(process.env.PILOT_SIGNUP_ALLOWLIST) !== null;
}

export const PILOT_CLOSED_MESSAGE =
  "PreLaw Advisor accounts are open to invited pilot participants right now. You can still use every research page without an account.";
