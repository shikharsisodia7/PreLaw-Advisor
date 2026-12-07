import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  lsatHistoryText,
  officialScores,
  opportunitiesText,
  positioningText,
  upcomingDeadlinesText,
  type LsatRow,
} from "@/lib/advisor/records";

const row = (p: Partial<LsatRow>): LsatRow => ({
  score: null,
  testDate: null,
  isPlanned: false,
  attemptKind: "official",
  attemptStatus: "completed",
  ...p,
});

describe("advisor context records", () => {
  const rows = [
    row({ score: 160, testDate: "2026-09-01" }),
    row({ score: 172, testDate: "2026-10-01", attemptKind: "practice" }),
    row({ score: 165, testDate: "2026-11-01", attemptStatus: "cancelled" }),
    row({ score: 158, testDate: "2026-08-01", attemptKind: "diagnostic" }),
    row({ testDate: "2027-01-09", isPlanned: true, attemptStatus: "scheduled" }),
  ];

  it("counts only completed official attempts as official scores", () => {
    expect(officialScores(rows)).toEqual([160]);
  });

  it("keeps practice and official history apart in the text", () => {
    const t = lsatHistoryText(rows, "2026-12-05");
    expect(t).toContain("official LSAT scores (completed attempts): 160; highest 160");
    expect(t).toContain(
      "2 practice/diagnostic tests (not official scores); most recent 172 on 2026-10-01",
    );
    expect(t).toContain("next planned official test 2027-01-09");
    expect(t).not.toContain("highest 172");
  });

  it("says so when nothing is recorded", () => {
    expect(lsatHistoryText([], "2026-12-05")).toBe(
      "no completed official LSAT recorded; no practice tests recorded",
    );
  });

  it("describes positioning without any chance language", () => {
    const t = positioningText("Example Law", 160, { p25: 155, p50: 160, p75: 163 }, 2025)!;
    expect(t).toContain("at the published median");
    expect(t).toContain("not a chance of admission");
    expect(t).not.toMatch(/likely|probability|safety|reach/i);
    expect(positioningText("X", null, { p25: 1, p50: 2, p75: 3 }, null)).toBeNull();
    expect(positioningText("X", 160, { p25: null, p50: 160, p75: 163 }, null)).toContain(
      "incomplete",
    );
  });

  it("lists saved opportunities with deadline state", () => {
    expect(opportunitiesText([])).toBe("no saved opportunities");
    expect(
      opportunitiesText([
        {
          title: "Clerk intern",
          organization: "Court",
          status: "not_pursuing",
          deadline: null,
          deadlineKind: "rolling",
          lastVerifiedAt: "2026-11-30T10:00:00Z",
        },
      ]),
    ).toBe(
      "Clerk intern at Court (not pursuing; rolling deadline, listing last verified 2026-11-30)",
    );
  });

  it("marks closed and past-deadline listings so the model does not present them as open", () => {
    const base = {
      title: "Fellowship",
      organization: "Agency",
      status: "interested",
      deadlineKind: "fixed",
      lastVerifiedAt: null,
    };
    expect(
      opportunitiesText([
        { ...base, deadline: "2026-11-01", closure: { kind: "expired", date: "2026-11-01" } },
      ]),
    ).toBe(
      "Fellowship at Agency (interested; deadline 2026-11-01; CLOSED: the deadline has passed)",
    );
    expect(
      opportunitiesText([{ ...base, deadline: null, closure: { kind: "closed", date: null } }]),
    ).toMatch(/CLOSED: recorded as no longer accepting applications\)$/);
  });

  it("filters deadlines to the window using date-only strings", () => {
    const d = [
      { title: "B", dueDate: "2026-12-20", schoolName: null },
      { title: "A", dueDate: "2026-12-06", schoolName: "Example Law" },
      { title: "Past", dueDate: "2026-12-01", schoolName: null },
      { title: "Far", dueDate: "2027-03-01", schoolName: null },
    ];
    expect(upcomingDeadlinesText(d, "2026-12-05", "2027-01-04")).toBe(
      "2026-12-06: A (Example Law); 2026-12-20: B",
    );
    expect(upcomingDeadlinesText([], "2026-12-05", "2027-01-04")).toContain("no deadlines");
  });

  it("adds days across month and year boundaries", () => {
    expect(addDaysIso("2026-12-05", 30)).toBe("2027-01-04");
    expect(addDaysIso("2028-02-28", 1)).toBe("2028-02-29");
  });
});
