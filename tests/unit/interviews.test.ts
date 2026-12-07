import { describe, expect, it } from "vitest";
import { INTERVIEW_CATEGORIES } from "@/db/schema/planning";
import { INTERVIEW_BANK, validateInterviewBank } from "@/lib/interviews/bank";

describe("interview question bank", () => {
  it("passes its own validation", () => {
    expect(validateInterviewBank()).toEqual([]);
  });
  it("has about forty questions with unique slugs", () => {
    expect(INTERVIEW_BANK.length).toBeGreaterThanOrEqual(38);
    expect(new Set(INTERVIEW_BANK.map((q) => q.slug)).size).toBe(INTERVIEW_BANK.length);
  });
  it("uses only schema categories and covers each one", () => {
    const cats = new Set<string>(INTERVIEW_CATEGORIES);
    for (const q of INTERVIEW_BANK) expect(cats.has(q.category)).toBe(true);
    for (const c of INTERVIEW_CATEGORIES)
      expect(INTERVIEW_BANK.filter((q) => q.category === c).length).toBeGreaterThanOrEqual(4);
  });
  it("never names a school or claims a school asks a question", () => {
    const text = INTERVIEW_BANK.map((q) => `${q.prompt} ${q.guidance}`).join("\n");
    expect(text).not.toMatch(/university of|school of law|college of law|asked (at|by)/i);
    expect(text).not.toMatch(/harvard|yale|stanford|columbia|berkeley|georgetown|santa clara/i);
  });
  it("flags attribution in a bad bank", () => {
    const bad = [
      ...INTERVIEW_BANK,
      {
        slug: "x",
        category: "why_school" as const,
        prompt: "Asked at Yale Law School: why?",
        guidance: "g",
      },
      { ...INTERVIEW_BANK[0]! },
    ];
    const problems = validateInterviewBank(bad);
    expect(problems.some((p) => p.includes("attribute"))).toBe(true);
    expect(problems.some((p) => p.includes("duplicate"))).toBe(true);
  });
});
