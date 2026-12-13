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
  "/advisor-portal",
  "/advising",
  "/lsat",
  "/saved-opportunities",
  "/saved-scholarships",
  "/saved-resources",
  "/finances",
  "/bar-planning",
  "/interviews",
  "/settings",
  "/admin",
];

/**
 * Optimistic routing only: forwards the current path to server components and sends visitors
 * without a session cookie straight to sign-in. It is NOT the authorization boundary — every
 * protected page, server action and route handler verifies the session (and admin role) itself.
 */
/**
 * Content Security Policy with a fresh nonce per request. Scripts run only if they carry the
 * nonce (or were loaded by one that does), so an injected inline script is blocked. Styles keep
 * 'unsafe-inline' because React writes style attributes, which cannot carry a nonce. Signed
 * document URLs may point at the private object store, so its origin is added to connect-src and
 * frame-src only when configured. Pages must render per request for the nonce to reach the HTML;
 * the root layout reads request headers for that reason.
 */
function contentSecurityPolicy(nonce: string): string {
  const isDev = process.env.NODE_ENV !== "production";
  let storageOrigin = "";
  try {
    if (process.env.STORAGE_S3_ENDPOINT)
      storageOrigin = new URL(process.env.STORAGE_S3_ENDPOINT).origin;
  } catch {
    storageOrigin = "";
  }
  const store = storageOrigin ? [storageOrigin] : [];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(isDev ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...store],
    "frame-src": ["'self'", ...store],
    "frame-ancestors": ["'none'"],
    "form-action": ["'self'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
    ...(isDev ? {} : { "upgrade-insecure-requests": [] }),
  };
  return Object.entries(directives)
    .map(([k, v]) => [k, ...v].join(" "))
    .join("; ");
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-pathname", `${pathname}${search}`);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);

  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const hasSession =
      request.cookies.has("better-auth.session_token") ||
      request.cookies.has("__Secure-better-auth.session_token");
    if (!hasSession) {
      const url = request.nextUrl.clone();
      url.pathname = "/sign-in";
      const nextPath = `${pathname}${search}`;
      url.search = `?next=${encodeURIComponent(nextPath)}`;
      return NextResponse.redirect(url);
    }
  }
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/auth|icon.svg|favicon.ico).*)"],
};
