import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = [
  "/dashboard",
  "/profile",
  "/saved",
  "/applications",
  "/essays",
  "/recommenders",
  "/deadlines",
  "/documents",
  "/costs",
  "/advisor",
  "/settings",
  "/admin",
];

/**
 * Optimistic routing only: forwards the current path to server components and sends visitors
 * without a session cookie straight to sign-in. It is NOT the authorization boundary — every
 * protected page, server action and route handler verifies the session (and admin role) itself.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const headers = new Headers(request.headers);
  headers.set("x-pathname", `${pathname}${search}`);

  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const hasSession =
      request.cookies.has("better-auth.session_token") ||
      request.cookies.has("__Secure-better-auth.session_token");
    if (!hasSession) {
      const url = request.nextUrl.clone();
      url.pathname = "/sign-in";
      url.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
      return NextResponse.redirect(url);
    }
  }
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/auth|icon.svg|favicon.ico).*)"],
};
