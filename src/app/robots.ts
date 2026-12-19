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

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: [...PRIVATE_PATHS, "/*?", "/report", "/experience/*/report"],
      },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
