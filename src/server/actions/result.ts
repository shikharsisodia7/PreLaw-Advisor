/** Uniform, user-safe server action results. Raw database errors are never returned. */
export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { data?: undefined } : { data: T }))
  | {
      ok: false;
      error: string;
      code?: "unauthenticated" | "not_found" | "rate_limited" | "invalid" | "server";
    };

export function ok(): ActionResult;
export function ok<T>(data: T): ActionResult<T>;
export function ok<T>(data?: T): ActionResult<T> {
  return { ok: true, data } as ActionResult<T>;
}

export function fail(
  error: string,
  code?: "unauthenticated" | "not_found" | "rate_limited" | "invalid" | "server",
): { ok: false; error: string; code?: NonNullable<typeof code> } {
  return { ok: false, error, code };
}
