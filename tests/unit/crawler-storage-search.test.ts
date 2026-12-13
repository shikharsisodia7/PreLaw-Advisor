import { describe, expect, it } from "vitest";
import {
  extractAdmissions,
  findDates,
  htmlToText,
  parseAba509DeadlineText,
} from "@/ingest/admissions/extract";
import { registrableDomain, scoreLinks } from "@/ingest/admissions/discover";
import { isPathAllowed, parseRobots, retryAfterMs } from "@/ingest/http";
import { FileValidationError, safeFileName, validateUpload } from "@/lib/storage";
import { parseSearchQuery } from "@/lib/search-parse";
import { zipSync, strToU8 } from "fflate";

describe("admissions extraction", () => {
  const page = `
    <nav>Home Admissions</nav>
    <h1>J.D. Admissions</h1>
    <p>The application fee is $75. Fee waivers are available for applicants with LSAC fee waivers.</p>
    <p>Applications must be submitted by March 1, 2027.</p>
    <p>Our binding Early Decision deadline is November 15, 2026.</p>
    <p>We accept the GRE in lieu of the LSAT.</p>
    <p>Applicants must submit two letters of recommendation, and we accept up to four letters.</p>
    <p>The personal statement should be no more than two double-spaced pages.</p>
    <p>A résumé is required. All applicants must register with the Credential Assembly Service (CAS).</p>
    <p>Priority deadline: February 1</p>`;
  const f = extractAdmissions(htmlToText(page));
  it("extracts fee, tests, letters, statement length, résumé and CAS with evidence", () => {
    expect(f.applicationFee[0]?.value).toBe(75);
    expect(f.greAccepted[0]?.value).toBe(true);
    expect(f.recommendations[0]?.value).toEqual({ required: 2, max: 4 });
    expect(f.personalStatementPages[0]?.value).toBe(2);
    expect(f.resumeRequired[0]?.value).toBe(true);
    expect(f.casRequired[0]?.value).toBe(true);
    expect(f.applicationFee[0]?.evidence).toMatch(/application fee is \$75/);
  });
  it("classifies deadlines and never invents a missing year", () => {
    const regular = f.deadlines.find((d) => d.value.kind === "regular");
    expect(regular?.value).toMatchObject({ month: 3, day: 1, year: 2027 });
    const ed = f.deadlines.find((d) => d.value.kind === "early_decision");
    expect(ed?.value).toMatchObject({ year: 2026, binding: true });
    const priority = f.deadlines.find((d) => d.value.kind === "priority");
    expect(priority?.value.year).toBeNull();
  });
  it("reads ABA-reported deadline text", () => {
    expect(parseAba509DeadlineText("03/31/2026 and 11/30/2026")).toMatchObject({
      complete: [
        { month: 3, day: 31, year: 2026 },
        { month: 11, day: 30, year: 2026 },
      ],
      partial: [],
    });
    expect(parseAba509DeadlineText("June 30").partial).toEqual([{ month: 6, day: 30 }]);
    expect(parseAba509DeadlineText("Rolling").rolling).toBe(true);
    expect(findDates("13/45/2026")).toEqual([]);
  });
  it("only follows same-site admissions links", () => {
    const html = `<a href="/admissions/jd">J.D. Admissions</a><a href="https://evil.example.com/apply">Apply now</a><a href="/llm/admissions">LL.M. admissions</a><a href="https://apply.law.example.edu/deadlines">Deadlines</a>`;
    const links = scoreLinks(html, "https://law.example.edu/").map((l) => l.url);
    expect(links).toContain("https://law.example.edu/admissions/jd");
    expect(links).toContain("https://apply.law.example.edu/deadlines");
    expect(links.join(" ")).not.toMatch(/evil|llm/);
    expect(registrableDomain("www.law.ua.edu")).toBe("ua.edu");
  });
});

describe("robots.txt", () => {
  const rules = parseRobots(
    "User-agent: *\nDisallow: /private\nAllow: /private/public\nCrawl-delay: 5\n\nUser-agent: PreLawAdvisorBot\nDisallow: /nobots",
  );
  it("uses the most specific agent group and longest match", () => {
    expect(isPathAllowed(rules, "/nobots/page")).toBe(false);
    expect(isPathAllowed(rules, "/private/x")).toBe(true); // specific group has no /private rule
    const star = parseRobots("User-agent: *\nDisallow: /private\nAllow: /private/public");
    expect(isPathAllowed(star, "/private/x")).toBe(false);
    expect(isPathAllowed(star, "/private/public/a")).toBe(true);
    expect(parseRobots("User-agent: *\nCrawl-delay: 5").crawlDelayMs).toBe(5000);
  });
  it("combines every group that applies to the agent (RFC 9309 §2.2.1)", () => {
    // Shape of a real school's file: a blanket `Disallow: /` group for `*`, named crawlers
    // allowed, then a second `*` group that allows the site. Allow and disallow of the same
    // length tie, and a tie allows.
    const twoStar = parseRobots(
      [
        "User-agent: *",
        "Disallow: /",
        "",
        "User-agent: GPTBot",
        "Allow: /",
        "",
        "User-agent: *",
        "Allow: /",
        "Disallow: /wp-admin/",
        "Crawl-delay: 2",
      ].join("\n"),
    );
    expect(isPathAllowed(twoStar, "/admissions/")).toBe(true);
    expect(isPathAllowed(twoStar, "/wp-admin/x")).toBe(false);
    expect(twoStar.crawlDelayMs).toBe(2000);
    // A single `Disallow: /` group still refuses everything.
    expect(isPathAllowed(parseRobots("User-agent: *\nDisallow: /"), "/admissions/")).toBe(false);
    // A group naming the agent replaces the `*` groups entirely.
    const named = parseRobots(
      "User-agent: *\nAllow: /\n\nUser-agent: PreLawAdvisorBot\nDisallow: /",
    );
    expect(isPathAllowed(named, "/admissions/")).toBe(false);
  });
});

describe("document validation", () => {
  const pdf = strToU8("%PDF-1.7\n1 0 obj\n");
  it("accepts real PDFs and DOCX files", () => {
    expect(validateUpload("resume.pdf", "application/pdf", pdf).ext).toBe("pdf");
    const docx = zipSync({
      "[Content_Types].xml": strToU8("<Types/>"),
      "word/document.xml": strToU8("<w:document/>"),
    });
    expect(
      validateUpload(
        "essay.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        docx,
      ).ext,
    ).toBe("docx");
  });
  it("rejects spoofed, empty, oversized and disallowed files", () => {
    expect(() =>
      validateUpload("evil.pdf", "application/pdf", strToU8("MZ\x90\x00 not a pdf")),
    ).toThrow(FileValidationError);
    expect(() => validateUpload("x.exe", "application/octet-stream", pdf)).toThrow(
      FileValidationError,
    );
    expect(() => validateUpload("x.pdf", "text/html", pdf)).toThrow(FileValidationError);
    expect(() => validateUpload("x.pdf", "application/pdf", new Uint8Array())).toThrow(
      FileValidationError,
    );
    expect(() =>
      validateUpload("big.pdf", "application/pdf", new Uint8Array(20 * 1024 * 1024).fill(0x25)),
    ).toThrow(FileValidationError);
    expect(() =>
      validateUpload(
        "x.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        zipSync({ "a.txt": strToU8("x") }),
      ),
    ).toThrow(FileValidationError);
  });
  it("sanitizes file names", () => {
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName('a"b<c>.pdf')).toBe("a_b_c_.pdf");
  });
});

describe("natural-language search → inspectable filters", () => {
  it("California part-time law schools", () => {
    const p = parseSearchQuery("California part-time law schools");
    expect(p.filters).toMatchObject({ states: ["CA"], partTime: true });
    expect(p.filters.q).toBeUndefined();
  });
  it("schools that accept GRE", () => {
    // Acceptance is the school's verified test policy, not the 509 count of GRE admits.
    const f = parseSearchQuery("schools that accept GRE").filters;
    expect(f.acceptsTest).toBe("gre");
    expect(f.greReported).toBeUndefined();
  });
  it("schools with median LSAT under 165", () => {
    expect(parseSearchQuery("schools with median LSAT under 165").filters.lsatMax).toBe(164);
    expect(parseSearchQuery("median LSAT at least 170").filters.lsatMin).toBe(170);
  });
  it("public interest clinics", () => {
    const p = parseSearchQuery("public interest clinics");
    // Recognised as an area of law plus a program type, both matched against verified data.
    expect(p.filters.area).toBe("public-interest-law");
    expect(p.filters.programKind).toBe("clinic");
    expect(p.filters.type).toBeUndefined();
  });
  it("keeps unrecognised words as plain text search", () => {
    expect(parseSearchQuery("Loyola").filters.q).toBe("loyola");
    expect(parseSearchQuery("Washington University").filters.states).toBeUndefined();
  });
});

describe("Retry-After parsing", () => {
  it("reads delta-seconds and HTTP dates, ignoring garbage", () => {
    const now = Date.parse("2026-09-23T12:00:00Z");
    expect(retryAfterMs("30", now)).toBe(30_000);
    expect(retryAfterMs("Wed, 23 Sep 2026 12:00:10 GMT", now)).toBe(10_000);
    expect(retryAfterMs("Wed, 23 Sep 2026 11:00:00 GMT", now)).toBe(0);
    expect(retryAfterMs("soon", now)).toBe(0);
    expect(retryAfterMs(null, now)).toBe(0);
  });
});

describe("admissions extraction precision (real crawled sentences)", () => {
  const ex = (html: string) => extractAdmissions(htmlToText(`<main>${html}</main>`));
  it("reads a letter range as required minimum and maximum", () => {
    const f = ex(
      "<p>Submit two to four letters of recommendation, no more than two years old, through CAS.</p>",
    );
    expect(f.recommendations[0]?.value).toEqual({ required: 2, max: 4 });
  });
  it("treats recommended-but-not-required letters as zero required", () => {
    const f = ex(
      "<p>We highly recommend (but do not require) that you submit at least one letter of recommendation.</p>",
    );
    expect(f.recommendations[0]?.value.required).toBe(0);
  });
  it("still reads a plain requirement with a maximum", () => {
    const f = ex(
      "<p>The Admissions Committee requires one letter of recommendation but will accept up to three letters of recommendation.</p>",
    );
    expect(f.recommendations[0]?.value).toEqual({ required: 1, max: 3 });
  });
  it("ignores FAQ questions, scholarship/transfer rolling text and ACT/SAT pathways", () => {
    const f = ex(
      "<p>Should I take the LSAT or GRE?</p>" +
        "<p>Initial scholarship offers are made on a rolling basis starting in early December.</p>" +
        "<p>Decisions regarding transfer applications are made on a rolling basis.</p>" +
        "<p>Applicants who scored in the 85th percentile on the ACT or SAT may be admitted without the LSAT if required coursework is complete.</p>",
    );
    expect(f.rolling).toHaveLength(0);
    expect(f.lsatRequiredOrAccepted).toHaveLength(0);
    expect(f.greAccepted).toHaveLength(0);
  });
});
