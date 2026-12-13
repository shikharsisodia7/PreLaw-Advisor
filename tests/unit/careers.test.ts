import { describe, expect, it } from "vitest";
import { findCareer, LEGAL_CAREERS } from "@/lib/careers/catalog";
import { formatOutlook, formatWage } from "@/lib/careers/format";
import { LABOR_FIGURES } from "@/lib/careers/labor";
import { CAREER_FAMILIES, NOT_REPORTED } from "@/lib/careers/labels";
import {
  compareHref,
  filtersToQuery,
  groupByFamily,
  MAX_COMPARE,
  parseCareerFilters,
  parseCompareSlugs,
  scoreCareer,
  searchCareers,
  type CareerListItem,
} from "@/lib/careers/search";
import { CAREER_SOURCES } from "@/lib/careers/sources";
import type { CareerSeed } from "@/lib/careers/types";
import { validateCareerCatalog } from "@/lib/careers/validate";
import { sortedOrganizations } from "@/lib/careers/organizations";
import { CAREER_SETTING_KEYS } from "@/lib/taxonomy/career-settings";
import { PRACTICE_AREAS, resolveArea, validateCatalog } from "@/lib/taxonomy/practice-areas";

const items: CareerListItem[] = LEGAL_CAREERS.map((c, i) => ({
  slug: c.slug,
  title: c.title,
  family: c.family,
  pathway: c.pathway,
  shortDescription: c.short,
  educationMinimum: c.educationMinimum,
  requiresJd: c.requiresJd,
  requiresLicense: c.requiresLicense,
  careerSettings: [...c.settings],
  areaSlugs: [...c.areas],
  aliases: c.aliases ?? [],
  sortOrder: (i + 1) * 10,
}));
const slugsOf = (list: CareerListItem[]) => list.map((c) => c.slug);

describe("career catalog", () => {
  it("passes validation", () => {
    expect(validateCareerCatalog()).toEqual([]);
  });

  it("covers the owner's list with 70–100 roles across every family", () => {
    expect(LEGAL_CAREERS.length).toBeGreaterThanOrEqual(70);
    expect(LEGAL_CAREERS.length).toBeLessThanOrEqual(100);
    for (const f of CAREER_FAMILIES) expect(LEGAL_CAREERS.some((c) => c.family === f)).toBe(true);
    for (const slug of [
      "patent-agent",
      "paralegal",
      "court-reporter",
      "compliance-officer",
      "government-relations-lobbyist",
      "judicial-law-clerk",
      "administrative-law-judge",
      "jag-attorney",
      "public-defender",
      "mediator",
      "law-professor",
      "legal-aid-attorney",
      "in-house-counsel",
    ])
      expect(findCareer(slug), slug).toBeDefined();
  });

  it("has unique slugs, known related careers and known areas of law", () => {
    const slugs = new Set(LEGAL_CAREERS.map((c) => c.slug));
    expect(slugs.size).toBe(LEGAL_CAREERS.length);
    const areas = new Set(PRACTICE_AREAS.map((a) => a.slug));
    for (const c of LEGAL_CAREERS) {
      for (const r of c.related) {
        expect(slugs.has(r), `${c.slug} → ${r}`).toBe(true);
        expect(r).not.toBe(c.slug);
      }
      expect(c.areas.length).toBeGreaterThan(0);
      for (const a of c.areas) expect(areas.has(a), `${c.slug} area ${a}`).toBe(true);
      for (const s of c.settings) expect(CAREER_SETTING_KEYS.has(s)).toBe(true);
    }
  });

  it("classifies J.D. and non-J.D. roles consistently", () => {
    for (const c of LEGAL_CAREERS) {
      if (c.pathway === "non_jd") {
        expect(c.requiresJd, c.slug).toBe("not_required");
        expect(c.educationMinimum, c.slug).not.toBe("jd");
      }
      if (c.pathway === "jd") {
        expect(c.requiresJd, c.slug).toBe("required");
        expect(c.educationMinimum, c.slug).toBe("jd");
      }
      if (c.requiresLicense === "required") expect(c.requiresJd, c.slug).toBe("required");
    }
    // Spot checks against the cited official sources.
    expect(findCareer("patent-agent")).toMatchObject({
      pathway: "non_jd",
      requiresJd: "not_required",
      requiresLicense: "not_required",
    });
    expect(findCareer("patent-agent")!.certification).toMatch(/USPTO/);
    expect(findCareer("paralegal")).toMatchObject({
      requiresJd: "not_required",
      requiresLicense: "not_required",
      educationMinimum: "associate",
    });
    expect(findCareer("public-defender")).toMatchObject({
      requiresJd: "required",
      requiresLicense: "required",
    });
    expect(findCareer("mediator")!.requiresJd).toBe("not_required");
    expect(findCareer("government-relations-lobbyist")!.certification).toMatch(
      /Lobbying Disclosure Act/,
    );
  });

  it("gives every career at least one official https source and never a 'required major'", () => {
    for (const c of LEGAL_CAREERS) {
      expect(c.sources.length, c.slug).toBeGreaterThan(0);
      for (const s of c.sources) expect(CAREER_SOURCES[s].url).toMatch(/^https:\/\//);
      expect(c.majorsNote).not.toMatch(/required major/i);
      expect(c.exampleDay.length).toBeGreaterThan(0);
    }
  });

  it("maps labor figures only to corresponding occupations", () => {
    for (const c of LEGAL_CAREERS) {
      if (c.requiresLicense === "required" && c.soc !== "alj")
        expect(c.soc, c.slug).toBe("lawyers");
    }
    expect(findCareer("paralegal")!.soc).toBe("paralegals");
    expect(findCareer("court-reporter")!.soc).toBe("court_reporters");
    expect(findCareer("patent-agent")!.soc).toBeUndefined();
    expect(findCareer("government-relations-lobbyist")!.soc).toBeUndefined();
    for (const f of Object.values(LABOR_FIGURES)) {
      expect(f.socCode).toMatch(/^\d{2}-\d{4}$/);
      if (f.medianAnnualWage !== null) expect(f.medianAnnualWage).toBeGreaterThan(0);
      expect(f.sourceUrl).toMatch(/^https:\/\/(www\.bls\.gov|www\.onetonline\.org)\//);
      expect(f.retrievedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(LABOR_FIGURES.lawyers).toMatchObject({
      socCode: "23-1011",
      medianAnnualWage: 159670,
      referencePeriod: "May 2025",
    });
  });

  it("reports catalog problems instead of accepting them", () => {
    const base = findCareer("paralegal")!;
    const bad = (patch: Partial<CareerSeed>) =>
      validateCareerCatalog([{ ...base, related: [], ...patch }]);
    expect(validateCareerCatalog([base, base]).join()).toMatch(/Duplicate slug paralegal/);
    expect(bad({ pathway: "non_jd", requiresJd: "required" }).join()).toMatch(/non-J.D./);
    expect(bad({ pathway: "jd", requiresJd: "common" }).join()).toMatch(/must require a J.D./);
    expect(bad({ requiresLicense: "required" }).join()).toMatch(/law license is required/);
    expect(bad({ sources: [] }).join()).toMatch(/no source/);
    expect(bad({ related: ["missing-career"] }).join()).toMatch(/unknown career/);
    expect(bad({ areas: ["not-an-area"] }).join()).toMatch(/unknown area/);
    expect(bad({ short: "x".repeat(141) }).join()).toMatch(/short description/);
    expect(bad({ overview: "The best job in law." }).join()).toMatch(/banned wording/);
  });
});

describe("practice-area catalog extensions", () => {
  it("stays valid and resolves the owner's additional areas", () => {
    expect(validateCatalog()).toEqual([]);
    expect(resolveArea("Private Equity")).toBe("private-equity-funds");
    expect(resolveArea("contract law")).toBe("commercial-law");
    expect(resolveArea("FDA law")).toBe("bioethics-life-sciences-law");
    expect(resolveArea("Pharmaceutical Law")).toBe("bioethics-life-sciences-law");
    expect(resolveArea("Telecommunications Law")).toBe("media-communications-law");
    expect(resolveArea("Internet Governance")).toBe("technology-law");
    expect(resolveArea("Legislative Practice")).toBe("government-public-sector-law");
    expect(resolveArea("Federal Practice")).toBe("litigation");
    expect(resolveArea("Arbitration")).toBe("alternative-dispute-resolution");
    expect(resolveArea("Estate Planning")).toBe("trusts-estates");
    expect(resolveArea("Consumer Protection")).toBe("consumer-law");
    expect(resolveArea("Digital Assets")).toBe("fintech-law");
  });
});

describe("career search", () => {
  it("matches titles, aliases and descriptions, closest wording first", () => {
    const patent = slugsOf(searchCareers(items, parseCareerFilters({ q: "patent" })));
    expect(patent.slice(0, 2).sort()).toEqual(["patent-agent", "patent-attorney"]);
    expect(slugsOf(searchCareers(items, parseCareerFilters({ q: "Patent agent" })))[0]).toBe(
      "patent-agent",
    );
    // Alias match.
    expect(slugsOf(searchCareers(items, parseCareerFilters({ q: "M&A lawyer" })))[0]).toBe(
      "mergers-acquisitions-attorney",
    );
  });

  it("requires every word to match and is deterministic", () => {
    expect(searchCareers(items, parseCareerFilters({ q: "patent zebra" }))).toEqual([]);
    const a = slugsOf(searchCareers(items, parseCareerFilters({ q: "court" })));
    const b = slugsOf(searchCareers(items, parseCareerFilters({ q: "court" })));
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(1);
  });

  it("scores zero for no match and ignores case and punctuation", () => {
    const pd = items.find((i) => i.slug === "public-defender")!;
    expect(scoreCareer(pd, "PUBLIC-DEFENDER")).toBeGreaterThan(0);
    expect(scoreCareer(pd, "astronaut")).toBe(0);
  });

  it("keeps catalog order with no query", () => {
    expect(slugsOf(searchCareers(items, parseCareerFilters({})))).toEqual(slugsOf(items));
  });

  it("filters by family, pathway, J.D., license, education, setting and area", () => {
    const run = (sp: Record<string, string>) => searchCareers(items, parseCareerFilters(sp));
    expect(run({ family: "judiciary" }).every((c) => c.family === "judiciary")).toBe(true);
    expect(run({ pathway: "non_jd" }).every((c) => c.pathway === "non_jd")).toBe(true);
    expect(run({ jd: "not_required" }).every((c) => c.requiresJd === "not_required")).toBe(true);
    expect(run({ license: "required" }).every((c) => c.requiresLicense === "required")).toBe(true);
    const upToAssociate = run({ education: "associate" });
    expect(slugsOf(upToAssociate)).toContain("paralegal");
    expect(upToAssociate.some((c) => c.educationMinimum === "jd")).toBe(false);
    expect(upToAssociate.some((c) => c.educationMinimum === "bachelor")).toBe(false);
    expect(run({ setting: "military_jag" }).map((c) => c.slug)).toContain("jag-attorney");
    expect(run({ area: "patent-law" }).map((c) => c.slug)).toEqual(
      expect.arrayContaining(["patent-attorney", "patent-agent"]),
    );
    const combined = run({ q: "immigration", jd: "not_required" });
    expect(slugsOf(combined)).toEqual(["accredited-immigration-representative"]);
  });

  it("drops unknown filter values instead of trusting them", () => {
    const f = parseCareerFilters({
      family: "astronauts",
      pathway: "x",
      jd: "maybe",
      license: "",
      education: "phd",
      setting: "moon",
      area: "Bad Slug!",
      q: "x".repeat(200),
    });
    expect(f).toEqual({
      q: "x".repeat(80),
      family: undefined,
      pathway: undefined,
      jd: undefined,
      license: undefined,
      education: undefined,
      setting: undefined,
      area: undefined,
    });
    expect(parseCareerFilters({ family: ["public", "business"] }).family).toBe("public");
    expect(filtersToQuery({ q: "tax", family: "business" })).toBe("?q=tax&family=business");
    expect(filtersToQuery({})).toBe("");
  });

  it("groups results by family in a fixed order", () => {
    const groups = groupByFamily(searchCareers(items, parseCareerFilters({})));
    expect(groups.map((g) => g.family)).toEqual([...CAREER_FAMILIES]);
    expect(groups.reduce((n, g) => n + g.items.length, 0)).toBe(items.length);
    expect(groupByFamily([])).toEqual([]);
  });
});

describe("career comparison", () => {
  it(`accepts at most ${MAX_COMPARE} valid, distinct slugs`, () => {
    expect(parseCompareSlugs("paralegal, judge,paralegal,Bad!,,court-reporter")).toEqual({
      slugs: ["paralegal", "judge", "court-reporter"],
      dropped: 0,
    });
    expect(parseCompareSlugs("a,b,c,d,e,f")).toEqual({ slugs: ["a", "b", "c", "d"], dropped: 2 });
    expect(parseCompareSlugs(["a,b", "c"]).slugs).toEqual(["a", "b", "c"]);
    expect(parseCompareSlugs(undefined)).toEqual({ slugs: [], dropped: 0 });
  });

  it("builds add and remove links within the limit", () => {
    expect(compareHref(["a", "b"], "c")).toBe("/careers/compare?c=a,b,c");
    expect(compareHref(["a", "b"], "a")).toBe("/careers/compare?c=b");
    expect(compareHref(["a"], "a")).toBe("/careers/compare");
    expect(compareHref(["a", "b", "c", "d"], "e")).toBe("/careers/compare?c=a,b,c,d");
  });
});

describe("labor figure formatting", () => {
  it("never turns a missing value into zero", () => {
    expect(formatWage(null)).toBe(NOT_REPORTED);
    expect(formatWage(0)).toBe(NOT_REPORTED);
    expect(formatWage(159670)).toBe("$159,670");
    expect(
      formatOutlook({ outlook_percent: null, outlook_text: null, outlook_period: "2025–35" }),
    ).toBe(NOT_REPORTED);
    expect(
      formatOutlook({
        outlook_percent: "5.0",
        outlook_text: "Faster than average",
        outlook_period: "2025–35",
      }),
    ).toBe("+5% (Faster than average), 2025–35");
    expect(
      formatOutlook({ outlook_percent: "0.0", outlook_text: null, outlook_period: "2025–35" }),
    ).toBe("0%, 2025–35");
    expect(
      formatOutlook({
        outlook_percent: null,
        outlook_text: "Average (3% to 4%)",
        outlook_period: "2025–35",
      }),
    ).toBe("Average (3% to 4%), 2025–35");
  });
});

describe("professional organizations per career", () => {
  it("lists 1–4 read, dated organizations for most careers and passes validation", () => {
    expect(validateCareerCatalog()).toEqual([]);
    const withOrgs = LEGAL_CAREERS.filter((c) => c.organizations?.length);
    expect(withOrgs.length).toBeGreaterThanOrEqual(75);
    for (const c of withOrgs)
      for (const o of c.organizations!) {
        expect(o.url, `${c.slug} ${o.name}`).toMatch(/^https:\/\//);
        expect(o.readOn, `${c.slug} ${o.name}`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(o.pageTitle.trim(), `${c.slug} ${o.name}`).not.toBe("");
        expect(o.focus, `${c.slug} ${o.name}`).not.toMatch(
          /\b(best|top|ranked|leading|premier)\b/i,
        );
      }
    expect(findCareer("immigration-attorney")!.organizations!.map((o) => o.url)).toContain(
      "https://www.aila.org/",
    );
  });

  it("rejects organizations without a dated, https source or with ranking wording", () => {
    const base = findCareer("paralegal")!;
    const org = base.organizations![0]!;
    const problems = validateCareerCatalog([
      {
        ...base,
        organizations: [
          { ...org, url: "http://insecure.example.org/" },
          { ...org, url: "https://a.example.org/", readOn: "12/12/2026" },
          { ...org, url: "https://b.example.org/", focus: "The best association for paralegals." },
          { ...org, url: "https://c.example.org/", pageTitle: " " },
          { ...org, url: "https://c.example.org/" },
        ],
      },
    ]).join("\n");
    expect(problems).toMatch(/1 to 4 professional organizations/);
    expect(problems).toMatch(/https address/);
    expect(problems).toMatch(/readOn must be a date/);
    expect(problems).toMatch(/ranking wording/);
    expect(problems).toMatch(/page title missing/);
    expect(problems).toMatch(/duplicate organization URL/);
    expect(validateCareerCatalog([{ ...base, organizations: [] }]).join()).toMatch(/1 to 4/);
  });

  it("orders organizations alphabetically, never by preference", () => {
    const o = { url: "https://x.example.org/", focus: "x", readOn: "2026-12-12", pageTitle: "x" };
    expect(
      sortedOrganizations([
        { ...o, name: "national Association" },
        { ...o, name: "American Academy" },
        { ...o, name: "Maritime Law Association" },
      ]).map((x) => x.name),
    ).toEqual(["American Academy", "Maritime Law Association", "national Association"]);
    expect(sortedOrganizations(undefined)).toEqual([]);
  });
});
