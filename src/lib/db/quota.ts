/**
 * Neon's free plan stops a database for the rest of the billing period once its monthly compute
 * allowance is used up. Every query then fails with SQLSTATE 53000 and a message such as "Your
 * account or project has exceeded the compute time quota". Drizzle wraps the driver error, so the
 * code and message may sit on `cause`.
 */
const QUOTA_MESSAGE = /exceeded the [a-z ]*quota/i;

export function isQuotaExceeded(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e && depth < 5; depth++) {
    if (typeof e !== "object") return false;
    const { code, message, cause } = e as { code?: unknown; message?: unknown; cause?: unknown };
    if (code === "53000") return true;
    if (typeof message === "string" && QUOTA_MESSAGE.test(message)) return true;
    e = cause;
  }
  return false;
}
