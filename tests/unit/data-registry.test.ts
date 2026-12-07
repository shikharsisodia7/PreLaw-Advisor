import { describe, expect, it } from "vitest";
import { authorityLabel, mayReplaceWithoutReview, sourceFreshness } from "@/lib/data-registry";

const now = new Date("2026-12-05T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe("data source registry", () => {
  it("labels authority levels and flags unknown ones", () => {
    expect(authorityLabel(1)).toBe("Official law school page");
    expect(authorityLabel(8)).toBe("Labeled secondary source");
    expect(authorityLabel(42)).toBe("Unclassified");
  });

  it("never lets a lower-authority source silently replace a higher one", () => {
    expect(mayReplaceWithoutReview(1, 8)).toBe(false);
    expect(mayReplaceWithoutReview(3, 5)).toBe(false);
    expect(mayReplaceWithoutReview(3, 3)).toBe(true);
    expect(mayReplaceWithoutReview(5, 1)).toBe(true);
  });

  it("computes freshness against the verification interval", () => {
    expect(sourceFreshness(null, 90, now)).toEqual({ state: "never_retrieved", ageDays: null });
    expect(sourceFreshness(daysAgo(10), null, now)).toEqual({ state: "no_schedule", ageDays: 10 });
    expect(sourceFreshness(daysAgo(10), 90, now).state).toBe("current");
    expect(sourceFreshness(daysAgo(81), 90, now).state).toBe("due");
    expect(sourceFreshness(daysAgo(90), 90, now).state).toBe("due");
    expect(sourceFreshness(daysAgo(91), 90, now).state).toBe("overdue");
  });

  it("treats a future timestamp as age zero rather than negative", () => {
    expect(sourceFreshness(new Date(now.getTime() + 86_400_000), 30, now)).toEqual({
      state: "current",
      ageDays: 0,
    });
  });
});
