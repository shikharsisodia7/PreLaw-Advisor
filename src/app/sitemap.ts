import type { MetadataRoute } from "next";
import { asc, eq } from "drizzle-orm";
import { lawSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { LEGAL_CAREERS } from "@/lib/careers/catalog";
import { siteUrl } from "@/lib/site-url";
import { publicQuery } from "@/lib/public-cache";

// Built per request: crawlers fetch it rarely, and a build-time copy would go stale as schools
// change status.
export const dynamic = "force-dynamic";

/** Public pages that need no database lookup to list. */
export const STATIC_PATHS = [
  "/",
  "/schools",
  "/compare",
  "/areas-of-law",
  "/careers",
  "/careers/pathways",
  "/scholarships",
  "/resources",
  "/experience",
  "/world",
  "/degrees",
  "/undergraduate-majors",
  "/bar-admission",
  "/lsat-guide",
  "/admissions-guide",
  "/costs-and-outcomes",
  "/planner",
  "/about",
  "/methodology",
  "/for-advisors",
  "/for-institutions",
  "/privacy",
  "/terms",
];

export function sitemapEntries(base: string, schoolSlugs: string[]): MetadataRoute.Sitemap {
  const paths = [
    ...STATIC_PATHS,
    ...LEGAL_CAREERS.map((c) => `/careers/${c.slug}`),
    ...schoolSlugs.map((s) => `/schools/${s}`),
  ];
  return paths.map((p) => ({ url: `${base}${p}` }));
}

async function activeSchoolSlugs(): Promise<string[]> {
  try {
    const rows = await publicQuery(
      getDb()
        .select({ slug: lawSchools.slug })
        .from(lawSchools)
        .where(eq(lawSchools.directoryStatus, "active"))
        .orderBy(asc(lawSchools.slug)),
    );
    return rows.map((r) => r.slug);
  } catch (err) {
    // The pages without a lookup are still worth listing while the database is unavailable.
    console.error("sitemap: school list unavailable", err instanceof Error ? err.message : err);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapEntries(siteUrl(), await activeSchoolSlugs());
}
