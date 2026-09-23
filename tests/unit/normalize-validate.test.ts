import { describe, expect, it } from "vitest";
import {
  naturalOrderName,
  nonZero,
  normalizeSchoolName,
  parseDecimal,
  parseInteger,
  parseMoney,
  parsePercent,
  parseYesNo,
  slugify,
} from "@/ingest/normalize";
import {
  allPassed,
  checkNotOlder,
  checkOrderedPercentiles,
  checkPassRate,
  checkSum,
  failures,
  gpaChecks,
  lsatChecks,
  nonNegative,
  percentCheck,
  validIsoDate,
  validUrl,
} from "@/ingest/validate";

describe("normalizers", () => {
  it("parses money in ABA formats and never returns 0 for blanks", () => {
    expect(parseMoney("$22,359")).toBe(22359);
    expect(parseMoney("22359.00")).toBe(22359);
    expect(parseMoney(" $0 ")).toBe(0);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("N/A")).toBeNull();
    expect(parseMoney(null)).toBeNull();
    expect(parseMoney("see website")).toBeNull();
  });
  it("parses integers and rejects fractions", () => {
    expect(parseInteger("1,748")).toBe(1748);
    expect(parseInteger(203)).toBe(203);
    expect(parseInteger("12.5")).toBeNull();
    expect(parseInteger(12.5)).toBeNull();
  });
  it("parses decimals and percents", () => {
    expect(parseDecimal("3.76")).toBe(3.76);
    expect(parsePercent("70.16%")).toBe(70.16);
    expect(parsePercent(58.53)).toBe(58.53);
    expect(parsePercent("-7.79%")).toBe(-7.79);
  });
  it("treats zero percentiles as not applicable", () => {
    expect(nonZero(0)).toBeNull();
    expect(nonZero(160)).toBe(160);
  });
  it("parses yes/no", () => {
    expect(parseYesNo("Y")).toBe(true);
    expect(parseYesNo("No")).toBe(false);
    expect(parseYesNo("maybe")).toBeNull();
  });
  it("normalizes names and slugs", () => {
    expect(normalizeSchoolName("The University of Akron School of Law")).toBe("akron");
    expect(slugify("St. Mary's University School of Law")).toBe(
      "st-marys-university-school-of-law",
    );
    expect(naturalOrderName("AKRON, THE UNIVERSITY OF")).toBe("THE UNIVERSITY OF AKRON");
  });
});

describe("validators", () => {
  it("enforces LSAT range and ordering", () => {
    expect(allPassed(lsatChecks(151, 154, 157))).toBe(true);
    expect(allPassed(lsatChecks(8, 8, 8))).toBe(false);
    expect(allPassed(lsatChecks(160, 155, 170))).toBe(false);
    expect(allPassed(lsatChecks(null, 160, null))).toBe(true);
  });
  it("enforces plausible GPAs", () => {
    expect(allPassed(gpaChecks(3.22, 3.51, 3.76))).toBe(true);
    expect(allPassed(gpaChecks(3.2, 3.5, 34.8))).toBe(false);
  });
  it("checks percentages, non-negative amounts and ordering", () => {
    expect(percentCheck("p", 101).passed).toBe(false);
    expect(nonNegative("t", -1).passed).toBe(false);
    expect(checkOrderedPercentiles("o", 1, 2, 3).passed).toBe(true);
  });
  it("reconciles subtotals only when every part is present", () => {
    expect(checkSum("s", [105, 14, 2, 1, 0, 1, 0, 4, 5, 1], 133).passed).toBe(true);
    // ABA rounding noise (within max(2, 1%)) passes; a misaligned column does not.
    expect(checkSum("s", [100, 20], 121).passed).toBe(true);
    expect(checkSum("s", [100, 20], 123).passed).toBe(false);
    expect(checkSum("s", [511], 635).passed).toBe(false);
    expect(checkSum("s", [3], 0).passed).toBe(false);
    // An unreported breakdown is only accepted where the caller says it is optional.
    expect(checkSum("s", [0, 0, 0, 0], 6).passed).toBe(false);
    expect(checkSum("s", [0, 0, 0, 0], 6, { breakdownOptional: true }).passed).toBe(true);
    expect(checkSum("s", [100, null], 121).passed).toBe(true);
  });
  it("reconciles bar pass rates within rounding", () => {
    expect(checkPassRate("b", 124, 87, 70.16).passed).toBe(true);
    expect(checkPassRate("b", 44, 30, 65.91).passed).toBe(false);
    expect(checkPassRate("b", 10, 11, null).passed).toBe(false);
  });
  it("validates URLs and calendar dates", () => {
    expect(validUrl("u", "https://law.example.edu").passed).toBe(true);
    expect(validUrl("u", "javascript:alert(1)").passed).toBe(false);
    expect(validIsoDate("d", "2027-02-29").passed).toBe(false);
    expect(validIsoDate("d", "2028-02-29").passed).toBe(true);
  });
  it("refuses to let an older report replace a newer one", () => {
    expect(checkNotOlder("y", 2024, 2025).passed).toBe(false);
    expect(checkNotOlder("y", 2025, 2025).passed).toBe(true);
  });
  it("formats failures with rule names", () => {
    expect(failures(lsatChecks(8, 8, 8))[0]).toMatch(/^lsat_25_range/);
  });
});
