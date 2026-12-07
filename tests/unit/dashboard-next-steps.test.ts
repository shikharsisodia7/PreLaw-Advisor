import { describe, expect, it } from "vitest";
import { highestOfficial, nextSteps, type WorkspaceSummary } from "@/lib/dashboard/next-steps";

const empty: WorkspaceSummary = {
  hasProfile: false,
  practiceAreaInterests: 0,
  officialLsatCount: 0,
  practiceLsatCount: 0,
  plannedLsatDate: null,
  hasLsatTarget: false,
  savedSchools: 0,
  applications: 0,
  essays: 0,
  recommenders: 0,
  savedOpportunities: 0,
  upcomingDeadlines: 0,
};

describe("dashboard next steps", () => {
  it("starts a new student at the profile and LSAT record, capped at the limit", () => {
    const s = nextSteps(empty);
    expect(s).toHaveLength(4);
    expect(s.map((x) => x.key)).toEqual(["profile", "lsat-start", "areas", "schools"]);
  });

  it("asks for a target once any LSAT record exists", () => {
    const s = nextSteps({ ...empty, hasProfile: true, practiceLsatCount: 2 });
    expect(s[0]!.key).toBe("lsat-target");
    expect(s.some((x) => x.key === "lsat-start")).toBe(false);
  });

  it("moves from saving schools to starting and completing applications", () => {
    const keys = (x: Partial<WorkspaceSummary>) =>
      nextSteps(
        {
          ...empty,
          hasProfile: true,
          hasLsatTarget: true,
          officialLsatCount: 1,
          practiceAreaInterests: 1,
          ...x,
        },
        10,
      ).map((s) => s.key);
    expect(keys({})).toContain("schools");
    expect(keys({ savedSchools: 2 })).toContain("applications");
    expect(keys({ savedSchools: 2, applications: 1 })).toEqual(
      expect.arrayContaining(["essays", "recommenders"]),
    );
    expect(
      keys({ savedSchools: 2, applications: 1, essays: 1, recommenders: 2, savedOpportunities: 1 }),
    ).toEqual([]);
  });

  it("links every step to a workspace or public route", () => {
    for (const s of nextSteps(empty, 20)) expect(s.href).toMatch(/^\/[a-z-/]+$/);
  });

  it("takes the highest official score and ignores missing values", () => {
    expect(highestOfficial([])).toBeNull();
    expect(highestOfficial([null, 158, 162, null])).toBe(162);
  });
});
