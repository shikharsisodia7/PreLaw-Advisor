import "server-only";
import { notFound, redirect } from "next/navigation";
import { getSessionUser, getUserRoles, type SessionUser } from "@/lib/session";

/*
 * Experience Finder roles. Reviewers (app role `data_reviewer` or `admin`) review candidates,
 * verify, edit and record checks. Publishing and unpublishing need `admin`. Every page and
 * action calls these itself; the admin layout is not a security boundary.
 */

export type ReviewerCheck =
  | { ok: true; user: SessionUser; isAdmin: boolean }
  | { ok: false; reason: "unauthenticated" | "forbidden" };

export async function checkReviewer(): Promise<ReviewerCheck> {
  const user = await getSessionUser();
  if (!user) return { ok: false, reason: "unauthenticated" };
  const roles = await getUserRoles(user.id);
  const isAdmin = roles.has("admin");
  if (!isAdmin && !roles.has("data_reviewer")) return { ok: false, reason: "forbidden" };
  return { ok: true, user, isAdmin };
}

/** For actions: the reviewer, or null when the caller may not review. */
export async function assertReviewer(): Promise<{ user: SessionUser; isAdmin: boolean } | null> {
  const r = await checkReviewer();
  return r.ok ? { user: r.user, isAdmin: r.isAdmin } : null;
}

/** For actions: an administrator (the only role allowed to publish or unpublish), or null. */
export async function assertPublisher(): Promise<SessionUser | null> {
  const r = await checkReviewer();
  return r.ok && r.isAdmin ? r.user : null;
}

/** For pages: signed-out visitors go to sign-in, everyone else without the role gets a 404. */
export async function requireReviewerPage(
  path: string,
): Promise<{ user: SessionUser; isAdmin: boolean }> {
  const r = await checkReviewer();
  if (!r.ok) {
    if (r.reason === "unauthenticated") redirect(`/sign-in?next=${encodeURIComponent(path)}`);
    notFound();
  }
  return { user: r.user, isAdmin: r.isAdmin };
}
