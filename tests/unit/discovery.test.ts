import { describe, expect, it } from "vitest";
import { citationStatus } from "@/components/data/source";
import {
  accreditationExplanation,
  deadlineAbsenceLabel,
  deadlineAbsenceText,
} from "@/lib/coverage-text";
import { exclusionText } from "@/lib/exclusion-text";
import { countWithShare, testPolicyLine } from "@/lib/school-compare";
import { parseSearchQuery } from "@/lib/search-parse";
import { filtersFromParams, filtersToParams } from "@/server/directory";

describe("excluded-for-no-value counts", () => {
  it("says how many schools have no value, never that they failed", () => {
    expect(exclusionText({ label: "no reported median LSAT", count: 1 })).toBe(
      "1 school with no reported median LSAT",
    );
    expect(
      exclusionText({
        label: "no reported annual resident tuition",
        count: 34,
        detail: {
          label: ["publishes only a per-credit rate", "publish only a per-credit rate"],
          count: 33,
        },
      }),
    ).toBe(
      "34 schools with no reported annual resident tuition (33 of them publish only a per-credit rate)",
    );
    expect(
      exclusionText({
        label: "no reported annual resident tuition",
        count: 1,
        detail: {
          label: ["publishes only a per-credit rate", "publish only a per-credit rate"],
          count: 1,
        },
      }),
    ).toBe(
      "1 school with no reported annual resident tuition (it publishes only a per-credit rate)",
    );
  });
});

describe("directory URL state", () => {
  it("defaults to relevance only when there is text to match", () => {
    expect(filtersFromParams({ q: "loyola" }).sort).toBe("relevance");
    expect(filtersFromParams({}).sort).toBe("name");
    expect(filtersFromParams({ q: "loyola", sort: "name" }).sort).toBe("name");
  });

  it("accepts only real date-only deadlines and known tests", () => {
    expect(filtersFromParams({ deadlineFrom: "2027-03-01" }).filters.deadlineFrom).toBe(
      "2027-03-01",
    );
    expect(filtersFromParams({ deadlineFrom: "2027-02-31" }).filters.deadlineFrom).toBeUndefined();
    expect(filtersFromParams({ deadlineFrom: "March 1" }).filters.deadlineFrom).toBeUndefined();
    expect(filtersFromParams({ acceptsTest: "gre" }).filters.acceptsTest).toBe("gre");
    expect(filtersFromParams({ acceptsTest: "mcat" }).filters.acceptsTest).toBeUndefined();
    expect(filtersFromParams({ feeMax: "0" }).filters.feeMax).toBe(0);
    expect(filtersFromParams({ feeMax: "5000" }).filters.feeMax).toBeUndefined();
  });

  it("round-trips the words-only search flag and the new filters", () => {
    const { filters } = filtersFromParams({
      q: "washington",
      nl: "0",
      rolling: "1",
      acceptsTest: "jd_next",
      feeMax: "50",
      deadlineFrom: "2027-04-01",
    });
    expect(filters.literal).toBe(true);
    const back = filtersFromParams(
      Object.fromEntries(new URLSearchParams(filtersToParams(filters))),
    );
    expect(back.filters).toEqual(filters);
  });
});

describe("natural-language search for application details", () => {
  it("reads test, rolling and fee phrases into filters", () => {
    expect(parseSearchQuery("schools that accept JD-Next").filters.acceptsTest).toBe("jd_next");
    expect(parseSearchQuery("rolling admission schools in Ohio").filters).toMatchObject({
      rolling: true,
      states: ["OH"],
    });
    expect(parseSearchQuery("no application fee").filters.feeMax).toBe(0);
    expect(parseSearchQuery("application fee under $60").filters.feeMax).toBe(60);
  });
});

describe("comparison formatting", () => {
  it("shows a jobs count without a share when the graduate total is not reported", () => {
    // Golden Gate's last employment report has 46 bar-required jobs but no graduate total;
    // formatting the missing share used to crash the comparison page.
    expect(countWithShare(46, null)).toBe("46");
    expect(countWithShare(409, "98.08")).toBe("409 (98.1%)");
    expect(countWithShare(null, null)).toBeNull();
  });

  it("lists only verified test policies and never reads absence as refusal", () => {
    expect(
      testPolicyLine([
        { test: "gre", accepted: true },
        { test: "lsat", accepted: true },
        { test: "jd_next", accepted: false },
      ]),
    ).toBe("Accepts LSAT, GRE · Does not accept JD-Next");
    expect(testPolicyLine([{ test: "lsat", accepted: true }])).toBe("Accepts LSAT");
    expect(testPolicyLine([])).toBeNull();
  });
});

describe("explaining absence", () => {
  it("names rolling admission and unread pages instead of a generic gap", () => {
    expect(deadlineAbsenceLabel("verified_rolling_no_fixed_deadline")).toBe(
      "Rolling admission, no fixed deadline",
    );
    expect(deadlineAbsenceLabel("retrieval_blocked")).toBe("School site could not be read");
    expect(deadlineAbsenceLabel(undefined)).toBe("Not yet verified");
    expect(deadlineAbsenceText("verified_not_applicable", "2026-2027")).toMatch(
      /not admitting a new class/,
    );
  });

  it("explains every ABA status other than full approval", () => {
    expect(accreditationExplanation("aba_approved")).toBeNull();
    for (const s of ["aba_provisional", "aba_probation", "aba_teach_out"])
      expect(accreditationExplanation(s)).toBeTruthy();
    expect(accreditationExplanation("aba_teach_out")).toMatch(/teach-out/);
  });

  it("omits the status line for a document reference instead of saying Unknown", () => {
    expect(citationStatus({})).toBeNull();
    expect(citationStatus({ verificationStatus: "verified" })?.text).toBe("Verified");
    expect(citationStatus({ verifiedAt: new Date() })?.text).toBe("Verified");
    expect(citationStatus({ verificationStatus: "pending_review" })?.text).toBe("Awaiting review");
  });
});
