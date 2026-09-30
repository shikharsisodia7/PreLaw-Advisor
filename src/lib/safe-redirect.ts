/**
 * Only allow same-origin relative paths as post-login redirect targets. Rejects absolute
 * URLs, protocol-relative URLs ("//evil.com"), backslash tricks and control characters.
 */
export function safeRedirectPath(
  input: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!input || typeof input !== "string") return fallback;
  let value = input.trim();
  try {
    value = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  if (/^\/+[a-z][a-z0-9+.-]*:/i.test(value)) return fallback;
  try {
    const u = new URL(value, "https://prelaw.invalid");
    if (u.origin !== "https://prelaw.invalid") return fallback;
    // URL normalization can turn "/..//evil.com" into "//evil.com", which a browser reads as
    // another host. The result must itself be a single-slash path.
    const out = `${u.pathname}${u.search}${u.hash}`;
    if (!/^\/(?![/\\])/.test(out)) return fallback;
    return out;
  } catch {
    return fallback;
  }
}
