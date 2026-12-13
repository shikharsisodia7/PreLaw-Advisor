import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseBasics, parseFirstYearClass, parseGrants, parseTuition } from "@/ingest/aba/parse509";
import {
  classifyBarSheets,
  parseEmploymentSheet,
  parseUltimateBarSheet,
  STATUS_CATEGORIES_FOR_TOTAL,
} from "@/ingest/aba/parseOutcomes";
import { readWorkbook, type Sheet } from "@/ingest/aba/workbook";
import { parseCityLine, parseIdentity, normalizeWebsite } from "@/ingest/aba/parseIdentity";
import {
  assignEntries,
  nameTokens,
  parseAlphabeticalList,
  parsePartTimeList,
} from "@/ingest/aba/councilList";
import { htmlToText, joinDateLines, sentences } from "@/ingest/admissions/extract";

const sheet = (headers: string[], rows: (string | number | null)[][]): Sheet => ({
  name: "t",
  headers,
  rows,
});

describe("Standard 509 first-year class across header generations", () => {
  it("reads the 2025 layout and omits the part-time cohort when none enrolled", () => {
    const h = [
      "SchoolName",
      "Applications",
      "Offers",
      "AcceptanceRate",
      "Enrollees",
      "OtherFirstYearEnrollees",
      "TotalEnrollees",
      "FTEnrollees",
      "PTEnrollees",
      "All75thPercentileLSAT",
      "All50thPercentileLSAT",
      "All25thPercentileLSAT",
      "PT50thPercentileLSAT",
      "All75thPercentileUGPA",
      "All50thPercentileUGPA",
      "All25thPercentileUGPA",
      "FT50thPercentileLSAT",
      "FT75thPercentileLSAT",
      "FT25thPercentileLSAT",
    ];
    const [row] = parseFirstYearClass(
      sheet(h, [
        [
          "Alabama, The University of",
          1748,
          448,
          25.63,
          137,
          3,
          "140",
          "140",
          "0",
          "168",
          "167",
          "161",
          "0.00",
          "4.05",
          "3.97",
          "3.76",
          "167",
          "168",
          "161",
        ],
      ]),
    );
    expect(row!.schoolName).toBe("Alabama, The University of");
    const cohorts = row!.record.map((c) => c.cohort);
    expect(cohorts).toEqual(["all", "full_time"]);
    const all = row!.record[0]!;
    expect([all.lsat25, all.lsat50, all.lsat75]).toEqual([161, 167, 168]);
    expect(all.gpa50).toBe(3.97);
    expect(all.applications).toBe(1748);
  });
  it("reads the 2018 layout (percentile words before cohort)", () => {
    const h = [
      "School List",
      "Completed Apps",
      "Offer",
      "Acceptence Rate",
      "Total FY class ALL",
      "Total FY class FT",
      "Total FY class PT",
      "75th percentile LSAT ALL",
      "50th percentile LSAT ALL",
      "25th percentile LSAT ALL",
      "50th percentile UGPA ALL",
      "50th percentile LSAT PT",
    ];
    const [row] = parseFirstYearClass(
      sheet(h, [["AKRON, UNIVERSITY OF", 791, 384, 48.55, 143, 110, 33, 156, 153, 151, 3.28, 152]]),
    );
    expect(row!.record.map((c) => c.cohort)).toEqual(["all", "full_time", "part_time"]);
    expect(row!.record[0]!.lsat50).toBe(153);
    expect(row!.record[2]!.lsat50).toBe(152);
  });
});

describe("Standard 509 other sections", () => {
  it("parses basics and fee amounts", () => {
    const [b] = parseBasics(
      sheet(
        ["SchoolName", "SchoolType", "AppDeadline", "AppFee", "RequiredCreditHours"],
        [["X", "Public", "03/31/2026", "$40", "90"]],
      ),
    );
    expect(b!.record).toMatchObject({
      schoolType: "Public",
      applicationFeeAmount: 40,
      creditHoursRequired: 90,
    });
  });
  it("parses tuition with the ABA's mislabelled per-credit fee column and conditional-scholarship years", () => {
    const h = [
      "SchoolName",
      "FT_Resident_Annual",
      "FTRS_AnnualFees",
      "FT_NonResident_Annual",
      "FTNRS_AnnualFees",
      "FT_Resident_Credit",
      "FTRS_PerCredit_AnnualFees",
      "FT_NonResident_Credit",
      "FTRS_PerCredit_AnnualFees1",
      "Living_Off_Campus",
      "Living_At_Military",
      "OfferScholorships",
      "EnteringScholarships_24_25",
      "ReducedScholarships_24_25",
    ];
    const [t] = parseTuition(
      sheet(h, [
        [
          "X",
          "$22,359",
          "$4,290",
          "$30,000",
          "$4,390",
          "$745",
          "$1,000",
          "$900",
          "$1,100",
          "$5,500",
          "$0",
          "Y",
          "12",
          "3",
        ],
      ]),
      2025,
    );
    expect(t!.record.academicYear).toBe("2025-2026");
    const ftNrCredit = t!.record.tuition.find(
      (x) => x.track === "full_time" && x.residency === "nonresident" && x.basis === "per_credit",
    );
    expect(ftNrCredit).toMatchObject({ tuition: 900, fees: 1100 });
    expect(t!.record.living.map((l) => l.component)).toEqual(["living_off_campus"]); // $0 military is not a published amount
    expect(t!.record.conditional).toEqual([
      { academicYear: "2024-2025", studentsReceiving: 12, reducedOrEliminated: 3 },
    ]);
    expect(t!.record.offersConditionalScholarships).toBe(true);
  });
  it("parses grants for both header generations", () => {
    const [g] = parseGrants(
      sheet(
        [
          "School List",
          "Total # total  students #",
          "Total  # receiving grants total #",
          "Less than half tuition total #",
          "Total # of students FT #",
          "FT 50th percentile grant amount",
        ],
        [["X", 434, 366, 225, 290, "10,000"]],
      ),
    );
    expect(g!.record[0]).toMatchObject({
      cohort: "all",
      totalStudents: 434,
      receivingGrants: 366,
      lessThanHalf: 225,
    });
    expect(g!.record[1]).toMatchObject({ cohort: "full_time", grant50: 10000 });
  });
});

describe("employment and bar parsers", () => {
  it("keeps every ABA status category and reconciles to total graduates", () => {
    const h = [
      "SchoolName",
      "Employed_BarAdmissionRequiredFTLT",
      "Employed_BarAdmissionRequiredTotal",
      "Employed_JDAdvantageTotal",
      "Employed_LawSchoolTotal",
      "Employed_ProfessionPositionTotal",
      "Employed_OtherPositionTotal",
      "Employed_UndeterminableTotal",
      "EnrolledInGraduateStudiesTotal",
      "EmployedStartDateDeferredTotal",
      "UnEmployedNotSeekingTotal",
      "UnEmployedSeekingTotal",
      "EmploymentStatusUnknownTotal",
      "Total_GraduatesTotal",
      "FirstLargestEmployment",
      "FirstLargestEmploymentTotal",
    ];
    const [r] = parseEmploymentSheet(
      sheet(h, [["X", 100, 105, 14, 3, 2, 1, 0, 1, 0, 4, 5, 1, 136, "OHIO", 94]]),
    );
    const cats = r!.record.outcomes.map((o) => o.category);
    expect(cats).toContain("law_school_funded");
    const sum = STATUS_CATEGORIES_FOR_TOTAL.map(
      (c) => r!.record.outcomes.find((o) => o.category === c)?.total ?? 0,
    ).reduce((a, b) => a + b, 0);
    expect(sum).toBe(r!.record.totalGraduates);
    expect(r!.record.outcomes.find((o) => o.dimension === "location")?.label).toBe("Ohio");
  });
  it("reads a real ABA ultimate bar-passage workbook (namespaced SpreadsheetML)", async () => {
    const buf = fs.readFileSync(
      path.join(import.meta.dirname, "../fixtures/aba-bar-ultimate-2026.xlsx"),
    );
    const sheets = await readWorkbook(buf);
    const { ultimate } = classifyBarSheets(sheets);
    expect(ultimate).toHaveLength(1);
    const rows = parseUltimateBarSheet(ultimate[0]!);
    expect(rows.length).toBeGreaterThan(190);
    const akron = rows.find((r) => /akron/i.test(r.schoolName))!;
    expect(akron.record).toMatchObject({
      graduationYear: 2023,
      graduates: 120,
      takers: 118,
      passers: 105,
      passPct: 88.98,
    });
  });
});

describe("509 identity parsing", () => {
  it("parses a standard header", () => {
    const t =
      "The University of Akron School of Law - 2025 Standard 509 Information Report\n150 University Avenue\nAkron, OH 44325-2901\n(330) 972-7331 https://www.uakron.edu/law\nhttps://www.abarequireddisclosures.org Report Generated on: 09-23-2026 Council Approved Since 1961\nThe Basics";
    expect(parseIdentity(t)).toMatchObject({
      officialName: "The University of Akron School of Law",
      city: "Akron",
      state: "OH",
      postalCode: "44325-2901",
      approvalYear: 1961,
      websiteUrl: "https://www.uakron.edu/law",
    });
  });
  it("handles wrapped titles and bare www websites", () => {
    const t =
      "Sandra Day O'Connor College of Law at Arizona State University - 2025 Standard 509\nInformation Report\nMail Code 9520\n111 E. Taylor Street\nPhoenix, AZ 85004-4457\n(480) 965-6181 www.law.asu.edu\nhttps://www.abarequireddisclosures.org Council Approved Since 1969";
    const id = parseIdentity(t)!;
    expect(id.officialName).toBe("Sandra Day O'Connor College of Law at Arizona State University");
    expect(id.city).toBe("Phoenix");
    expect(id.websiteUrl).toBe("https://www.law.asu.edu/");
  });
  it("parses city lines in several real formats without mistaking street suffixes for states", () => {
    expect(parseCityLine("Spokane WA 99220-3528")).toMatchObject({ city: "Spokane", state: "WA" });
    expect(parseCityLine("Coral Gables, Florida 33146")).toMatchObject({
      city: "Coral Gables",
      state: "FL",
    });
    expect(parseCityLine("2925 Campus Green Dr, Cincinnati Ohio 45221")).toMatchObject({
      city: "Cincinnati",
      state: "OH",
      streetPrefix: "2925 Campus Green Dr",
    });
    expect(parseCityLine("Washington, D.C. 20064")).toMatchObject({
      city: "Washington",
      state: "DC",
    });
    // Street and city on one line with no separating comma (real 2025 report headers).
    expect(parseCityLine("10101 S Terwilliger Blvd Portland OR 97219")).toMatchObject({
      city: "Portland",
      state: "OR",
      streetPrefix: "10101 S Terwilliger Blvd",
    });
    expect(parseCityLine("1117 Stanford NE; MSC11 6070; Albuquerque, NM 87131-0001")).toMatchObject(
      { city: "Albuquerque", state: "NM", postalCode: "87131-0001" },
    );
    expect(parseCityLine("2801 West Bancroft St MS 507 Toledo, OH 43606")).toMatchObject({
      city: "Toledo",
      state: "OH",
      streetPrefix: "2801 West Bancroft St MS 507",
    });
    expect(parseCityLine("7 Ave. Universidad Ste. 701 San Juan, PR 00924-2527")).toMatchObject({
      city: "San Juan",
      state: "PR",
    });
    // A bare street with no city stays unparsed rather than guessed.
    expect(parseCityLine("250 Joralemon Street")).toBeNull();
    expect(parseCityLine("120 Tremont Street, Boston, MA, 02108")).toMatchObject({
      city: "Boston",
      state: "MA",
    });
    expect(parseCityLine("4340 Connecticut Avenue NE")).toBeNull();
    expect(normalizeWebsite("javascript:alert(1)")).toBeNull();
  });
});

describe("ABA Council lists", () => {
  it("parses status markers from the alphabetical list", () => {
    const lines = [
      "Council-Approved Law Schools in Alphabetical Order",
      "A",
      "Akron (1961)",
      "G",
      "Golden Gate (1956) **",
      "High Point + (2026)",
      "Jacksonville (2024) +",
      "X",
      "Example (2000) *",
      "Western State (1998-2004; 2005)",
      "+ Provisionally approved",
    ];
    const e = parseAlphabeticalList(lines);
    expect(e.map((x) => [x.listName, x.status, x.approvalYear])).toEqual([
      ["Akron", "aba_approved", 1961],
      ["Golden Gate", "aba_teach_out", 1956],
      ["High Point", "aba_provisional", 2026],
      ["Jacksonville", "aba_provisional", 2024],
      ["Example", "aba_probation", 2000],
      ["Western State", "aba_approved", 2005],
    ]);
  });
  it("starts the part-time list after the navigation copy of its heading", () => {
    const nav = [
      "Council-Approved Law Schools With Approved Part-Time Programs",
      "Log In",
      "Shop ABA",
    ];
    const body = [
      "Council-Approved Law Schools With Approved Part-Time Programs",
      "A",
      ...Array.from({ length: 25 }, (_, i) => `School ${i}`),
      "Legal Education and Admissions to the Bar Section",
    ];
    const list = parsePartTimeList([...nav, ...body]);
    expect(list).toHaveLength(25);
    expect(list).not.toContain("Log In");
  });
  it("assigns list entries globally so specific names win over generic ones", () => {
    const candidates = [
      { key: 1, names: ["WASHINGTON UNIVERSITY (ST. LOUIS)"], approvalYear: 1923 },
      { key: 2, names: ["The George Washington University Law School"], approvalYear: 1923 },
      { key: 3, names: ["University of Washington School of Law"], approvalYear: 1924 },
      { key: 4, names: ["NORTH TEXAS AT DALLAS, UNIVERSITY OF"], approvalYear: null },
    ];
    const entries = [
      { name: "Washington University", approvalYear: 1923 },
      { name: "George Washington", approvalYear: 1923 },
      { name: "Washington", approvalYear: 1924 },
      { name: "UNT Dallas", approvalYear: 2017 },
    ];
    const a = assignEntries(entries, candidates);
    expect([a.get(0), a.get(1), a.get(2), a.get(3)]).toEqual([1, 2, 3, 4]);
    expect(nameTokens("Akron, University of")).toEqual(["akron"]);
  });
});

describe("joinDateLines", () => {
  const html = fs.readFileSync(
    path.join(import.meta.dirname, "../fixtures/deadlines-split-dates.html"),
    "utf8",
  );

  it("keeps a date heading with the items printed under it", () => {
    const s = sentences(joinDateLines(htmlToText(html)));
    expect(s).toContain(
      "SEPTEMBER 1 — Application for JD programs opens and is accessible via LSAC.",
    );
    expect(s).toContain("MARCH 1 — Legal Education Opportunity (LEO) Program priority deadline.");
    expect(s).toContain(
      "APRIL 1 — + General Admission priority deadline. (Applications still accepted after this date.)",
    );
    expect(s).toContain("APRIL 1 — + Financial Aid (FAFSA) priority deadline.");
  });

  it("keeps a label ending in a colon with the date on the next line", () => {
    const s = sentences(joinDateLines(htmlToText(html)));
    expect(s).toContain("Applications open: September 1");
    expect(s).toContain("Priority application date for Fall admission: March 1");
    // Not a bare date, so the line is left alone rather than guessed at.
    expect(s).toContain("Transfer and Visitor applications open:");
  });

  it("keeps a table row together when its cells were split onto lines", () => {
    const tableText = htmlToText(html.replace(/<\/t[dh]>\s*(?=<t[dh]\b)/gi, " — "));
    expect(sentences(joinDateLines(tableText))).toContain("Fall application closes: July 1");
  });

  it("reads a line break inside a paragraph as a space", () => {
    expect(
      htmlToText("<p>If you are unable to meet the April\n   30th deadline, contact us.</p>"),
    ).toBe("If you are unable to meet the April 30th deadline, contact us.");
  });

  it("leaves text without split dates unchanged", () => {
    const text = "Applications are due March 1.\nApply early.";
    expect(joinDateLines(text)).toBe(text);
  });
});
