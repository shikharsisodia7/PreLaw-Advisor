import { describe, expect, it } from "vitest";
import {
  canonicalName,
  classifyPage,
  extractPrograms,
  plausibleName,
  scoreProgramLinks,
  withinSchoolSite,
} from "@/ingest/programs/extract";
import { isResolved, RESOLVED_STATES, shouldReplaceState } from "@/ingest/coverage-states";
import { resolveAbaState } from "@/ingest/coverage";
import { resolveAdmissionsState, type AdmissionsFacts } from "@/ingest/admissions/states";
import {
  locateByMarkup,
  locateByPageAddress,
  locateByStreet,
  locateFromHtml,
} from "@/ingest/aba/locate";
import { parseCouncilLinks } from "@/ingest/aba/councilList";

describe("a crawl stays on the law school's own site", () => {
  it("accepts any path when the school has its own host", () => {
    expect(withinSchoolSite("https://law.duke.edu/clinics/", "https://law.duke.edu/")).toBe(true);
    expect(withinSchoolSite("https://www.law.duke.edu/x", "https://law.duke.edu")).toBe(true);
    // A site recorded as a page owns the section of the same name, and nothing beside it.
    const villanova = "https://www.villanova.edu/university/law.html";
    expect(withinSchoolSite("https://www.villanova.edu/university/law.html", villanova)).toBe(true);
    expect(
      withinSchoolSite(
        "https://www.villanova.edu/university/law/academics/clinics.html",
        villanova,
      ),
    ).toBe(true);
    expect(withinSchoolSite("https://www.villanova.edu/university/nursing.html", villanova)).toBe(
      false,
    );
    expect(withinSchoolSite("https://www.villanova.edu/university/lawn/x.html", villanova)).toBe(
      false,
    );
  });
  it("requires the school's path when it is a section of a university site", () => {
    const base = "https://www.umt.edu/law/";
    expect(withinSchoolSite("https://www.umt.edu/law/clinics/", base)).toBe(true);
    expect(withinSchoolSite("https://umt.edu/law", base)).toBe(true);
    expect(withinSchoolSite("https://www.umt.edu/aquatics/", base)).toBe(false);
    expect(withinSchoolSite("https://www.umt.edu/lawn-care/", base)).toBe(false);
  });
  it("rejects other hosts and malformed URLs", () => {
    expect(withinSchoolSite("https://medicine.duke.edu/", "https://law.duke.edu/")).toBe(false);
    expect(withinSchoolSite("not a url", "https://law.duke.edu/")).toBe(false);
  });
  it("treats an index file as the site root", () => {
    expect(withinSchoolSite("https://law.x.edu/clinics", "https://law.x.edu/index.html")).toBe(
      true,
    );
  });
});

describe("program names", () => {
  it("reduces a label to the program's own name", () => {
    expect(canonicalName("Learn more about the Immigration Clinic")).toBe("Immigration Clinic");
    expect(canonicalName("DEATH PENALTY CLINIC")).toBe("Death Penalty Clinic");
    expect(canonicalName("Tax Clinic (Fall 2026)")).toBe("Tax Clinic");
    expect(canonicalName("Hybrid Clinic: Domestic Violence Prosecution Hybrid Clinic")).toBe(
      "Domestic Violence Prosecution Hybrid Clinic",
    );
  });
  it("accepts a title and rejects headings, headlines and navigation", () => {
    expect(plausibleName("Environmental Law Clinic")).toBe(true);
    expect(plausibleName("Clinics")).toBe(false);
    expect(plausibleName("Our Clinical Programs")).toBe(false);
    expect(plausibleName("Clinic Launches New Partnership")).toBe(false);
    expect(plausibleName("How to Apply to the Clinic")).toBe(false);
    expect(plausibleName("Law ClinicHealth Law Clinic")).toBe(false);
    expect(plausibleName("LAW 709 Immigration Clinic")).toBe(false);
  });
  it("judges a page's subject from its heading before its URL", () => {
    expect(classifyPage("https://law.x.edu/academics/", "X Law", "Clinics")).toBe("clinics");
    expect(classifyPage("https://law.x.edu/joint-degrees/", "", "")).toBe("joint_degrees");
    expect(classifyPage("https://law.x.edu/people/", "People", "People")).toBeNull();
  });
});

describe("program extraction", () => {
  const html = `<html><head><title>Clinics | X Law</title></head><body>
    <nav><a href="/clinics/tax">Tax Clinic</a></nav>
    <h1>Clinics</h1>
    <ul>
      <li><a href="/clinics/immigration">Immigration Clinic</a></li>
      <li><a href="https://other.example.org/clinic">Housing Justice Clinic</a></li>
      <li><a href="/clinics/apply">How to Apply</a></li>
      <li>Students may also pursue a JD/MBA with the business school.</li>
    </ul>
    <script>var x = "Fake Clinic";</script>
  </body></html>`;
  const { page, findings } = extractPrograms(html, "https://law.x.edu/clinics/");
  const names = findings.map((f) => f.name);

  it("reads a clinic listed on the school's page and keeps the printed text as evidence", () => {
    expect(page.topic).toBe("clinics");
    const f = findings.find((x) => x.name === "Immigration Clinic");
    expect(f).toMatchObject({
      kind: "clinic",
      url: "https://law.x.edu/clinics/immigration",
      evidence: "Immigration Clinic",
    });
  });
  it("skips a link that leaves the school's site", () => {
    expect(names).not.toContain("Housing Justice Clinic");
  });
  it("skips navigation labels and script text", () => {
    expect(names).not.toContain("How to Apply");
    expect(names).not.toContain("Fake Clinic");
  });
  it("lowers confidence for a program seen only in site navigation", () => {
    const f = findings.find((x) => x.name === "Tax Clinic");
    expect(f?.confidence).toBeLessThanOrEqual(0.6);
  });
  it("finds programs only in what the page prints", () => {
    expect(
      extractPrograms("<html><body><h1>Welcome</h1></body></html>", "https://law.x.edu/"),
    ).toMatchObject({ findings: [] });
  });
  it("follows program links on the school's site only", () => {
    const links = scoreProgramLinks(
      `<a href="/law/clinics/">Clinics</a><a href="/athletics/centers">Centers</a>
       <a href="/law/news/clinic-wins">Clinic news</a>`,
      "https://www.u.edu/law/",
      "https://www.u.edu/law/",
    ).map((l) => l.url);
    expect(links).toEqual(["https://www.u.edu/law/clinics/"]);
  });
});

describe("coverage states", () => {
  it("counts explained absence as resolved and failure as unresolved", () => {
    for (const s of RESOLVED_STATES) expect(isResolved(s)).toBe(true);
    for (const s of ["retrieval_blocked", "pending_review", "parse_failed", "stale", null, ""])
      expect(isResolved(s)).toBe(false);
  });
  it("lets the first state be written", () => {
    expect(
      shouldReplaceState(null, { state: "parse_failed", determinedBy: "ingestion:admissions" }),
    ).toBe(true);
  });
  it("never lets a crawl overwrite a reviewer's decision, except with verified data", () => {
    const reviewer = { state: "verified_not_published", determinedBy: "Reviewer Name" };
    expect(
      shouldReplaceState(reviewer, {
        state: "retrieval_blocked",
        determinedBy: "ingestion:admissions",
      }),
    ).toBe(false);
    expect(
      shouldReplaceState(reviewer, {
        state: "verified_present",
        determinedBy: "ingestion:admissions",
      }),
    ).toBe(true);
    expect(shouldReplaceState(reviewer, { state: "stale", determinedBy: "Another Reviewer" })).toBe(
      true,
    );
  });
  it("keeps a resolved state when a later crawl is blocked", () => {
    const current = { state: "verified_present", determinedBy: "ingestion:admissions" };
    const blocked = { state: "retrieval_blocked", determinedBy: "ingestion:admissions" } as const;
    expect(shouldReplaceState(current, { ...blocked, keepVerified: true })).toBe(false);
    expect(shouldReplaceState(current, blocked)).toBe(true);
  });
});

describe("ABA dataset absence is explained by the school's status, never filled in", () => {
  const base = { accreditationStatus: "aba_approved", approvalYear: 1950, hasAbaCode: true };
  it("reports present data as verified", () => {
    expect(resolveAbaState({ ...base, present: true }, 2025, 1, "a 509 report").state).toBe(
      "verified_present",
    );
  });
  it("explains a teach-out school and a school with no ABA filings", () => {
    expect(
      resolveAbaState(
        { ...base, accreditationStatus: "aba_teach_out", present: false },
        2025,
        1,
        "a 509 report",
      ).state,
    ).toBe("verified_not_applicable");
    expect(
      resolveAbaState({ ...base, hasAbaCode: false, present: false }, 2025, 1, "a 509 report")
        .state,
    ).toBe("verified_not_applicable");
  });
  it("explains data that cannot exist yet for a recently approved school", () => {
    expect(
      resolveAbaState({ ...base, approvalYear: 2024, present: false }, 2026, 3, "bar passage")
        .state,
    ).toBe("verified_not_applicable");
  });
  it("leaves an unexplained gap unresolved", () => {
    expect(resolveAbaState({ ...base, present: false }, 2025, 1, "a 509 report").state).toBe(
      "unresolved",
    );
  });
});

describe("admissions states", () => {
  const facts = (over: Partial<AdmissionsFacts>): AdmissionsFacts => ({
    accreditationStatus: "aba_approved",
    hasWebsite: true,
    verified: false,
    pending: false,
    outcome: null,
    ...over,
  });
  it("prefers verified data over everything else", () => {
    expect(
      resolveAdmissionsState(
        "applicationDeadline",
        facts({ verified: true, rollingVerified: true, outcome: "blocked" }),
      )?.state,
    ).toBe("verified_present");
  });
  it("records rolling admission as a state, not as a date", () => {
    const r = resolveAdmissionsState("applicationDeadline", facts({ rollingVerified: true }));
    expect(r?.state).toBe("verified_rolling_no_fixed_deadline");
    expect(r).not.toHaveProperty("deadlineDate");
  });
  it("applies the rolling state to the deadline only", () => {
    expect(
      resolveAdmissionsState("testPolicy", facts({ rollingVerified: true, outcome: "no_findings" }))
        ?.state,
    ).toBe("parse_failed");
  });
  it("marks a teach-out school as not applicable", () => {
    expect(
      resolveAdmissionsState("essays", facts({ accreditationStatus: "aba_teach_out" }))?.state,
    ).toBe("verified_not_applicable");
  });
  it("distinguishes pending review, blocked retrieval and unreadable pages", () => {
    expect(resolveAdmissionsState("essays", facts({ pending: true }))?.state).toBe(
      "pending_review",
    );
    expect(resolveAdmissionsState("essays", facts({ outcome: "blocked" }))?.state).toBe(
      "retrieval_blocked",
    );
    expect(resolveAdmissionsState("essays", facts({ outcome: "unreachable" }))?.state).toBe(
      "retrieval_blocked",
    );
    expect(resolveAdmissionsState("essays", facts({ outcome: "findings" }))?.state).toBe(
      "parse_failed",
    );
  });
  it("says nothing when nothing is known", () => {
    expect(resolveAdmissionsState("essays", facts({}))).toBeNull();
  });
  it("records a school with no published website", () => {
    expect(resolveAdmissionsState("essays", facts({ hasWebsite: false }))?.state).toBe(
      "verified_source_unavailable",
    );
  });
});

describe("finding a school's location on its own site", () => {
  it("reads the city after the street address the ABA printed", () => {
    const loc = locateByStreet(
      "Visit us. Brooklyn Law School 250 Joralemon Street Brooklyn, NY 11201 Phone 718",
      "250 Joralemon St.",
    );
    expect(loc).toMatchObject({ city: "Brooklyn", state: "NY", method: "anchored_street" });
  });
  it("reads a schema.org postal address", () => {
    const html = `<script type="application/ld+json">{"@type":"CollegeOrUniversity","address":
      {"@type":"PostalAddress","streetAddress":"1 Main St","addressLocality":"Springfield",
       "addressRegion":"IL","postalCode":"62701"}}</script>`;
    expect(locateByMarkup(html)).toMatchObject({
      city: "Springfield",
      state: "IL",
      postalCode: "62701",
      method: "postal_address_markup",
    });
  });
  it("ignores the accreditor's address", () => {
    const text =
      "One University Parkway High Point, NC 27268. Accredited by the American Bar Association, 321 N. Clark Street, Chicago, IL 60654.";
    expect(locateByPageAddress(text)).toMatchObject({ city: "High Point", state: "NC" });
  });
  it("refuses to choose between several cities", () => {
    expect(
      locateByPageAddress("Campus A: 1 First St, Dallas, TX 75201. Campus B: Austin, TX 78701."),
    ).toBeNull();
  });
  it("returns nothing when the page prints no address", () => {
    expect(locateFromHtml("<html><body><p>Welcome</p></body></html>", null)).toBeNull();
  });
});

describe("official websites from the ABA Council list", () => {
  const html = `
    <a href="http://www.highpoint.edu/law/">High Point (2024)</a>
    <a href="https://law.duke.edu/">Duke* (1931)</a>
    <a href="https://www.americanbar.org/groups/legal_education/">Section (2020)</a>
    <a href="https://example.edu/">About the list</a>
    <a href="javascript:void(0)">Broken (1990)</a>`;
  const links = parseCouncilLinks(html);
  it("keys each school's site by its list name and upgrades to https", () => {
    expect(links.get("High Point")).toBe("https://www.highpoint.edu/law/");
    expect(links.get("Duke")).toBe("https://law.duke.edu/");
  });
  it("skips the ABA's own links, links that are not list entries and unusable URLs", () => {
    expect(links.size).toBe(2);
  });
});
