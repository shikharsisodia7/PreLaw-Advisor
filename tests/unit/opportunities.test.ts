import { describe, expect, it } from "vitest";
import {
  addDays,
  closureNotice,
  deadlinePassed,
  displayAvailability,
  displayDeadline,
  isCheckDue,
  listingClosure,
  verifiedWithinWindow,
} from "@/lib/opportunities/availability";
import { fieldDiff } from "@/lib/opportunities/diff";
import { editDecision, revisionConflicts, revisionPatch } from "@/lib/opportunities/edit-policy";
import {
  activeFilterCount,
  filtersToQuery,
  parseOpportunityFilters,
} from "@/lib/opportunities/filters";
import {
  dedupeKey,
  findDuplicates,
  isNeverAutoFetchHost,
  isValidHttpUrl,
  normalizeOrganization,
  slugify,
  titleSimilarity,
  urlKey,
} from "@/lib/opportunities/normalize";
import { listingInputSchema, suggestionSchema } from "@/lib/opportunities/schemas";
import {
  CATEGORY_DESCRIPTIONS,
  CATEGORY_LABELS,
  OPPORTUNITY_CATEGORIES,
} from "@/lib/opportunities/labels";
import { excerptStillPresent, extractLeads } from "@/ingest/opportunities/extract";
import { fetchStatusOf, verificationResultOf } from "@/ingest/opportunities/pipeline";
import { REGISTRY_SEED } from "@/ingest/opportunities/registry-seed";

const TODAY = "2026-12-05";
const base = {
  availability: "accepting" as const,
  deadlineKind: "fixed" as const,
  deadline: "2027-01-15",
  lastVerifiedAt: new Date("2026-12-01T18:00:00Z"),
  verificationStatus: "verified",
};

describe("normalization and dedupe keys", () => {
  it("normalizes organizations, titles and URLs", () => {
    expect(normalizeOrganization("The Legal Aid Society, Inc.")).toBe("legal aid society");
    expect(urlKey("https://WWW.Example.org/Jobs/Intern/?utm=1#x")).toBe("example.org/jobs/intern");
    expect(urlKey("https://example.org/jobs/index.html")).toBe("example.org/jobs");
    expect(
      dedupeKey({ organization: "ACLU", title: "Summer  Intern!", url: "https://www.aclu.org/a/" }),
    ).toBe(dedupeKey({ organization: "aclu", title: "summer intern", url: "http://aclu.org/a" }));
  });

  it("rejects non-http and malformed URLs", () => {
    for (const bad of [
      "javascript:alert(1)",
      "ftp://example.org/x",
      "example.org",
      "https://",
      "https://user:pw@example.org/",
      "https://localhost/x",
      "https://exa mple.org",
      "",
    ])
      expect(isValidHttpUrl(bad), bad).toBe(false);
    expect(isValidHttpUrl("https://www.supremecourt.gov/jobs/")).toBe(true);
  });

  it("finds duplicates by key, by URL and by similar title, strongest first", () => {
    const existing = [
      {
        id: "a",
        dedupeKey: "x",
        organization: "Org",
        title: "Other",
        urls: ["https://org.example/apply"],
      },
      {
        id: "b",
        dedupeKey: dedupeKey({
          organization: "Org",
          title: "Summer Legal Intern",
          url: "https://org.example/s",
        }),
        organization: "Org",
        title: "Summer Legal Intern",
        urls: [],
      },
      {
        id: "c",
        dedupeKey: "y",
        organization: "The Org",
        title: "Legal Intern Summer 2027",
        urls: [],
      },
    ];
    const m = findDuplicates(
      { organization: "Org", title: "Summer Legal Intern", url: "https://org.example/s/" },
      existing,
    );
    expect(m.map((x) => [x.item.id, x.reason])).toEqual([
      ["b", "same_key"],
      ["c", "similar_title"],
    ]);
    const byUrl = findDuplicates(
      { organization: "Someone", title: "Unrelated", url: "https://www.org.example/apply/" },
      existing,
    );
    expect(byUrl).toEqual([{ item: existing[0], reason: "same_url" }]);
    expect(
      titleSimilarity("Undergraduate Internship", "Spring Undergraduate Internship"),
    ).toBeGreaterThan(0.4);
  });

  it("slugs and the LSAC never-fetch rule", () => {
    expect(slugify("U.S. House", "College Internships")).toBe("u-s-house-college-internships");
    expect(isNeverAutoFetchHost("https://www.lsac.org/x")).toBe(true);
    expect(isNeverAutoFetchHost("https://members.lsac.org/x")).toBe(true);
    expect(isNeverAutoFetchHost("https://notlsac.org/x")).toBe(false);
  });
});

describe("availability honesty rules", () => {
  it("shows accepting only when verified within the window", () => {
    expect(displayAvailability(base, { today: TODAY, windowDays: 30 }).kind).toBe("accepting");
    const stale = displayAvailability(base, { today: "2027-01-10", windowDays: 30 });
    expect(stale.kind).toBe("check_official");
    expect(stale.label).toMatch(/^Last verified December 1, 2026 — check the official page$/);
    expect(
      displayAvailability({ ...base, verificationStatus: "pending_review" }, { today: TODAY }).kind,
    ).toBe("check_official");
  });

  it("a passed fixed deadline is never accepting", () => {
    const d = displayAvailability({ ...base, deadline: "2026-12-04" }, { today: TODAY });
    expect(d.kind).toBe("deadline_passed");
    expect(d.label).toBe("Deadline passed");
    expect(deadlinePassed({ deadlineKind: "fixed", deadline: TODAY }, TODAY)).toBe(false);
    expect(deadlinePassed({ deadlineKind: "rolling", deadline: null }, TODAY)).toBe(false);
  });

  it("unverified listings send readers to the official page", () => {
    const d = displayAvailability(
      {
        ...base,
        availability: "unknown",
        lastVerifiedAt: null,
        verificationStatus: "pending_review",
      },
      { today: TODAY },
    );
    expect(d.kind).toBe("not_verified");
    expect(d.label).toBe("Not verified — check the official page");
  });

  it("deadlines render date-only, rolling or not published", () => {
    expect(displayDeadline({ deadlineKind: "fixed", deadline: "2027-03-01" })).toBe(
      "March 1, 2027",
    );
    expect(displayDeadline({ deadlineKind: "rolling", deadline: null })).toBe("Rolling");
    expect(displayDeadline({ deadlineKind: "not_published", deadline: null })).toBe(
      "Not published",
    );
  });

  it("date arithmetic stays on calendar dates", () => {
    expect(addDays("2026-12-25", 10)).toBe("2027-01-04");
    expect(isCheckDue("2026-12-05", TODAY)).toBe(true);
    expect(isCheckDue("2026-12-06", TODAY)).toBe(false);
    expect(isCheckDue(null, TODAY)).toBe(true);
    expect(verifiedWithinWindow(base, TODAY, 3)).toBe(false);
    expect(verifiedWithinWindow(base, TODAY, 4)).toBe(true);
  });
});

describe("filters", () => {
  it("whitelists every GET parameter", () => {
    const f = parseOpportunityFilters({
      q: " court ",
      state: "ca",
      mode: "remote",
      pay: "paid",
      category: "judicial_internship",
      area: "criminal-law",
      employer: "court",
      undergrad: "1",
      year: "junior",
      majorReq: "none",
      expReq: "has",
      before: "2027-02-01",
      accepting: "1",
      term: "summer",
      commitment: "part_time",
      page: "2",
    });
    expect(f).toMatchObject({ q: "court", state: "CA", mode: "remote", pay: ["paid"], page: 2 });
    expect(f.status).toBe("accepting");
    expect(activeFilterCount(f)).toBe(15);
    const junk = parseOpportunityFilters({
      state: "ZZ",
      mode: "unknown",
      category: "'; drop table",
      area: "Bad Slug!",
      before: "02/01/2027",
      page: "-3",
      commitment: "varies",
    });
    expect(activeFilterCount(junk)).toBe(0);
    expect(junk.page).toBe(1);
    expect(filtersToQuery(f, { page: 3 })).toContain("page=3");
  });
});

describe("listing validation", () => {
  const valid = {
    organization: "Org",
    title: "Intern",
    description: "Read on the official page.",
    category: "court_internship",
    employerType: "court",
    workMode: "in_person",
    compensation: "unpaid",
    terms: ["summer"],
    commitment: "part_time",
    classYears: [],
    undergradEligible: "yes",
    deadlineKind: "fixed",
    deadline: "2027-01-01",
    applicationUrl: "https://org.example/apply",
    sourceUrl: "https://org.example/program",
    sourceAuthority: "1",
    availability: "unknown",
    practiceAreaIds: [],
  };
  it("accepts a complete listing", () => {
    expect(listingInputSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects invalid URLs, a fixed deadline without a date, and bad dates", () => {
    expect(
      listingInputSchema.safeParse({ ...valid, sourceUrl: "javascript:alert(1)" }).success,
    ).toBe(false);
    expect(
      listingInputSchema.safeParse({ ...valid, applicationUrl: "org.example/apply" }).success,
    ).toBe(false);
    expect(listingInputSchema.safeParse({ ...valid, deadline: "" }).success).toBe(false);
    expect(listingInputSchema.safeParse({ ...valid, deadline: "1/1/2027" }).success).toBe(false);
    expect(
      listingInputSchema.safeParse({ ...valid, deadlineKind: "rolling", deadline: "2027-01-01" })
        .success,
    ).toBe(false);
    expect(listingInputSchema.safeParse({ ...valid, sourceAuthority: "9" }).success).toBe(false);
    expect(suggestionSchema.safeParse({ url: "mailto:x@y.z" }).success).toBe(false);
  });
});

describe("diffs, labels and the registry seed", () => {
  it("diffs only changed fields", () => {
    expect(fieldDiff({ a: 1, b: ["x", "y"], c: null }, { a: 1, b: ["y", "x"], c: "" })).toEqual({});
    expect(fieldDiff({ a: 1 }, { a: 2 })).toEqual({ a: { from: 1, to: 2 } });
  });

  it("labels and describes every category", () => {
    for (const c of OPPORTUNITY_CATEGORIES) {
      expect(CATEGORY_LABELS[c]).toBeTruthy();
      expect(CATEGORY_DESCRIPTIONS[c]).toBeTruthy();
    }
  });

  it("seeds sources only, with LSAC manual-only and every URL official http(s)", () => {
    const urls = new Set<string>();
    for (const s of REGISTRY_SEED) {
      expect(isValidHttpUrl(s.url)).toBe(true);
      expect(urls.has(s.url)).toBe(false);
      urls.add(s.url);
      expect(s.authorityLevel).toBeGreaterThanOrEqual(1);
      expect(s.authorityLevel).toBeLessThanOrEqual(8);
      expect(s.checked).toMatch(/^\d{4}-\d{2}-\d{2}: /);
      if (isNeverAutoFetchHost(s.url)) expect(s.automatedAccess).toBe("disallowed");
    }
    expect(REGISTRY_SEED.some((s) => isNeverAutoFetchHost(s.url))).toBe(true);
  });
});

describe("lead extraction and fetch classification", () => {
  const html = `<html><head><title>Careers</title><script>alert(1)</script></head><body>
    <nav><a href="/privacy">Privacy policy</a></nav>
    <ul>
      <li><a href="/jobs/undergraduate-internship">Undergraduate Internship Program</a> for college students.</li>
      <li><a href="https://job-boards.greenhouse.io/org/jobs/1"><span>Spring 2027 Legal Intern</span><span>Remote</span></a></li>
      <li><a href="https://es.org.example/jobs/undergraduate-internship">Español</a></li>
      <li><a href="/county-clerk/birth-certificates">Birth Certificates</a></li>
      <li><a href="https://elsewhere.example/intern">Partner internship</a></li>
      <li><a href="javascript:void(0)">Internship form</a></li>
      <li><a href="/jobs/undergraduate-internship#apply">Undergraduate Internship Program</a></li>
      <li><a href="/about">About the office</a></li>
    </ul></body></html>`;
  it("keeps same-site and application-host program links only", () => {
    const leads = extractLeads(html, "https://www.org.example/careers");
    expect(leads.map((l) => l.url)).toEqual([
      "https://www.org.example/jobs/undergraduate-internship",
      "https://job-boards.greenhouse.io/org/jobs/1",
    ]);
    expect(leads[0]!.context).toContain("college students");
    expect(leads[1]!.title).toBe("Spring 2027 Legal Intern Remote");
  });
  it("checks evidence excerpts and classifies failures", () => {
    expect(excerptStillPresent(html, "for COLLEGE students")).toBe(true);
    expect(excerptStillPresent(html, "applications close March 1")).toBe(false);
    const f = (code: string, status: number | null) =>
      ({ ok: false, url: "u", status, code, message: "" }) as Parameters<typeof fetchStatusOf>[0];
    expect(fetchStatusOf(f("robots_disallowed", null))).toBe("blocked_robots");
    expect(fetchStatusOf(f("http_error", 404))).toBe("not_found");
    expect(verificationResultOf(f("http_error", 403))).toBe("blocked");
    expect(verificationResultOf(f("timeout", null))).toBe("fetch_failed");
  });
});

describe("closed and expired listings", () => {
  const open = { availability: "accepting" as const, deadlineKind: "fixed" as const };
  it("a fixed deadline before today is expired; today itself is still open (date-only)", () => {
    expect(listingClosure({ ...open, deadline: "2026-12-04" }, TODAY)).toEqual({
      kind: "expired",
      date: "2026-12-04",
    });
    expect(listingClosure({ ...open, deadline: TODAY }, TODAY)).toBeNull();
    expect(listingClosure({ ...open, deadline: "2027-01-15" }, TODAY)).toBeNull();
  });
  it("rolling and unpublished deadlines never expire", () => {
    expect(
      listingClosure({ availability: "unknown", deadlineKind: "rolling", deadline: null }, TODAY),
    ).toBeNull();
    expect(
      listingClosure(
        { availability: "upcoming", deadlineKind: "not_published", deadline: null },
        TODAY,
      ),
    ).toBeNull();
  });
  it("a listing recorded closed is closed, with the date it was recorded when known", () => {
    expect(
      listingClosure(
        {
          availability: "closed",
          deadlineKind: "rolling",
          deadline: null,
          closedRecordedAt: "2026-12-01T20:00:00Z",
        },
        TODAY,
        "America/Los_Angeles",
      ),
    ).toEqual({ kind: "closed", date: "2026-12-01" });
    expect(
      listingClosure({ availability: "closed", deadlineKind: "rolling", deadline: null }, TODAY),
    ).toEqual({ kind: "closed", date: null });
  });
  it("a passed deadline wins over closed, matching displayAvailability", () => {
    const c = listingClosure(
      { availability: "closed", deadlineKind: "fixed", deadline: "2026-11-30" },
      TODAY,
    );
    expect(c).toEqual({ kind: "expired", date: "2026-11-30" });
  });
  it("notices carry the date without shifting it through UTC", () => {
    expect(closureNotice({ kind: "expired", date: "2026-12-01" }).title).toBe(
      "Deadline passed on December 1, 2026",
    );
    expect(closureNotice({ kind: "closed", date: "2026-12-01" }).title).toBe(
      "Closed — recorded on December 1, 2026",
    );
    expect(closureNotice({ kind: "closed", date: null }).title).toBe("Closed");
  });
  it("the include-closed filter is opt-in and round-trips", () => {
    expect(parseOpportunityFilters({}).includeClosed).toBe(false);
    expect(parseOpportunityFilters({ closed: "yes" }).includeClosed).toBe(false);
    const f = parseOpportunityFilters({ closed: "1" });
    expect(f.includeClosed).toBe(true);
    expect(activeFilterCount(f)).toBe(1);
    expect(filtersToQuery(f)).toBe("closed=1");
    expect(filtersToQuery(parseOpportunityFilters({}))).toBe("");
  });
});

describe("edit policy", () => {
  it("only a reviewer's edit to a published listing needs approval", () => {
    expect(editDecision({ isAdmin: true, publicationStatus: "published" })).toBe("apply");
    expect(editDecision({ isAdmin: false, publicationStatus: "published" })).toBe("propose");
    for (const s of ["draft", "in_review", "unpublished", "rejected", "archived"])
      expect(editDecision({ isAdmin: false, publicationStatus: s })).toBe("apply");
  });
  it("detects fields that changed on the live listing after the edit was proposed", () => {
    const diff = {
      title: { from: "Old", to: "New" },
      terms: { from: ["fall", "summer"], to: ["summer"] },
    };
    expect(revisionConflicts(diff, { title: "Old", terms: ["summer", "fall"] })).toEqual([]);
    expect(revisionConflicts(diff, { title: "Changed", terms: ["fall", "summer"] })).toEqual([
      "title",
    ]);
    // "" and null are the same "no value".
    expect(revisionConflicts({ city: { from: null, to: "Sacramento" } }, { city: "" })).toEqual([]);
  });
  it("applies only the fields the reviewer changed", () => {
    expect(
      revisionPatch(
        { title: { from: "Old", to: "New" }, compensationText: { from: "$5", to: null } },
        { title: "New", organization: "Org", compensationText: null },
      ),
    ).toEqual({ title: "New", compensationText: null });
  });
});
