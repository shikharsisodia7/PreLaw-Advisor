import { describe, expect, it } from "vitest";
import {
  BAND_LABELS,
  greComparisonAvailable,
  markerPercent,
  positionAgainst,
} from "@/lib/positioning";
import { estimateCost, netTuition, tuitionFor } from "@/lib/costs";
import {
  daysUntil,
  formatDateOnly,
  formatDeadlineTime,
  monthGrid,
  relativeLabel,
  todayIn,
  urgency,
} from "@/lib/deadlines";
import {
  admissionStatusNotice,
  checklistProgress,
  humanize,
  savedStatusForApplication,
} from "@/lib/status";
import { currentCycle, cycleForAba509Report, parseCycleLabel } from "@/lib/cycles";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { regionForState, resolveState, statesInRegion } from "@/lib/geo";
import { buildIcs, escapeIcsText, foldIcsLine } from "@/lib/ics";

describe("percentile positioning (descriptive only)", () => {
  const p = { p25: 151, p50: 154, p75: 157 };
  it("labels each band", () => {
    expect(positionAgainst(149, p)).toBe("below_25");
    expect(positionAgainst(151, p)).toBe("between_25_50");
    expect(positionAgainst(154, p)).toBe("at_median");
    expect(positionAgainst(157, p)).toBe("between_50_75");
    expect(positionAgainst(160, p)).toBe("above_75");
  });
  it("refuses to compare with missing or disordered percentiles", () => {
    expect(positionAgainst(160, { p25: null, p50: 154, p75: 157 })).toBe("insufficient_data");
    expect(positionAgainst(160, { p25: 158, p50: 154, p75: 157 })).toBe("insufficient_data");
    expect(positionAgainst(null, p)).toBe("insufficient_data");
  });
  it("never produces a probability", () => {
    for (const label of Object.values(BAND_LABELS))
      expect(label).not.toMatch(/%|chance|probab|likely/i);
  });
  it("positions markers and requires full GRE percentiles", () => {
    expect(markerPercent(160, 140, 180)).toBe(50);
    expect(markerPercent(190, 140, 180)).toBe(100);
    expect(
      greComparisonAvailable({
        verbal: { p25: 150, p50: 155, p75: 160 },
        quant: { p25: null, p50: 150, p75: 155 },
      }),
    ).toBe(false);
  });
});

describe("cost arithmetic", () => {
  it("sums school figures, subtracts an actual offer and multiplies by years", () => {
    const e = estimateCost({
      tuition: 50000,
      fees: 1000,
      livingExpenses: 25000,
      annualScholarship: 20000,
      years: 3,
    });
    expect(e.annualGross).toBe(76000);
    expect(e.annualNet).toBe(56000);
    expect(e.totalNet).toBe(168000);
    expect(e.complete).toBe(true);
  });
  it("reports missing components instead of treating them as zero", () => {
    const e = estimateCost({ tuition: 40000, fees: null, livingExpenses: null });
    expect(e.missing).toEqual(["Mandatory fees", "Living expenses"]);
    expect(e.complete).toBe(false);
    expect(e.annualScholarship).toBe(0);
  });
  it("never goes negative and rejects invalid input", () => {
    expect(
      estimateCost({ tuition: 10000, fees: 0, livingExpenses: 0, annualScholarship: 50000 })
        .annualNet,
    ).toBe(0);
    expect(() => estimateCost({ tuition: -1, fees: 0, livingExpenses: 0 })).toThrow(RangeError);
    expect(() => estimateCost({ tuition: 1, fees: 0, livingExpenses: 0, years: 9 })).toThrow(
      RangeError,
    );
    expect(netTuition(60000, 2000, 30000)).toBe(32000);
  });
  it("rounds each line to whole dollars and handles a zero-cost line", () => {
    const e = estimateCost({ tuition: 1000.4, fees: 0, livingExpenses: 0.6, years: 1 });
    expect(e.lines.map((l) => l.amount)).toEqual([1000, 0, 1]);
    expect(e.annualGross).toBe(1001);
    expect(e.complete).toBe(true);
    expect(() => estimateCost({ tuition: 1, fees: 0, livingExpenses: 0, years: 0 })).toThrow(
      RangeError,
    );
    expect(() =>
      estimateCost({ tuition: 1, fees: 0, livingExpenses: 0, annualScholarship: -5 }),
    ).toThrow(RangeError);
  });
});

describe("tuition for a residency", () => {
  const rates = {
    resident: 13770,
    residentFees: 500,
    nonresident: null,
    nonresidentFees: null,
    institutionType: "public" as const,
  };
  it("never fills a public school's missing out-of-state rate from its in-state rate", () => {
    // UALR's 2025-26 report: resident annual tuition, nonresidents billed per credit only.
    expect(tuitionFor(rates, "nonresident")).toEqual({
      tuition: null,
      fees: null,
      basis: "not_reported",
    });
    expect(tuitionFor({ ...rates, institutionType: null }, "nonresident").basis).toBe(
      "not_reported",
    );
    expect(tuitionFor(rates, "resident")).toEqual({
      tuition: 13770,
      fees: 500,
      basis: "resident",
    });
  });
  it("uses a private school's single published rate for both, labelled as such", () => {
    expect(tuitionFor({ ...rates, institutionType: "private" }, "nonresident")).toEqual({
      tuition: 13770,
      fees: 500,
      basis: "single_rate",
    });
  });
  it("prefers the published out-of-state rate and reports a school with nothing", () => {
    expect(
      tuitionFor({ ...rates, nonresident: 30000, nonresidentFees: 600 }, "nonresident"),
    ).toEqual({ tuition: 30000, fees: 600, basis: "nonresident" });
    const none = {
      resident: null,
      residentFees: null,
      nonresident: null,
      nonresidentFees: null,
      institutionType: "private" as const,
    };
    expect(tuitionFor(none, "resident").basis).toBe("not_reported");
    expect(tuitionFor(none, "nonresident").basis).toBe("not_reported");
  });
});

describe("date-only deadline logic", () => {
  it("counts calendar days without time-zone drift", () => {
    expect(daysUntil("2027-02-01", "2027-01-31")).toBe(1);
    expect(daysUntil("2027-03-15", "2027-03-15")).toBe(0);
    expect(daysUntil("2026-11-01", "2026-11-03")).toBe(-2);
    expect(urgency("2027-02-01", "2027-01-28")).toBe("this_week");
    expect(relativeLabel("2027-02-01", "2027-02-01")).toBe("Due today");
  });
  it("formats a date-only value without shifting it", () => {
    expect(formatDateOnly("2027-02-01")).toBe("February 1, 2027");
    expect(formatDeadlineTime(null, null)).toBeNull();
    expect(formatDeadlineTime("23:59:00", "ET")).toBe("11:59 PM ET");
  });
  it("computes today in a given zone", () => {
    const at = new Date("2026-11-01T06:30:00Z");
    expect(todayIn("America/Los_Angeles", at)).toBe("2026-10-31");
    expect(todayIn("UTC", at)).toBe("2026-11-01");
  });
  it("builds month grids", () => {
    const g = monthGrid(2027, 2);
    expect(g.flat().filter(Boolean)).toHaveLength(28);
    expect(g[0]![1]).toBe("2027-02-01");
  });
});

describe("statuses and cycles", () => {
  it("computes checklist completion excluding not-applicable items", () => {
    expect(checklistProgress([]).label).toBe("No checklist");
    expect(checklistProgress(["complete", "not_applicable"]).label).toBe("Complete");
    expect(checklistProgress(["complete", "ready"]).label).toBe("Ready to submit");
    const p = checklistProgress(["complete", "in_progress", "not_started", "not_applicable"]);
    expect(p.percent).toBe(33);
    expect(p.label).toBe("In progress");
  });
  it("maps application status to saved-school status", () => {
    expect(savedStatusForApplication("under_review")).toBe("submitted");
    expect(savedStatusForApplication("admitted")).toBe("admitted");
    expect(humanize("not_applicable")).toBe("Not applicable");
  });
  it("derives cycles", () => {
    expect(currentCycle(new Date("2026-09-23T12:00:00Z")).label).toBe("2026-2027");
    expect(currentCycle(new Date("2027-03-01T12:00:00Z")).label).toBe("2026-2027");
    expect(currentCycle(new Date("2027-08-01T12:00:00Z")).label).toBe("2027-2028");
    expect(cycleForAba509Report(2025).label).toBe("2025-2026");
    expect(parseCycleLabel("2026-2028")).toBeNull();
  });
});

describe("safe redirects", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/schools?state=CA", "/schools?state=CA"],
    ["https://evil.example", "/dashboard"],
    ["//evil.example/x", "/dashboard"],
    ["/\\evil.example", "/dashboard"],
    ["%2F%2Fevil.example", "/dashboard"],
    ["/javascript:alert(1)", "/dashboard"],
    ["", "/dashboard"],
  ])("%s → %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });
});

describe("geography", () => {
  it("maps states to Census regions", () => {
    expect(regionForState("CA")).toBe("West");
    expect(regionForState("DC")).toBe("South");
    expect(resolveState("california")).toBe("CA");
    expect(statesInRegion("Northeast")).toContain("NY");
  });
});

describe("iCalendar export (date-only deadlines)", () => {
  const now = new Date("2026-09-23T12:00:00Z");
  it("emits all-day VALUE=DATE events that never shift across time zones", () => {
    const ics = buildIcs([{ uid: "a1", date: "2026-12-31", summary: "Yale: Regular decision" }], {
      calendarName: "Test",
      now,
    });
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20270101\r\n"); // exclusive end rolls the year
    expect(ics).toContain("DTSTAMP:20260923T120000Z");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("escapes text and folds long lines at 75 octets without splitting characters", () => {
    expect(escapeIcsText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
    const folded = foldIcsLine(`SUMMARY:${"é".repeat(60)}`);
    for (const l of folded.split("\r\n"))
      expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(`SUMMARY:${"é".repeat(60)}`);
  });
  it("rejects malformed dates instead of guessing", () => {
    expect(() =>
      buildIcs([{ uid: "x", date: "12/31/2026", summary: "x" }], { calendarName: "T", now }),
    ).toThrow();
  });
});

describe("admission status notice", () => {
  it("warns only for teach-out and closed schools", () => {
    expect(admissionStatusNotice("aba_teach_out")).toMatch(/teach-out plan/);
    expect(admissionStatusNotice("closed")).toMatch(/closed/);
    for (const s of ["aba_approved", "aba_provisional", "aba_probation", null, undefined])
      expect(admissionStatusNotice(s)).toBeNull();
  });
});
