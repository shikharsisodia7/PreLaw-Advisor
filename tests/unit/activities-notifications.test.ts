import { describe, expect, it } from "vitest";
import { dateRange, estimatedHours, monthYear, sortActivities } from "@/lib/activities/categories";
import { addDays } from "@/lib/deadlines";
import { isActiveLink, sectionFor, WORKSPACE_GROUPS } from "@/components/layout/nav-data";
import { checklistProgress, humanize } from "@/lib/status";

describe("activities", () => {
  it("formats date-only ranges without time zones", () => {
    expect(monthYear("2025-06-01")).toBe("Jun 2025");
    expect(dateRange({ startDate: "2025-06-01", endDate: "2025-08-15", isCurrent: false })).toBe(
      "Jun 2025 – Aug 2025",
    );
    expect(dateRange({ startDate: "2025-09-01", endDate: null, isCurrent: true })).toBe(
      "Sep 2025 – Present",
    );
    expect(dateRange({ startDate: null, endDate: null, isCurrent: false })).toBe("");
  });

  it("estimates hours only when both rates were entered", () => {
    expect(estimatedHours({ hoursPerWeek: "12.0", weeksPerYear: 30 })).toBe(360);
    expect(estimatedHours({ hoursPerWeek: null, weeksPerYear: 30 })).toBeNull();
    expect(estimatedHours({ hoursPerWeek: 10, weeksPerYear: null })).toBeNull();
  });

  it("lists current activities first, then most recent", () => {
    const rows = [
      { id: "a", startDate: "2023-01-01", endDate: "2023-05-01", isCurrent: false, sortOrder: 0 },
      { id: "b", startDate: "2025-09-01", endDate: null, isCurrent: true, sortOrder: 0 },
      { id: "c", startDate: "2024-09-01", endDate: "2025-05-30", isCurrent: false, sortOrder: 0 },
    ];
    expect(sortActivities(rows).map((r) => r.id)).toEqual(["b", "c", "a"]);
  });
});

describe("date-only arithmetic", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-25", 14)).toBe("2027-01-08");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("portal navigation", () => {
  it("places nested records in their section", () => {
    expect(sectionFor("/applications/1d3c")?.key).toBe("applications");
    expect(sectionFor("/lsat/scores/abc")?.key).toBe("lsat");
    expect(sectionFor("/activities/resume")?.key).toBe("preparation");
    expect(sectionFor("/notifications")?.key).toBe("dashboard");
    expect(sectionFor("/schools")).toBeNull();
  });

  it("marks the overview link current only on the overview itself", () => {
    const overview = WORKSPACE_GROUPS.find((g) => g.key === "applications")!.links[0]!;
    expect(isActiveLink("/applications", overview)).toBe(true);
    expect(isActiveLink("/applications/1d3c", overview)).toBe(false);
  });

  it("has unique hrefs across sections", () => {
    const hrefs = WORKSPACE_GROUPS.flatMap((g) => g.links.map((l) => l.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe("status vocabulary", () => {
  it("never claims PreLaw Advisor submitted anything", () => {
    expect(humanize("submitted")).toBe("Submitted externally");
    expect(humanize("planning")).toBe("Not started");
  });

  it("counts a waiting item as not done", () => {
    expect(checklistProgress(["waiting", "complete"]).label).toBe("In progress");
    expect(checklistProgress(["waiting", "complete"]).done).toBe(1);
  });
});
