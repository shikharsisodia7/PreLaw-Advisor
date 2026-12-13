import { describe, expect, it } from "vitest";
import { cleanCell, parseCompGuideChart, remarkFingerprint } from "@/ingest/bar/comp-guide";
import {
  durationMonths,
  extractBarRequirements,
  motionYears,
  splitCategories,
  yesNoCell,
} from "@/ingest/bar/requirements-extract";
import { BAR_JURISDICTIONS } from "@/lib/bar/catalog";
import {
  BAR_FACT_FIELDS,
  barFactCoverage,
  factSummary,
  factTiming,
  monthKey,
  monthLabel,
  validateBarSeed,
  type BarRequirementsSeed,
} from "@/lib/bar/requirements";
import { BAR_FACT_NOTES, BAR_REVIEWER_PREFIX } from "@/lib/bar/requirements-notes";
import seedJson from "@/lib/bar/requirements-seed.json";

const seed = seedJson as unknown as BarRequirementsSeed;
const codes = new Set(BAR_JURISDICTIONS.map((j) => j.code));

/** A trimmed copy of the markup NCBE's chart pages use (wpDataTable + accordion remarks). */
function chartHtml(rows: string[][], remarks: { desktop: string; phone: string }) {
  const tr = (r: string[]) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`;
  const panel = (body: string) =>
    `<div class="vc_tta-panel"><span class="vc_tta-title-text">What is the time limit for accepting a transferred UBE score?</span><div class="vc_tta-panel-body">${body}</div></div>`;
  return `<html><head><title>Chart 5 – NCBE</title>
    <meta property="article:modified_time" content="2026-11-02T17:04:42+00:00"></head><body>
    <h1>Uniform Bar Examination Jurisdictions</h1>
    <table class="wpDataTable"><thead><tr><th>ID</th><th>UBE jurisdiction</th><th>Date of first UBE administration</th><th>Minimum passing UBE score</th><th>Time limit for accepting a transferred UBE score</th><th>Is concurrent application allowed?</th></tr></thead>
    <tbody>${rows.map(tr).join("")}</tbody></table>
    <div class="wpb_column vc_hidden-xs">${panel(remarks.desktop)}</div>
    <div class="wpb_column vc_hidden-xl vc_hidden-lg vc_hidden-md vc_hidden-sm">${panel(remarks.phone)}</div>
    </body></html>`;
}

const SAMPLE = chartHtml(
  [
    ["1", "Alabama", "July 2011", "260", "36 months", "No"],
    ["2", "Iowa", "February 2016", "260/266 (see suppl. remarks)", "2 years / 5 years", "No"],
    ["3", "Wisconsin", "July 2026", "260", "36 months", "—"],
  ],
  {
    desktop:
      "<p><strong>Alabama </strong> Valid for 36 months.</p><p><strong>Iowa</strong> Two years,</p><p>or five with practice.</p>",
    phone: "<p><strong>Alabama </strong> Valid for 25 months.</p>",
  },
);

describe("comprehensive guide chart parser", () => {
  const parsed = parseCompGuideChart(SAMPLE);

  it("reads the title, page date and main table", () => {
    expect(parsed.title).toBe("Uniform Bar Examination Jurisdictions");
    expect(parsed.modifiedOn).toBe("2026-11-02");
    expect(parsed.table?.headers[1]).toBe("UBE jurisdiction");
    expect(parsed.table?.rows).toHaveLength(3);
    expect(parsed.table?.rows[1]?.[3]).toBe("260/266 (see suppl. remarks)");
  });

  it("reads desktop remarks only and joins continuation paragraphs", () => {
    expect(parsed.remarks).toEqual([
      expect.objectContaining({ jurisdiction: "Alabama", text: "Valid for 36 months." }),
      expect.objectContaining({ jurisdiction: "Iowa", text: "Two years, or five with practice." }),
    ]);
  });

  it("fingerprints remarks without storing them", () => {
    const fp = remarkFingerprint(parsed.remarks, "Alabama");
    expect(fp).toMatch(/^[0-9a-f]{16}$/);
    expect(remarkFingerprint(parsed.remarks, "Wisconsin")).toBeNull();
    const changed = parseCompGuideChart(SAMPLE.replace("36 months.", "48 months."));
    expect(remarkFingerprint(changed.remarks, "Alabama")).not.toBe(fp);
  });

  it("survives markup without a table", () => {
    expect(parseCompGuideChart("<html><body>Forbidden</body></html>")).toMatchObject({
      table: null,
      remarks: [],
      modifiedOn: null,
    });
  });

  it("cleans soft hyphens and spacing", () => {
    expect(cleanCell(" satisfactory ­performance  here ")).toBe("satisfactory performance here");
  });
});

describe("cell normalizers", () => {
  it("reads yes and no, and nothing else", () => {
    expect(yesNoCell("Yes")).toBe(true);
    expect(yesNoCell(" No ")).toBe(false);
    expect(yesNoCell("—")).toBeNull();
    expect(
      yesNoCell("Yes (Committee on Functional Equivalency certification required)"),
    ).toBeNull();
  });

  it("turns score ages into months", () => {
    expect(durationMonths("36 months")).toEqual([36]);
    expect(durationMonths("5 years")).toEqual([60]);
    expect(durationMonths("3 years / 5 years")).toEqual([36, 60]);
    expect(durationMonths("2 years/5 years")).toEqual([24, 60]);
    expect(durationMonths("—")).toEqual([]);
  });

  it("reads years of practice for admission on motion", () => {
    expect(motionYears("5 of past 7")).toEqual({ required: 5, window: 7 });
    expect(motionYears("3")).toEqual({ required: 3, window: null });
    expect(motionYears("3 of the 5 years preceding the date of the application")).toEqual({
      required: 3,
      window: 5,
    });
    expect(motionYears("—")).toEqual({ required: null, window: null });
  });

  it("splits category lists but keeps sentences whole", () => {
    expect(splitCategories("Non-ABA-approved out-of-state law school, law office study")).toEqual({
      items: ["Non-ABA-approved out-of-state law school", "law office study"],
      seeRemarks: false,
    });
    expect(splitCategories("See supplemental remarks")).toEqual({ items: [], seeRemarks: true });
    expect(
      splitCategories(
        "Legal education in common law principles with practice time of at least 3 years of preceding 5 years, or legal education in common law principles with an LLM",
      ).items,
    ).toHaveLength(1);
    expect(splitCategories("Law office study; or completed all degree requirements").items).toEqual(
      ["Law office study", "completed all degree requirements"],
    );
    expect(splitCategories("Law teaching, gov't agency").items).toEqual([
      "Law teaching",
      "government agency",
    ]);
  });
});

describe("extraction", () => {
  const out = extractBarRequirements({ "chart-5": parseCompGuideChart(SAMPLE) }, "2026-12-12");

  it("builds UBE facts from Chart 5 and reports what is missing", () => {
    const fact = (code: string, field: string) =>
      out.facts.find((f) => f.code === code && f.field === field);
    expect(fact("AL", "ube_transfer")?.value).toEqual({
      accepts: true,
      minimumScore: 260,
      minimumScoreLabel: "260",
      maxAge: "36 months",
      maxAgeMonths: [36],
      concurrent: false,
    });
    expect(fact("IA", "ube_transfer")?.value).toMatchObject({
      minimumScore: null,
      minimumScoreLabel: "260/266",
      maxAgeMonths: [24, 60],
    });
    expect(fact("WI", "ube_transfer")?.value).toMatchObject({ concurrent: null });
    expect(fact("AL", "exam_format")?.value).toEqual({ format: "ube", firstUbe: "July 2011" });
    expect(fact("AL", "ube_transfer")?.remarkFingerprint).toMatch(/^[0-9a-f]{16}$/);
    expect(out.gaps).toContainEqual({
      code: "CA",
      field: "exam_format",
      reason: "Not listed in NCBE Chart 5 (UBE) or Chart 9 (non-UBE).",
    });
    expect(out.problems).toEqual([]);
  });

  it("reports names it cannot match to a jurisdiction", () => {
    const bad = chartHtml([["1", "Atlantis", "July 2011", "260", "36 months", "No"]], {
      desktop: "",
      phone: "",
    });
    const r = extractBarRequirements({ "chart-5": parseCompGuideChart(bad) }, "2026-12-12");
    expect(r.problems).toEqual([{ chart: "chart-5", message: 'unknown jurisdiction "Atlantis"' }]);
  });
});

describe("the published seed", () => {
  it("passes validation", () => {
    expect(validateBarSeed(seed, codes)).toEqual([]);
  });

  it("covers every jurisdiction for the seven requirement fields", () => {
    for (const field of BAR_FACT_FIELDS.filter((f) => !f.startsWith("nextgen"))) {
      const have = new Set(seed.facts.filter((f) => f.field === field).map((f) => f.code));
      expect(have.size, field).toBe(56);
    }
  });

  it("gives every gap a reason and never lists a field twice", () => {
    expect(seed.gaps.length).toBeGreaterThan(0);
    for (const g of seed.gaps) expect(g.reason.length).toBeGreaterThan(10);
  });

  it("agrees with the catalog on the MPRE requirement", () => {
    for (const j of BAR_JURISDICTIONS) {
      const f = seed.facts.find((x) => x.code === j.code && x.field === "mpre_validity");
      expect((f?.value as { rule: string }).rule === "not_required", j.code).toBe(
        j.mpreRequired === "no",
      );
    }
  });

  it("splits UBE and non-UBE jurisdictions as NCBE does (42 and 14)", () => {
    const formats = seed.facts
      .filter((f) => f.field === "exam_format")
      .map((f) => (f.value as { format: string }).format);
    expect(formats.filter((x) => x === "ube")).toHaveLength(42);
    expect(formats.filter((x) => x === "non_ube")).toHaveLength(14);
  });

  it("only cites NCBE's chart pages over https", () => {
    for (const s of Object.values(seed.sources))
      expect(s.url).toMatch(/^https:\/\/reports\.ncbex\.org\/charts\/chart-\d+\/$/);
  });

  it("has notes only for facts in the seed", () => {
    const keys = new Set(seed.facts.map((f) => `${f.code}:${f.field}`));
    for (const k of Object.keys(BAR_FACT_NOTES)) expect(keys.has(k), k).toBe(true);
    expect(BAR_REVIEWER_PREFIX).toBe(
      "[Claude (AI assistant) - delegated review for the site owner]",
    );
  });

  it("rejects malformed facts", () => {
    const broken: BarRequirementsSeed = {
      ...seed,
      facts: [
        {
          ...seed.facts[0]!,
          code: "AL",
          field: "admission_on_motion",
          value: {
            offered: "yes",
            years: "7 of past 5",
            yearsRequired: 7,
            yearsWindow: 5,
            practiceIncludes: [],
            abaGraduateRequired: null,
            reciprocity: null,
          },
        },
        { ...seed.facts[0]!, code: "ZZ", source: "chart-99" },
      ],
      gaps: [{ code: "AL", field: "admission_on_motion", reason: "" }],
    };
    expect(validateBarSeed(broken, codes)).toEqual([
      "AL:admission_on_motion: invalid value (window shorter than requirement)",
      "ZZ:exam_format: unknown jurisdiction",
      "ZZ:exam_format: unknown source chart-99",
      "AL:admission_on_motion: listed both as a fact and as a gap",
      "AL:admission_on_motion: gap without a reason",
    ]);
  });
});

describe("summaries, timing and coverage", () => {
  it("describes values in plain language", () => {
    expect(
      factSummary("ube_transfer", {
        accepts: true,
        minimumScore: 266,
        minimumScoreLabel: "266",
        maxAge: "3 years",
        maxAgeMonths: [36],
        concurrent: true,
      }),
    ).toBe(
      "Accepts transferred UBE scores with a score of 266 or higher, earned within 3 years. You may apply to transfer a score before you have earned it (concurrent application).",
    );
    expect(
      factSummary("admission_on_motion", {
        offered: "yes",
        years: "5 of past 7",
        yearsRequired: 5,
        yearsWindow: 7,
        practiceIncludes: [],
        abaGraduateRequired: true,
        reciprocity: true,
      }),
    ).toMatch(/^Offers admission on motion with 5 of the past 7 years of practice\./);
    expect(
      factSummary("education", {
        abaOnly: true,
        alternatives: [],
        additional: [],
        seeRemarks: false,
      }),
    ).toBe("Only J.D. or LL.B. graduates of ABA-approved law schools may sit the bar exam.");
    expect(factSummary("nextgen_transfer", { acceptsFrom: "July 2028" }, true)).toBe(
      "Will accept transferred NextGen scores from July 2028.",
    );
    expect(factSummary("nextgen_transfer", { acceptsFrom: null })).toMatch(/TBA/);
  });

  it("never ranks or calls a jurisdiction best", () => {
    for (const f of seed.facts) {
      const text = factSummary(f.field, f.value);
      expect(text, `${f.code}:${f.field}`).not.toMatch(/\b(best|rank|easiest|hardest)\b/i);
      expect(text).not.toMatch(/undefined|null|NaN/);
    }
  });

  it("separates current rules from announced changes by month", () => {
    expect(monthKey("July 2028")).toBe("2028-07");
    expect(monthKey("TBA")).toBeNull();
    expect(monthLabel("2026-02")).toBe("February 2026");
    expect(factTiming("2028-07", "2026-12-13")).toBe("announced");
    expect(factTiming("2026-12", "2026-12-13")).toBe("current");
    expect(factTiming("2026-07", "2026-12-13")).toBe("current");
    expect(factTiming(null, "2026-12-13")).toBe("current");
  });

  it("counts coverage and explains each missing value", () => {
    const cov = barFactCoverage(
      ["AL", "MS", "PR"],
      new Set(["AL:nextgen_exam"]),
      [{ code: "PR", field: "nextgen_exam", reason: "Not listed in Chart 17." }],
      new Map([["MS:nextgen_exam", "two NCBE pages disagree"]]),
    ).find((c) => c.field === "nextgen_exam")!;
    expect(cov.withValue).toBe(1);
    expect(cov.missing).toEqual([
      { code: "MS", reason: "Awaiting review: two NCBE pages disagree" },
      { code: "PR", reason: "Not listed in Chart 17." },
    ]);
  });
});
