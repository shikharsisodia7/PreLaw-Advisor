import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy. Scripts are same-origin (Next.js runtime) with the inline
 * bootstrap Next requires; no third-party script origins are allowed. Signed document URLs
 * may point at the configured private object store, so its origin is added to connect-src
 * and frame-src only when configured.
 */
function contentSecurityPolicy(): string {
  const storageOrigin = (() => {
    try {
      return process.env.STORAGE_S3_ENDPOINT ? new URL(process.env.STORAGE_S3_ENDPOINT).origin : "";
    } catch {
      return "";
    }
  })();
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(storageOrigin ? [storageOrigin] : [])],
    "frame-src": ["'self'", ...(storageOrigin ? [storageOrigin] : [])],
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

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["pg", "unpdf"],
  typedRoutes: false,
  turbopack: { root: import.meta.dirname },
  async redirects() {
    return [
      { source: "/fields-of-law", destination: "/areas-of-law", permanent: true },
      { source: "/fields-of-law/:slug", destination: "/areas-of-law/:slug", permanent: true },
      { source: "/practice-areas", destination: "/areas-of-law", permanent: true },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
