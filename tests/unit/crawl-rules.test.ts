import { describe, expect, it } from "vitest";
import robots, { PRIVATE_PATHS, SEO_TOOL_CRAWLERS } from "@/app/robots";
import { sitemapEntries, STATIC_PATHS } from "@/app/sitemap";

function rule() {
  const r = robots().rules;
  const first = Array.isArray(r) ? r[0] : r;
  if (!first) throw new Error("robots() returned no rules");
  return first;
}

const asList = (v: string | string[] | undefined) => (v === undefined ? [] : [v].flat());

describe("robots.txt", () => {
  it("keeps crawlers off every URL with a query string", () => {
    expect(asList(rule().disallow)).toContain("/*?");
  });

  it("has no allow rule that would outrank the query-string block", () => {
    // Google applies the longest matching rule, so allow "/schools" would win over "/*?".
    expect(asList(rule().allow)).toEqual([]);
  });

  it("still blocks the signed-in and admin areas", () => {
    for (const p of PRIVATE_PATHS) expect(asList(rule().disallow)).toContain(p);
  });

  it("does not hide public pages that share a prefix with a private one", () => {
    const blocked = asList(rule().disallow).filter((p) => !p.includes("*") && !p.endsWith("$"));
    expect(blocked.some((p) => "/costs-and-outcomes".startsWith(p))).toBe(false);
  });

  it("asks SEO-tool crawlers to stay out entirely, and leaves search engines alone", () => {
    const rules = [robots().rules].flat();
    const seo = rules.find((r) => asList(r.userAgent).includes("SemrushBot"));
    expect(asList(seo?.disallow)).toEqual(["/"]);
    expect(SEO_TOOL_CRAWLERS.some((ua) => /google|bing|applebot|duckduck/i.test(ua))).toBe(false);
  });

  it("points crawlers at the sitemap", () => {
    expect(robots().sitemap).toMatch(/\/sitemap\.xml$/);
  });
});

describe("sitemap", () => {
  it("lists the public pages, careers and each active school without query strings", () => {
    const entries = sitemapEntries("https://example.test", ["yale-law-school"]);
    const urls = entries.map((e) => e.url);
    expect(urls).toContain("https://example.test/schools");
    expect(urls).toContain("https://example.test/schools/yale-law-school");
    expect(urls.some((u) => u.startsWith("https://example.test/careers/"))).toBe(true);
    expect(urls.every((u) => !u.includes("?"))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("still lists the public pages when the school list is unavailable", () => {
    const entries = sitemapEntries("https://example.test", []);
    expect(entries.length).toBeGreaterThanOrEqual(STATIC_PATHS.length);
  });
});
