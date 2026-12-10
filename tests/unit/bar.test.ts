import { describe, expect, it } from "vitest";
import {
  BAR_JURISDICTIONS,
  findJurisdiction,
  ncbeJurisdictionUrl,
  validateBarCatalog,
} from "@/lib/bar/catalog";

describe("bar jurisdiction catalog", () => {
  it("passes its own validation", () => {
    expect(validateBarCatalog()).toEqual([]);
  });
  it("has 56 unique two-letter codes", () => {
    const codes = BAR_JURISDICTIONS.map((j) => j.code);
    expect(codes).toHaveLength(56);
    expect(new Set(codes).size).toBe(56);
    expect(codes.every((c) => /^[A-Z]{2}$/.test(c))).toBe(true);
  });
  it("covers 50 states, DC and five other jurisdictions", () => {
    const by = (k: string) => BAR_JURISDICTIONS.filter((j) => j.kind === k).map((j) => j.code);
    expect(by("state")).toHaveLength(50);
    expect(by("district")).toEqual(["DC"]);
    expect(by("territory").sort()).toEqual(["GU", "MP", "PR", "PW", "VI"]);
  });
  it("uses https for every authority and source URL", () => {
    for (const j of BAR_JURISDICTIONS) {
      expect(j.sourceUrl).toBe(ncbeJurisdictionUrl(j.code));
      expect(new URL(j.sourceUrl).protocol).toBe("https:");
      expect(new URL(j.authorityUrl).protocol, j.code).toBe("https:");
    }
  });
  it("records the URL NCBE lists whenever the authority link differs from it", () => {
    const pw = BAR_JURISDICTIONS.find((j) => j.code === "PW")!;
    expect(pw.authorityUrl).toBe("https://palaucourts.gov.pw/");
    expect(pw.ncbeListedUrl).toBe("http://www.palausupremecourt.net");
  });
  it("keeps MPRE minimums within 50–150 and only where the MPRE is required", () => {
    for (const j of BAR_JURISDICTIONS) {
      if (j.mpreMinimumScore === null) continue;
      expect(j.mpreMinimumScore).toBeGreaterThanOrEqual(50);
      expect(j.mpreMinimumScore).toBeLessThanOrEqual(150);
      expect(j.mpreRequired).toBe("yes");
    }
  });
  it("records NCBE's two jurisdictions without an MPRE requirement", () => {
    const no = BAR_JURISDICTIONS.filter((j) => j.mpreRequired === "no").map((j) => j.code);
    expect(no.sort()).toEqual(["PR", "WI"]);
    expect(findJurisdiction("ct")!.notes).toMatch(/in lieu/);
    expect(findJurisdiction("NJ")!.notes).toMatch(/in lieu/);
  });
  it("matches spot-checked rows from NCBE pages", () => {
    expect(findJurisdiction("CA")).toMatchObject({
      mpreMinimumScore: 86,
      nextgenFirst: "July 2028",
    });
    expect(findJurisdiction("NY")).toMatchObject({
      mpreMinimumScore: 85,
      nextgenStatus: "adopted",
    });
    expect(findJurisdiction("NV")).toMatchObject({
      nextgenStatus: "not_adopted",
      nextgenFirst: null,
    });
    expect(findJurisdiction("MS")).toMatchObject({ nextgenStatus: "not_verified" });
    expect(findJurisdiction("WA")).toMatchObject({ nextgenFirst: "July 2026" });
  });
  it("rejects a bad catalog", () => {
    const bad = [
      ...BAR_JURISDICTIONS.slice(0, 55),
      { ...BAR_JURISDICTIONS[0]!, mpreMinimumScore: 40, authorityUrl: "http://x.test" },
    ];
    const problems = validateBarCatalog(bad);
    expect(problems.some((p) => p.includes("duplicate"))).toBe(true);
    expect(problems.some((p) => p.includes("50–150"))).toBe(true);
    expect(problems.some((p) => p.includes("https"))).toBe(true);
  });
});
