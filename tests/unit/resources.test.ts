import { describe, expect, it } from "vitest";
import {
  activeFilterCount,
  categoriesMatching,
  categoryHref,
  escapeLike,
  filtersToQuery,
  fold,
  FOLD_FROM,
  FOLD_TO,
  matchesResource,
  parseResourceFilters,
  pickRoundRobin,
  resourcesHref,
  searchTerms,
} from "@/lib/resources/filters";
import {
  AI_REVIEW_PREFIX,
  CATEGORY_DESCRIPTIONS,
  CATEGORY_LABELS,
  RESOURCE_CATEGORIES,
} from "@/lib/resources/labels";
import {
  classifyResourceCheck,
  isChallengePage,
  looksNotFound,
  pageSummary,
  samePage,
} from "@/lib/resources/link-status";
import {
  RESOURCE_SEED,
  RESOURCE_SEED_VERSION,
  validateResourceSeed,
  verificationFor,
  type SeedResource,
} from "@/lib/resources/seed";

describe("resource filters", () => {
  it("parses whitelisted values and drops anything else", () => {
    const f = parseResourceFilters({
      q: "  fee   waiver ",
      category: "fee_waivers",
      audience: "advisors",
      org: "federal_government",
      type: "official_tool",
    });
    expect(f).toEqual({
      q: "fee waiver",
      category: "fee_waivers",
      audience: "advisors",
      org: "federal_government",
      type: "official_tool",
    });
    expect(activeFilterCount(f)).toBe(5);
    const bad = parseResourceFilters({
      category: "rankings",
      audience: "both",
      org: "x'; drop table",
      type: ["nope"],
    });
    expect(bad).toEqual({ q: null, category: null, audience: null, org: null, type: null });
  });

  it("accepts the hyphenated keys the site navigation links to", () => {
    expect(parseResourceFilters({ category: "fee-waivers" }).category).toBe("fee_waivers");
    expect(parseResourceFilters({ category: "Bar-Admission" }).category).toBe("bar_admission");
    expect(parseResourceFilters({ audience: "advisors" }).audience).toBe("advisors");
    expect(parseResourceFilters({ org: "bar-admission-authority" }).org).toBe(
      "bar_admission_authority",
    );
  });

  it("round-trips through the query string with hyphenated keys", () => {
    const f = parseResourceFilters({ q: "MPRE", category: "bar_admission", org: "court" });
    const q = filtersToQuery(f);
    expect(q).toBe("q=MPRE&category=bar-admission&org=court");
    expect(parseResourceFilters(Object.fromEntries(new URLSearchParams(q)))).toEqual(f);
    expect(resourcesHref(f, { q: null, org: null })).toBe("/resources?category=bar-admission");
    expect(resourcesHref(parseResourceFilters({}))).toBe("/resources");
    expect(categoryHref("fee_waivers")).toBe("/resources?category=fee-waivers");
  });

  it("caps the query length", () => {
    const f = parseResourceFilters({ q: "a".repeat(500) });
    expect(f.q).toHaveLength(100);
  });

  it("splits search terms, keeping quoted phrases and folding accents", () => {
    expect(searchTerms(null)).toEqual([]);
    expect(searchTerms('Résumé "fee waiver" a fee')).toEqual(["resume", "fee waiver", "fee"]);
    expect(searchTerms("x ".repeat(3) + "one two three four five six seven eight nine")).toEqual([
      "one",
      "two",
      "three",
      "four",
      "five",
      "six",
      "seven",
      "eight",
    ]);
  });

  it("keeps the SQL fold table in step with fold()", () => {
    expect(FOLD_FROM).toHaveLength(FOLD_TO.length);
    for (let i = 0; i < FOLD_FROM.length; i++) expect(fold(FOLD_FROM[i]!)).toBe(FOLD_TO[i]);
  });

  it("matches category names as search terms", () => {
    expect(categoriesMatching("fee")).toContain("fee_waivers");
    expect(categoriesMatching("resume")).toEqual(["resumes"]);
    expect(categoriesMatching("zzz")).toEqual([]);
  });

  it("escapes LIKE wildcards", () => {
    expect(escapeLike("100%_\\")).toBe("100\\%\\_\\\\");
  });

  it("filters seed resources the same way the SQL search does", () => {
    const r = {
      title: "LSAC Fee Waivers",
      organization: "LSAC",
      description: "Covers LSAT and CAS costs.",
      categories: ["fee_waivers", "lsat"],
      audience: "both",
      organizationType: "testing_and_application",
      resourceType: "official_guide",
    };
    const none = parseResourceFilters({});
    expect(matchesResource(r, none)).toBe(true);
    expect(matchesResource(r, { ...none, audience: "advisors" })).toBe(true); // "both"
    expect(matchesResource({ ...r, audience: "students" }, { ...none, audience: "advisors" })).toBe(
      false,
    );
    expect(matchesResource(r, { ...none, category: "gre" })).toBe(false);
    expect(matchesResource(r, { ...none, q: "waiver cas" })).toBe(true);
    expect(matchesResource(r, { ...none, q: "waiver gre" })).toBe(false);
    expect(matchesResource(r, { ...none, q: "application fee" })).toBe(true); // via label
  });
});

describe("related resource selection", () => {
  it("takes one resource per category in turn, primary category first, without repeats", () => {
    const rows = [
      { id: "a1", categories: ["a"] },
      { id: "a2", categories: ["a", "b"] },
      { id: "a3", categories: ["a"] },
      { id: "b1", categories: ["b"] },
      { id: "c1", categories: ["c", "a"] },
    ];
    expect(pickRoundRobin(rows, ["a", "b", "c"], 4).map((r) => r.id)).toEqual([
      "a1",
      "b1",
      "c1",
      "a2",
    ]);
    expect(pickRoundRobin(rows, ["b"], 5).map((r) => r.id)).toEqual(["b1", "a2"]);
    expect(pickRoundRobin(rows, ["z"], 3)).toEqual([]);
  });
});

describe("resource link classification", () => {
  it("compares addresses ignoring scheme, www, case, trailing slash and fragment", () => {
    expect(samePage("https://www.lsac.org/lsat/", "http://LSAC.org/lsat#top")).toBe(true);
    expect(samePage("https://lsac.org/lsat?a=1", "https://lsac.org/lsat?a=2")).toBe(false);
    expect(samePage("https://lsac.org/lsat", "https://lsac.org/lsat-dates")).toBe(false);
  });

  it("classifies failures", () => {
    const fail = (status: number | null, code = "http_error") =>
      classifyResourceCheck({ ok: false, status, code });
    expect(fail(404)).toBe("broken");
    expect(fail(410)).toBe("broken");
    expect(fail(403)).toBe("blocked");
    expect(fail(429)).toBe("blocked");
    expect(fail(null, "robots_disallowed")).toBe("blocked");
    expect(fail(null, "content_type")).toBe("ok");
    expect(fail(null, "timeout")).toBe("unreachable");
  });

  it("classifies successful fetches as ok, moved, broken (soft 404) or blocked (challenge)", () => {
    const url = "https://x.org/a";
    const okAt = (finalUrl: string, title: string, challenge = false) =>
      classifyResourceCheck({ ok: true, status: 200, url, finalUrl, title, challenge });
    expect(okAt("https://www.x.org/a/", "A")).toBe("ok");
    expect(okAt("https://x.org/elsewhere", "B")).toBe("moved");
    expect(okAt(url, "Page Not Found | X")).toBe("broken");
    expect(okAt(url, "Just a moment...", true)).toBe("blocked");
  });

  it("recognizes not-found and challenge pages", () => {
    expect(looksNotFound("404 - Page not found", null)).toBe(true);
    expect(looksNotFound("Applying to Law School", "Applying")).toBe(false);
    expect(isChallengePage("Just a moment...", "")).toBe(true);
    expect(isChallengePage("LSAT Scoring", "The LSAT is scored")).toBe(false);
  });

  it("summarizes a page without a DOM library", () => {
    const html = `<html><head><title> LSAT &amp; CAS Fees | LSAC </title>
      <meta name="description" content="Fees &#8212; current"></head>
      <body><h1>LSAT <em>&amp;</em> CAS Fees</h1></body></html>`;
    expect(pageSummary(html)).toEqual({
      title: "LSAT & CAS Fees | LSAC",
      heading: "LSAT & CAS Fees",
      description: "Fees — current",
    });
    expect(pageSummary("no markup")).toEqual({ title: null, heading: null, description: null });
  });
});

describe("resource seed", () => {
  it("passes validation and has 120 or more resources", () => {
    expect(validateResourceSeed()).toEqual([]);
    expect(RESOURCE_SEED.length).toBeGreaterThanOrEqual(120);
    expect(RESOURCE_SEED_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
  });

  it("has at least six resources on each topic that used to be thin", () => {
    const on = (c: string) => RESOURCE_SEED.filter((r) => r.categories.includes(c as never));
    const primary = (c: string) => RESOURCE_SEED.filter((r) => r.categories[0] === c);
    for (const c of ["interviews", "fee_waivers", "scholarships"])
      expect(primary(c).length, c).toBeGreaterThanOrEqual(6);
    // Transfer used to have nothing filed primarily under it.
    expect(primary("transfer_admissions").length).toBeGreaterThanOrEqual(6);
    for (const c of ["interviews", "transfer_admissions", "fee_waivers", "scholarships"])
      for (const r of on(c)) expect(r.url, r.slug).toMatch(/^https:\/\//);
  });

  it("covers every category", () => {
    for (const c of RESOURCE_CATEGORIES) {
      expect(
        RESOURCE_SEED.some((r) => r.categories.includes(c)),
        c,
      ).toBe(true);
      expect(CATEGORY_LABELS[c]).toBeTruthy();
      expect(CATEGORY_DESCRIPTIONS[c]).toBeTruthy();
    }
  });

  it("lists no commercial test prep, rankings or LSAC account pages", () => {
    const banned =
      /kaplan|princeton ?review|powerscore|7sage|blueprint|magoosh|usnews|us news|rankings?\b|lsac\.org\/.*login|os\.lsac/i;
    for (const r of RESOURCE_SEED) {
      expect(`${r.url} ${r.title} ${r.organization}`, r.slug).not.toMatch(banned);
      expect(r.description, r.slug).not.toMatch(/\bbest\b|\btop[- ]\d|law majors?/i);
    }
  });

  it("writes verification notes with the delegated-review prefix and no invented dates", () => {
    for (const r of RESOURCE_SEED) {
      const v = verificationFor(r.evidence);
      expect(v.verificationNote.startsWith(AI_REVIEW_PREFIX), r.slug).toBe(true);
      expect(v.verificationNote.length).toBeLessThanOrEqual(2000);
      if (r.evidence.kind === "fetched") {
        expect(v.verificationStatus).toBe("verified");
        expect(v.lastVerifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      } else {
        expect(v.verificationStatus).toBe("not_machine_verified");
        expect(v.lastVerifiedOn).toBeNull();
      }
    }
  });

  it("records blocked sites as not machine-verified, never as verified", () => {
    const host = (u: string) => new URL(u).hostname.replace(/^www\./, "");
    const aba = RESOURCE_SEED.filter((r) => host(r.url) === "americanbar.org");
    const fsa = RESOURCE_SEED.filter((r) => host(r.url) === "studentaid.gov");
    expect(aba.length).toBeGreaterThan(0);
    expect(fsa.length).toBeGreaterThan(0);
    for (const r of [...aba, ...fsa]) expect(r.evidence.kind, r.slug).toBe("blocked");
  });

  it("rejects bad entries", () => {
    const good = RESOURCE_SEED[0]!;
    const bad: SeedResource[] = [
      { ...good, slug: "Bad Slug" },
      { ...good, slug: "dupe-a", url: "http://insecure.example.org/" },
      { ...good, slug: "dupe-a", url: "https://x.example.org/", categories: [] },
      { ...good, slug: "lsac-login", url: "https://os.lsac.org/Logon/Access.aspx" },
    ];
    const problems = validateResourceSeed(bad).join("\n");
    expect(problems).toMatch(/invalid slug/);
    expect(problems).toMatch(/https/);
    expect(problems).toMatch(/duplicate slug/);
    expect(problems).toMatch(/1 to 6 categories/);
    expect(problems).toMatch(/LSAC account pages/);
  });
});
