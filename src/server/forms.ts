import "server-only";
import { redirect } from "next/navigation";

export const str = (fd: FormData, k: string): string => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
export const bool = (fd: FormData, k: string): boolean =>
  fd.get(k) === "on" || fd.get(k) === "true" || fd.get(k) === "1";
export const list = (fd: FormData, k: string): string[] =>
  fd.getAll(k).filter((v): v is string => typeof v === "string" && v.length > 0);

/**
 * Redirect back to `path` (which may end in "#fragment") carrying a short status message
 * (rendered by <FlashMessage/>).
 * Only our own action messages are passed; they never contain database details.
 */
export function backWith(
  path: string,
  result: { ok: true } | { ok: false; error: string; code?: string },
  successMessage = "Saved.",
): never {
  if (!result.ok && result.code === "unauthenticated")
    redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  // A fragment ("#section") must stay at the end, after the status message.
  const hashAt = path.indexOf("#");
  const base = hashAt === -1 ? path : path.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : path.slice(hashAt);
  const sep = base.includes("?") ? "&" : "?";
  const msg = result.ok
    ? `ok=${encodeURIComponent(successMessage)}`
    : `error=${encodeURIComponent(result.error.slice(0, 200))}`;
  redirect(`${base}${sep}${msg}${hash}`);
}
