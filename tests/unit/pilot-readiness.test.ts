import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { missingRequiredHeaders, parseDemographics, parseFaculty } from "@/ingest/aba/parse509";
import { fieldCoverageProblems } from "@/ingest/aba/schema-guard";
import type { Sheet } from "@/ingest/aba/workbook";
import { classifyLinkResult } from "@/ingest/jobs/links";
import { COMPILATION_NAME_ALIASES, disclosureKey, looseDisclosureKey } from "@/ingest/jobs/aba509";
import {
  adminIssueUpdateSchema,
  cleanPagePath,
  issueReportSchema,
  MIN_FILL_MS,
  spamReason,
} from "@/lib/issue-reports";
import { parseAllowlist, signupAllowed } from "@/lib/pilot";

const sheet = (headers: string[], rows: (string | number | null)[][]): Sheet => ({
  name: "t",
  headers,
  rows,
});

describe("509 schema guard", () => {
  it("passes the 2025 first-year layout and names what is missing when a column is renamed", () => {
    const ok = sheet(
      [
        "SchoolName",
        "Applications",
        "Offers",
        "All50thPercentileLSAT",
        "All50thPercentileUGPA",
        "TotalEnrollees",
      ],
      [],
    );
    expect(missingRequiredHeaders("firstYear", ok)).toEqual([]);
    const renamed = sheet(
      [
        "SchoolName",
        "Applications",
        "Offers",
        "MedianLSAT",
        "All50thPercentileUGPA",
        "TotalEnrollees",
      ],
      [],
    );
    expect(missingRequiredHeaders("firstYear", renamed)).toEqual(["median LSAT"]);
  });

  it("reports a missing school-name column first", () => {
    expect(missingRequiredHeaders("transfers", sheet(["Name", "TransferIn"], []))).toEqual([
      "school name",
    ]);
  });

  it("accepts either curricular layout (2017 course titles, 2023 co-curricular only)", () => {
    expect(
      missingRequiredHeaders(
        "curricular",
        sheet(["School List", "Number of Course Titles Beyond First Year"], []),
      ),
    ).toEqual([]);
    expect(
      missingRequiredHeaders("curricular", sheet(["SchoolName", "CoCurricularOfferings"], [])),
    ).toEqual([]);
  });
});

describe("dataset-level guard for employment and bar files", () => {
  it("flags a field that stopped being read for most schools", () => {
    const rows = [{ v: 1 }, { v: null }, { v: null }, { v: null }];
    expect(
      fieldCoverageProblems(rows, [{ field: "pass rate", present: (r) => r.v !== null }]),
    ).toEqual(["pass rate read for 1 of 4 schools"]);
    expect(
      fieldCoverageProblems([{ v: 1 }], [{ field: "x", present: (r) => r.v !== null }]),
    ).toEqual([]);
    expect(fieldCoverageProblems([], [])).toEqual(["no school rows"]);
  });
});

describe("enrollment demographics (2021+ layouts)", () => {
  const levels = ["JD1", "JD2", "JD3", "JD4"];
  const cols = (prefix: string) => [
    ...levels.flatMap((l) => [
      `${prefix}${l}Total`,
      `${prefix}Men${l}`,
      `${prefix}Women${l}`,
      `${prefix}AGI${l}`,
      `${prefix}PNR${l}`,
    ]),
    `${prefix}GrandTotal`,
  ];
  const vals = (perLevel: [number, number, number, number, number], grand: number) => [
    ...levels.flatMap((_, i) => (i < 3 ? perLevel : [0, 0, 0, 0, 0])),
    grand,
  ];

  it("sums printed 1L–4L gender counts and keeps the ABA's own totals", () => {
    const headers = [
      "SchoolName",
      ...cols("Hisp"),
      ...cols("SubTotal"),
      ...cols("Total"),
      "Total Degrees Awarded",
    ];
    const row = [
      "TEST LAW",
      ...vals([10, 4, 6, 0, 0], 30),
      ...vals([20, 9, 11, 0, 0], 60),
      ...vals([100, 45, 53, 1, 1], 300),
      95,
    ];
    const [r] = parseDemographics(sheet(headers, [row]));
    const by = new Map(r!.record.map((g) => [g.group, g]));
    expect(by.get("hispanic")).toMatchObject({ total: 30, men: 12, women: 18, jd1: 10 });
    expect(by.get("people_of_color")?.total).toBe(60);
    expect(by.get("total")).toMatchObject({
      total: 300,
      men: 135,
      women: 159,
      anotherGender: 3,
      genderNotReported: 3,
      jdDegreesAwarded: 95,
    });
    // Groups absent from the layout are not invented.
    expect(by.has("white")).toBe(false);
  });

  it("reads the 2021-2024 'OtherHisp' prefix as Hispanic and leaves missing AGI/PNR null", () => {
    const headers = [
      "SchoolName",
      "OtherHispJD1Total",
      "OtherHispMenJD1",
      "OtherHispWomenJD1",
      "OtherHispGrandTotal",
    ];
    const [r] = parseDemographics(sheet(headers, [["X", 5, 2, 3, 12]]));
    expect(r!.record[0]).toMatchObject({
      group: "hispanic",
      total: 12,
      men: 2,
      women: 3,
      anotherGender: null,
    });
  });
});

describe("faculty gender columns", () => {
  it("maps explicit AGI/PNR headers only; the older 'Other' column is not treated as AGI", () => {
    const [newer] = parseFaculty(
      sheet(
        ["SchoolName", "FTMale", "FTFemale", "FTAGI", "FTPNR", "FTPOC", "FTTotal"],
        [["A", 10, 12, 1, 0, 6, 23]],
      ),
    );
    expect(newer!.record).toMatchObject({
      fullTimeMen: 10,
      fullTimeWomen: 12,
      fullTimeAnotherGender: 1,
      fullTimePeopleOfColor: 6,
    });
    const [older] = parseFaculty(
      sheet(
        ["School List", "FT Male", "FT Female", "FT Other", "FT Minority", "Total FT "],
        [["B", 5, 7, 1, 3, 13]],
      ),
    );
    expect(older!.record).toMatchObject({
      fullTimeMen: 5,
      fullTimeWomen: 7,
      fullTimeAnotherGender: null,
      fullTimePeopleOfColor: 3,
    });
  });
});

describe("compilation name matching", () => {
  it("drops 'THE' only as a whole word", () => {
    expect(looseDisclosureKey("AKRON, THE UNIVERSITY OF")).toBe(
      looseDisclosureKey("AKRON, UNIVERSITY OF"),
    );
    expect(looseDisclosureKey("SOUTHERN METHODIST UNIVERSITY")).toBe(
      disclosureKey("SOUTHERN METHODIST UNIVERSITY"),
    );
  });
  it("every alias maps to a different spelling (no accidental self-maps)", () => {
    for (const [from, to] of Object.entries(COMPILATION_NAME_ALIASES))
      expect(disclosureKey(from)).not.toBe(disclosureKey(to));
  });
});

describe("link checker verdicts", () => {
  it("only a definite 404/410 is broken; refusals and timeouts are not evidence", () => {
    expect(classifyLinkResult({ ok: true, status: 200 })).toBe("ok");
    expect(classifyLinkResult({ ok: false, status: 404, code: "http_error" })).toBe("broken");
    expect(classifyLinkResult({ ok: false, status: 410, code: "http_error" })).toBe("broken");
    expect(classifyLinkResult({ ok: false, status: 403, code: "http_error" })).toBe("blocked");
    expect(classifyLinkResult({ ok: false, status: null, code: "robots_disallowed" })).toBe(
      "blocked",
    );
    expect(classifyLinkResult({ ok: false, status: null, code: "timeout" })).toBe("unreachable");
    expect(classifyLinkResult({ ok: false, status: 200, code: "content_type" })).toBe("ok");
  });
});

describe("issue report validation", () => {
  const base = {
    category: "incorrect_statistic",
    description: "Median LSAT shows 160 but the 509 says 161.",
  };

  it("accepts a minimal anonymous report and normalizes empty optionals to null", () => {
    const p = issueReportSchema.safeParse({
      ...base,
      school: "",
      section: "",
      sourceUrl: "",
      field: "",
    });
    expect(p.success).toBe(true);
    if (p.success) expect(p.data.sourceUrl).toBeNull();
  });

  it("rejects unknown categories, short descriptions, script URLs and bad slugs", () => {
    expect(issueReportSchema.safeParse({ ...base, category: "drop_table" }).success).toBe(false);
    expect(issueReportSchema.safeParse({ ...base, description: "bad" }).success).toBe(false);
    expect(issueReportSchema.safeParse({ ...base, sourceUrl: "javascript:alert(1)" }).success).toBe(
      false,
    );
    expect(issueReportSchema.safeParse({ ...base, school: "../etc" }).success).toBe(false);
    expect(issueReportSchema.safeParse({ ...base, section: "nope" }).success).toBe(false);
  });

  it("keeps only same-site page paths", () => {
    expect(cleanPagePath("/schools/santa-clara?tab=costs")).toBe("/schools/santa-clara?tab=costs");
    expect(cleanPagePath("https://evil.example/x")).toBeNull();
    expect(cleanPagePath("//evil.example")).toBeNull();
    expect(cleanPagePath("")).toBeNull();
  });

  it("drops honeypot, instant, timestamp-less and link-stuffed submissions", () => {
    const now = 1_000_000_000_000;
    const ok = { startedAt: String(now - MIN_FILL_MS - 1), now, description: "x" };
    expect(spamReason(ok)).toBeNull();
    expect(spamReason({ ...ok, honeypot: "http://spam" })).toBe("honeypot");
    expect(spamReason({ ...ok, startedAt: String(now - 100) })).toBe("too_fast");
    expect(spamReason({ ...ok, startedAt: null })).toBe("no_timestamp");
    expect(spamReason({ ...ok, description: "https://a https://b https://c https://d" })).toBe(
      "too_many_links",
    );
  });

  it("requires a note to close a report and a number for duplicates", () => {
    const id = "00000000-0000-4000-8000-000000000000";
    expect(
      adminIssueUpdateSchema.safeParse({ id, status: "resolved", priority: "normal" }).success,
    ).toBe(false);
    expect(
      adminIssueUpdateSchema.safeParse({
        id,
        status: "resolved",
        priority: "normal",
        resolutionNote: "Fixed via review #3",
      }).success,
    ).toBe(true);
    expect(
      adminIssueUpdateSchema.safeParse({
        id,
        status: "duplicate",
        priority: "low",
        resolutionNote: "Same as earlier",
      }).success,
    ).toBe(false);
    expect(
      adminIssueUpdateSchema.safeParse({ id, status: "under_review", priority: "high" }).success,
    ).toBe(true);
  });
});

describe("pilot sign-up allowlist", () => {
  it("is open when unset and matches exact emails or whole domains", () => {
    expect(parseAllowlist("")).toBeNull();
    expect(signupAllowed("anyone@example.com", "")).toBe(true);
    const list = "@scu.edu, Advisor@Example.com";
    expect(signupAllowed("student@scu.edu", list)).toBe(true);
    expect(signupAllowed("STUDENT@SCU.EDU", list)).toBe(true);
    expect(signupAllowed("advisor@example.com", list)).toBe(true);
    expect(signupAllowed("other@example.com", list)).toBe(false);
    expect(signupAllowed("student@law.scu.edu", list)).toBe(false);
    expect(signupAllowed("student@scu.edu.evil.com", list)).toBe(false);
  });
});

describe("browser launches", () => {
  it("only src/ingest/browser.ts may call chromium.launch (remote endpoint keeps browsers off the host)", () => {
    const roots = ["src", "scripts"];
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (
          /\.(ts|tsx|mjs)$/.test(e.name) &&
          /chromium\.launch\(/.test(fs.readFileSync(p, "utf8"))
        )
          offenders.push(p.replace(/\\/g, "/"));
      }
    };
    roots.forEach(walk);
    expect(offenders).toEqual(["src/ingest/browser.ts"]);
  });
});

describe("509 PDF reconciliation", () => {
  const text = [
    "2025 First Year Class (Oct 6th 2024-Oct 5th 2025)",
    "Completed Applications 2575",
    "Offers of Admission 1354",
    "Acceptance Rate (Percent) 52.58%",
    "All Full Time Part Time",
    "Total in First-year class 256 206 50",
    "UGPA All Full Time Part Time",
    "75th Percentile 3.74 3.76 3.59",
    "50th Percentile 3.50 3.52 3.42",
    "25th Percentile 3.21 3.25 3.09",
    "LSAT All Full Time Part Time",
    "LSAT Admissions Enrollees 238 198 40",
    "75th Percentile 162 162 163",
    "50th Percentile 159 159 160",
    "25th Percentile 157 157 157",
    "GRE All Full Time Part Time",
    "75th Percentile GRE Verbal Reasoning 161 162",
    "Living Off Campus $35,618",
  ].join("\n");

  it("reads only labelled figures from the PDF text, taking the All column", async () => {
    const { parse509PdfFigures } = await import("@/ingest/aba/reconcile509");
    expect(parse509PdfFigures(text)).toEqual({
      applications: 2575,
      offers: 1354,
      acceptanceRate: 52.58,
      firstYearAll: 256,
      gpa75: 3.74,
      gpa50: 3.5,
      gpa25: 3.21,
      lsat75: 162,
      lsat50: 159,
      lsat25: 157,
      livingOffCampus: 35618,
    });
    expect(parse509PdfFigures("unrelated text").lsat50).toBeNull();
  });

  it("flags disagreements and missing values without guessing", async () => {
    const { compareFigures, parse509PdfFigures } = await import("@/ingest/aba/reconcile509");
    const pdf = parse509PdfFigures(text);
    const r = compareFigures(pdf, { applications: 2575, lsat50: 160, gpa50: 3.504, offers: null });
    const v = Object.fromEntries(r.map((x) => [x.field, x.verdict]));
    expect(v.applications).toBe("match");
    expect(v.lsat50).toBe("mismatch");
    expect(v.gpa50).toBe("match");
    expect(v.offers).toBe("stored_missing");
  });
});

describe("link check ordering", () => {
  it("interleaves hosts so one slow site does not hold every worker", async () => {
    const { interleaveByHost } = await import("@/ingest/jobs/links");
    const urls = [
      "https://a.edu/1",
      "https://a.edu/2",
      "https://a.edu/3",
      "https://b.edu/1",
      "https://c.edu/1",
    ].map((url) => ({ url }));
    expect(interleaveByHost(urls).map((u) => u.url)).toEqual([
      "https://a.edu/1",
      "https://b.edu/1",
      "https://c.edu/1",
      "https://a.edu/2",
      "https://a.edu/3",
    ]);
  });
});
