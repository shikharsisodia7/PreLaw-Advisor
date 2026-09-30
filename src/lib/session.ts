import "server-only";
import { cache } from "react";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect, unstable_rethrow, notFound } from "next/navigation";
import { userRoles } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { safeRedirectPath } from "@/lib/safe-redirect";

export type SessionUser = { id: string; email: string; name: string; emailVerified: boolean };

/** The verified session user for this request, or null. Memoized per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) return null;
    const u = session.user;
    return { id: u.id, email: u.email, name: u.name, emailVerified: u.emailVerified };
  } catch (err) {
    // Let Next.js control-flow errors (dynamic rendering, redirects) propagate.
    unstable_rethrow(err);
    console.error("Session lookup failed", err instanceof Error ? err.message : "unknown");
    return null;
  }
});

/** Require a signed-in user; otherwise redirect to sign-in and come back afterwards. */
export async function requireUser(returnTo?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user)
    redirect(`/sign-in?next=${encodeURIComponent(safeRedirectPath(returnTo ?? "/dashboard"))}`);
  return user;
}

export const getUserRoles = cache(async (userId: string): Promise<Set<string>> => {
  const rows = await getDb()
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userId));
  return new Set(rows.map((r) => r.role));
});

export async function isAdmin(userId: string): Promise<boolean> {
  const rows = await getDb()
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(and(eq(userRoles.userId, userId), eq(userRoles.role, "admin")))
    .limit(1);
  return rows.length > 0;
}

export type AdminCheck =
  { ok: true; user: SessionUser } | { ok: false; reason: "unauthenticated" | "forbidden" };

/** Server-side admin authorization, independent of what the UI shows. */
export async function checkAdmin(): Promise<AdminCheck> {
  const user = await getSessionUser();
  if (!user) return { ok: false, reason: "unauthenticated" };
  const roles = await getUserRoles(user.id);
  if (!roles.has("admin")) return { ok: false, reason: "forbidden" };
  return { ok: true, user };
}

/** For server actions: throws instead of redirecting. */
export async function assertAdmin(): Promise<SessionUser> {
  const res = await checkAdmin();
  if (!res.ok) throw new Error("Not authorized");
  return res.user;
}

/**
 * Authorization for an admin page. A layout is not a security boundary (it may not re-render
 * when a page is requested on its own), so every admin page calls this before it reads data.
 * A visitor who is not an admin gets a 404, which does not reveal that the page exists.
 */
export async function requireAdminPage(path: string): Promise<SessionUser> {
  const res = await checkAdmin();
  if (!res.ok) {
    if (res.reason === "unauthenticated") redirect(`/sign-in?next=${encodeURIComponent(path)}`);
    notFound();
  }
  return res.user;
}
