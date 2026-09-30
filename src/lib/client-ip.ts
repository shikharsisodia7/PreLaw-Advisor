/**
 * The caller's address for rate limiting. On Vercel the platform sets x-vercel-forwarded-for and
 * x-real-ip itself, so those are preferred; a client-supplied x-forwarded-for is used only when
 * neither is present (local development).
 */
export function clientIp(h: { get(name: string): string | null }): string {
  const pick = (v: string | null) => v?.split(",")[0]?.trim() || null;
  return (
    pick(h.get("x-vercel-forwarded-for")) ??
    pick(h.get("x-real-ip")) ??
    pick(h.get("x-forwarded-for")) ??
    "unknown"
  );
}
