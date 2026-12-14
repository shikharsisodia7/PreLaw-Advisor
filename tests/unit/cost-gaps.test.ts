import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  parseCreditsPerYear,
  perCreditFor,
  tuitionFromCredits,
  type PerCreditRates,
} from "@/lib/costs";
import { LSAC_FEES } from "@/lib/lsac-fees";
import { filtersFromParams, filtersToParams } from "@/server/directory";
import { appliedIn } from "@/components/schools/directory-filters";

describe("per-credit tuition", () => {
  // UALR 2025-26: resident $459 and nonresident $1,006 per credit, $3,704 annual fees.
  const publicRates: PerCreditRates = {
    resident: 459,
    residentFees: 3704,
    nonresident: 1006,
    nonresidentFees: 3704,
    institutionType: "public",
  };

  it("picks the published rate for the residency", () => {
    expect(perCreditFor(publicRates, "resident")).toEqual({
      rate: 459,
      fees: 3704,
      basis: "resident",
    });
    expect(perCreditFor(publicRates, "nonresident").rate).toBe(1006);
  });

  it("never fills a public school's missing out-of-state rate from the in-state one", () => {
    const r = { ...publicRates, nonresident: null, nonresidentFees: null };
    expect(perCreditFor(r, "nonresident")).toEqual({
      rate: null,
      fees: null,
      basis: "not_reported",
    });
    // A private school's single published rate applies to everyone, and says so.
    expect(perCreditFor({ ...r, institutionType: "private" }, "nonresident")).toEqual({
      rate: 459,
      fees: 3704,
      basis: "single_rate",
    });
  });

  it("multiplies the rate by the student's credits", () => {
    expect(tuitionFromCredits(745, 30)).toBe(22350);
    expect(() => tuitionFromCredits(745, 0)).toThrow(RangeError);
    expect(() => tuitionFromCredits(-1, 30)).toThrow(RangeError);
  });

  it("accepts only a whole number of credits from 1 to 60", () => {
    expect(parseCreditsPerYear("30")).toBe(30);
    expect(parseCreditsPerYear(" 24 ")).toBe(24);
    expect(parseCreditsPerYear("0")).toBeNull();
    expect(parseCreditsPerYear("61")).toBeNull();
    expect(parseCreditsPerYear("12.5")).toBeNull();
    expect(parseCreditsPerYear("abc")).toBeNull();
    expect(parseCreditsPerYear(undefined)).toBeNull();
  });
});

describe("LSAC fee constants", () => {
  it("records the LSAT registration fee beside the CAS and report fees, with source and date", () => {
    expect(LSAC_FEES.lsat).toMatchObject({
      amount: 253,
      sourceUrl: "https://www.lsac.org/lsat/register-lsat/lsat-cas-fees",
      readOn: "2026-12-12",
    });
    expect(LSAC_FEES.cas.amount).toBe(219);
    expect(LSAC_FEES.report.amount).toBe(45);
    for (const f of Object.values(LSAC_FEES)) {
      expect(f.sourceUrl).toMatch(/^https:\/\/www\.lsac\.org\//);
      expect(f.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(f.amount).toBeGreaterThan(0);
    }
  });

  it("the LSAT guide and the costs page read the fees from the constants", () => {
    const read = (p: string) => readFileSync(path.resolve(import.meta.dirname, "../..", p), "utf8");
    for (const page of ["src/app/lsat-guide/page.tsx", "src/app/(workspace)/costs/page.tsx"]) {
      const src = read(page);
      expect(src).toContain("LSAC_FEES");
      expect(src).not.toMatch(/\$219|\$253/);
    }
  });
});

describe("faculty, transfer and people-of-color filters", () => {
  it("parses and round-trips the new ranges, dropping out-of-range values", () => {
    const { filters } = filtersFromParams({
      facultyMin: "40",
      facultyMax: "80",
      transfersInMin: "5",
      transfersInMax: "50",
      demoPctMin: "25",
      demoPctMax: "60",
    });
    expect(filters).toMatchObject({
      facultyMin: 40,
      facultyMax: 80,
      transfersInMin: 5,
      transfersInMax: 50,
      demoGroup: "people_of_color",
      demoPctMin: 25,
      demoPctMax: 60,
    });
    const back = new URLSearchParams(filtersToParams(filters));
    expect(back.get("demoPctMin")).toBe("25");
    expect(back.get("facultyMax")).toBe("80");
    expect(filtersFromParams({ demoPctMin: "101" }).filters.demoPctMin).toBeUndefined();
    expect(filtersFromParams({ facultyMin: "-1" }).filters.facultyMin).toBeUndefined();
  });

  it("counts each range as one applied filter", () => {
    expect(
      appliedIn(
        { facultyMin: 10, facultyMax: 90, demoGroup: "women", demoPctMin: 20 },
        "enrollment",
      ),
    ).toBe(2);
  });
});
