import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

/**
 * Crawl rules. Every page with a query string is disallowed: the directory's sort, page and
 * filter links (and the school tabs) multiply into thousands of URLs, and crawlers walking them
 * kept the database awake around the clock. The sitemap lists every real page instead.
 *
 * There is deliberately no `allow` list. Google picks the longest matching rule, so an
 * `allow: "/schools"` would beat `disallow: "/*?"` for `/schools?sort=…`.
 */
export const PRIVATE_PATHS = [
  "/api/",
  "/admin",
  "/dashboard",
  "/applications",
  "/essays",
  "/documents",
  "/settings",
  "/profile",
  "/saved",
  "/deadlines",
  // "/costs" alone would also hide the public /costs-and-outcomes page.
  "/costs$",
  "/costs/",
  "/advisor",
  "/recommenders",
];

/**
 * SEO-tool crawlers build backlink and keyword indexes for their customers; they send no readers.
 * In December 2026 Semrush alone requested school profiles hundreds of times a day. They all honour
 * robots.txt, so they are asked to stay out entirely. Search engines and AI search keep the
 * rules above.
 */
export const SEO_TOOL_CRAWLERS = [
  "SemrushBot",
  "SemrushBot-SA",
  "AhrefsBot",
  "MJ12bot",
  "DotBot",
  "BLEXBot",
  "DataForSeoBot",
  "Barkrowler",
  "SeekportBot",
  "serpstatbot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: [...PRIVATE_PATHS, "/*?", "/report", "/experience/*/report"],
      },
      { userAgent: SEO_TOOL_CRAWLERS, disallow: "/" },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
