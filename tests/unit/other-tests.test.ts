import { describe, expect, it } from "vitest";
import { isJdNextScore, JD_NEXT_SCALE } from "@/lib/lsat/jd-next";
import {
  ADMISSIONS_TESTS,
  highestOfficialLsat,
  isAdmissionsTest,
  testLabel,
} from "@/lib/lsat/official";
import { compareGre, completedGre, latestGre, plannedGre, type GreRowLike } from "@/lib/lsat/gre";
import { WORKSPACE_GROUPS } from "@/components/layout/nav-data";
import { SCOPE_INFO } from "@/lib/advising/scopes";

const gre = (o: Partial<GreRowLike> & { id: string }): GreRowLike => ({
  test: "gre",
  greVerbal: 150,
  greQuant: 150,
  greWriting: 4,
  testDate: null,
  isPlanned: false,
  attemptKind: "official",
  attemptStatus: "completed",
  ...o,
});

describe("JD-Next scale", () => {
  it("matches JD-Next's published 400-1,000 scale in 10-point steps, with its source", () => {
    expect(JD_NEXT_SCALE).toMatchObject({ min: 400, max: 1000, step: 10 });
    expect(JD_NEXT_SCALE.sourceUrl).toMatch(/^https:\/\/jdnext\.org\//);
    expect([400, 790, 1000].every(isJdNextScore)).toBe(true);
    expect([399, 1010, 795, 790.5, null, undefined].some((v) => isJdNextScore(v))).toBe(false);
  });

  it("is an admissions test with its own label; the MPRE is not", () => {
    expect(ADMISSIONS_TESTS).toContain("jd_next");
    expect(isAdmissionsTest("jd_next")).toBe(true);
    expect(isAdmissionsTest("mpre")).toBe(false);
    expect(testLabel("jd_next")).toBe("JD-Next");
  });

  it("never counts as an LSAT score", () => {
    const rows = [
      { test: "jd_next", lsatScore: null, isPlanned: false, attemptKind: "official" },
      { test: "lsat", lsatScore: 158, isPlanned: false, attemptKind: "official" },
    ];
    expect(highestOfficialLsat(rows)).toBe(158);
    expect(highestOfficialLsat(rows.slice(0, 1))).toBeNull();
  });

  it("the sharing page says JD-Next is shared with test scores", () => {
    expect(SCOPE_INFO.lsat.sees.join(" ")).toContain("JD-Next");
  });
});

describe("GRE history", () => {
  it("keeps official, completed GRE attempts, oldest first and undated last", () => {
    const rows = [
      gre({ id: "c", testDate: "2026-07-01", greVerbal: 160 }),
      gre({ id: "u", testDate: null }),
      gre({ id: "a", testDate: "2026-01-10" }),
      gre({
        id: "p",
        testDate: "2027-01-10",
        isPlanned: true,
        greVerbal: null,
        greQuant: null,
        greWriting: null,
      }),
      gre({ id: "x", testDate: "2026-03-01", attemptStatus: "cancelled" }),
      { ...gre({ id: "l", testDate: "2026-02-01" }), test: "lsat" },
    ];
    const s = completedGre(rows);
    expect(s.map((x) => x.id)).toEqual(["a", "c", "u"]);
    expect(latestGre(s)!.id).toBe("c");
    expect(latestGre([])).toBeNull();
    expect(plannedGre(rows, "2026-12-13")).toEqual(["2027-01-10"]);
  });

  it("compares each measure only with the same measure's published percentiles", () => {
    const [s] = completedGre([gre({ id: "a", greVerbal: 158, greQuant: 149, greWriting: 4.5 })]);
    const published = {
      verbal: { p25: 155, p50: 158, p75: 161 },
      quant: { p25: 150, p50: 153, p75: 157 },
      writing: { p25: null, p50: null, p75: null },
    };
    const c = compareGre(s!, published);
    expect(c.verbal).toMatchObject({ band: "at_median", vs50: 0 });
    expect(c.quant).toMatchObject({ band: "below_25", vs25: -1 });
    expect(c.writing).toMatchObject({ band: "insufficient_data", vs50: null });
    expect(compareGre(null, published).verbal).toBeNull();
  });

  it("has its own page in the LSAT Center section", () => {
    const lsat = WORKSPACE_GROUPS.find((g) => g.key === "lsat")!;
    expect(lsat.links.map((l) => l.href)).toContain("/lsat/gre");
  });
});
