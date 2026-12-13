import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  addDays,
  closureNotice,
  displayAvailability,
  displayDeadline,
  listingStatus,
  type AvailabilityInput,
} from "@/lib/opportunities/availability";
import {
  curatedDuplicates,
  curatedProblems,
  isNonOfficialHost,
  type CuratedFile,
} from "@/lib/opportunities/curated";
import {
  activeFilterCount,
  filtersToQuery,
  PAY_FILTER_COMPENSATION,
  parseOpportunityFilters,
} from "@/lib/opportunities/filters";
import { dedupeKey, findDuplicates, programKey, urlKey } from "@/lib/opportunities/normalize";
import {
  nextTrackedDate,
  sortTracked,
  statusCounts,
  trackedDates,
} from "@/lib/opportunities/tracking";

const TODAY = "2026-12-12";
const fresh = new Date("2026-12-10T18:00:00Z");
const stale = new Date("2026-09-01T18:00:00Z");

const base: AvailabilityInput = {
  availability: "accepting",
  deadlineKind: "fixed",
  deadline: "2027-01-15",
  lastVerifiedAt: fresh,
  verificationStatus: "verified",
  recurrence: "one_time",
  cycle: null,
};
const status = (over: Partial<AvailabilityInput>) =>
  listingStatus({ ...base, ...over }, { today: TODAY, windowDays: 30 });

describe("listing status: recurring programs vs currently accepting", () => {
  it("accepting needs a fresh verification and an open deadline", () => {
    expect(status({})).toBe("accepting");
    expect(status({ lastVerifiedAt: stale })).toBe("unconfirmed");
    expect(status({ verificationStatus: "pending_review" })).toBe("unconfirmed");
    expect(status({ deadline: TODAY })).toBe("accepting"); // the deadline day is still open
    expect(status({ deadline: "2026-12-11" })).toBe("closed");
  });

  it("a recurring program whose current cycle is not open is upcoming, never accepting", () => {
    const r = { recurrence: "recurring" as const };
    expect(status({ ...r })).toBe("accepting"); // verified open now, cycle not passed
    expect(status({ ...r, lastVerifiedAt: stale })).toBe("upcoming");
    expect(status({ ...r, deadline: "2026-12-01" })).toBe("upcoming");
    expect(status({ ...r, availability: "closed" })).toBe("upcoming");
    expect(status({ ...r, availability: "unknown", deadlineKind: "rolling", deadline: null })).toBe(
      "upcoming",
    );
    expect(status({ availability: "upcoming" })).toBe("upcoming");
    expect(status({ availability: "upcoming", lastVerifiedAt: stale })).toBe("unconfirmed");
    expect(status({ availability: "closed", recurrence: "unknown" })).toBe("closed");
  });

  it("displays recurring programs honestly", () => {
    const passed = displayAvailability(
      { ...base, recurrence: "recurring", deadline: "2026-12-01", cycle: "Spring 2027" },
      { today: TODAY },
    );
    expect(passed.kind).toBe("recurring");
    expect(passed.label).not.toMatch(/accepting/i);
    expect(passed.detail).toContain("Spring 2027");
    const unconfirmed = displayAvailability(
      { ...base, recurrence: "recurring", lastVerifiedAt: stale },
      { today: TODAY },
    );
    expect(unconfirmed.kind).toBe("recurring");
    expect(unconfirmed.label).toMatch(/Recurring program/);
    // One-time listings keep the earlier rules.
    expect(displayAvailability({ ...base, deadline: "2026-12-01" }, { today: TODAY }).kind).toBe(
      "deadline_passed",
    );
    expect(
      closureNotice({ kind: "expired", date: "2026-12-01" }, { recurring: true }).title,
    ).toMatch(/This cycle's deadline passed/);
  });

  it("a recurring date without a year is shown as no dated deadline, never invented", () => {
    expect(
      displayDeadline({
        deadlineKind: "not_published",
        deadline: null,
        deadlineText: "Fall: July 1",
      }),
    ).toBe("No dated deadline");
    expect(displayDeadline({ deadlineKind: "not_published", deadline: null })).toBe(
      "Not published",
    );
  });
});

describe("duplicate detection", () => {
  it("canonicalizes URLs: scheme, www, trailing slash, index pages, fragments and tracking params", () => {
    const k = urlKey("https://www.example.gov/jobs/intern/");
    expect(urlKey("http://example.gov/jobs/intern#apply")).toBe(k);
    expect(urlKey("https://example.gov/jobs/intern/index.html?utm_source=x&gclid=1")).toBe(k);
    // Identifying query parameters are kept, in a stable order.
    expect(urlKey("https://example.gov/job?id=7&lang=en")).toBe(
      urlKey("https://example.gov/job?lang=en&id=7"),
    );
    expect(urlKey("https://example.gov/job?id=7")).not.toBe(urlKey("https://example.gov/job?id=8"));
  });

  it("same organization + title + cycle is a duplicate; another cycle is not", () => {
    const a = { organization: "The Office", title: "Summer Intern", url: "https://x.gov/a" };
    expect(dedupeKey({ ...a, cycle: "Summer 2027" })).toBe(
      dedupeKey({
        organization: "office",
        title: "summer intern!",
        url: "http://www.x.gov/a/",
        cycle: "summer 2027",
      }),
    );
    expect(dedupeKey({ ...a, cycle: "Summer 2027" })).not.toBe(
      dedupeKey({ ...a, cycle: "Summer 2028" }),
    );
    // Without a cycle the key is unchanged from before (existing listings keep their keys).
    expect(dedupeKey(a)).toBe("office|summer intern|x.gov/a");
    expect(programKey({ ...a, cycle: "Summer 2027" })).toBe(
      programKey({ organization: "Office, Inc.", title: "Summer Intern", cycle: "summer 2027" }),
    );
    const matches = findDuplicates({ ...a, url: "https://x.gov/a?utm_campaign=z" }, [
      { dedupeKey: null, organization: "Other", title: "Other", urls: ["https://www.x.gov/a/"] },
    ]);
    expect(matches[0]?.reason).toBe("same_url");
  });
});

describe("filters", () => {
  it("pay: several values, and 'not stated' is never treated as unpaid", () => {
    const f = parseOpportunityFilters({ pay: ["paid", "stipend", "bogus"] });
    expect(f.pay).toEqual(["paid", "stipend"]);
    expect(PAY_FILTER_COMPENSATION.unpaid).toEqual(["unpaid"]);
    expect(PAY_FILTER_COMPENSATION.not_stated).toEqual(["not_published"]);
    expect(
      Object.values(PAY_FILTER_COMPENSATION)
        .flat()
        .filter((c) => c === "not_published"),
    ).toHaveLength(1);
    expect(parseOpportunityFilters({ pay: "unpaid,not_stated" }).pay).toEqual([
      "unpaid",
      "not_stated",
    ]);
  });

  it("status, legacy accepting=1, type, remote and deadline window", () => {
    expect(parseOpportunityFilters({ accepting: "1" }).status).toBe("accepting");
    expect(parseOpportunityFilters({ status: "upcoming", accepting: "1" }).status).toBe("upcoming");
    const closed = parseOpportunityFilters({ status: "closed" });
    expect(closed.includeClosed).toBe(true);
    expect(filtersToQuery(closed)).toBe("status=closed");
    expect(parseOpportunityFilters({ status: "open-ish" }).status).toBeNull();
    const f = parseOpportunityFilters({ type: "volunteer", state: "ny", remote: "1", due: "30" });
    expect(f).toMatchObject({ type: "volunteer", state: "NY", remote: true, due: "30" });
    expect(parseOpportunityFilters({ due: "45", type: "x" })).toMatchObject({
      due: null,
      type: null,
    });
    expect(activeFilterCount(f)).toBe(4);
  });

  it("every filtered view round-trips through a shareable URL", () => {
    const f = parseOpportunityFilters({
      q: "court",
      status: "accepting",
      type: "internship",
      state: "CA",
      remote: "1",
      pay: ["stipend", "not_stated"],
      year: "junior",
      undergrad: "1",
      due: "90",
      sort: "organization",
      page: "2",
    });
    const again = parseOpportunityFilters(
      Object.fromEntries(
        [...new URLSearchParams(filtersToQuery(f)).keys()].map((k) => [
          k,
          new URLSearchParams(filtersToQuery(f)).getAll(k),
        ]),
      ),
    );
    expect(again).toEqual(f);
  });
});

const validListing = {
  organization: "Office of the Attorney General",
  title: "Undergraduate Internship",
  description: "Interns help attorneys with legal research and case files during the term.",
  category: "government_internship",
  employerType: "government",
  city: "Austin",
  state: "TX",
  workMode: "in_person",
  compensation: "not_published",
  terms: ["summer"],
  commitment: "unknown",
  eligibilityText: "Open to undergraduate students.",
  classYears: [],
  undergradEligible: "yes",
  deadlineKind: "not_published",
  recurrence: "recurring",
  availability: "unknown",
  applicationUrl: "https://ag.example.gov/apply",
  sourceUrl: "https://ag.example.gov/internships",
  evidenceExcerpt: "Open to undergraduate students in any major.",
  readOn: TODAY,
  fetch: {
    httpStatus: 200,
    finalUrl: "https://ag.example.gov/internships",
    retrievedAt: "2026-12-12T10:00:00Z",
  },
  reviewNote: "Program description; no open cycle stated.",
};
const file = (
  listings: Record<string, unknown>[],
  sources = [
    {
      organization: "Office of the Attorney General",
      name: "Internships",
      url: "https://www.ag.example.gov/internships/",
      sourceType: "government",
      authorityLevel: 1,
      automatedAccess: "allowed",
      checked: "fixture",
    },
  ],
) => ({ batch: "unit-test", sources, listings });

describe("curated files", () => {
  it("accepts a valid file and matches sources by canonical URL", () => {
    expect(curatedProblems(file([validListing])).problems).toEqual([]);
  });

  it("refuses job boards, invented pay, passed deadlines and accepting recurring programs without a cycle", () => {
    const bad = (over: Record<string, unknown>) =>
      curatedProblems(file([{ ...validListing, ...over }])).problems.join("\n");
    expect(bad({ applicationUrl: "https://www.linkedin.com/jobs/view/1" })).toMatch(/job boards/);
    expect(bad({ compensation: "paid" })).toMatch(/paid or stipend needs/);
    expect(
      bad({ deadlineKind: "fixed", deadline: "2026-12-01", deadlineText: "Dec 1, 2026" }),
    ).toMatch(/passed/);
    expect(bad({ availability: "accepting" })).toMatch(/needs the open cycle/);
    expect(bad({ undergradEligible: "yes", eligibilityText: null })).toMatch(/undergraduates/);
    expect(bad({ sourceUrl: "https://elsewhere.example.org/x" })).toMatch(/no source in this file/);
    expect(isNonOfficialHost("https://jobs.lsac.org/x")).toBe(true);
    expect(isNonOfficialHost("https://www.usajobs.gov/job/1")).toBe(false);
  });

  it("finds duplicates across files by organization, title and cycle", () => {
    const l = { ...validListing, cycle: "Summer 2027", applicationUrl: null };
    expect(
      curatedDuplicates([
        l,
        { ...l, sourceUrl: "https://ag.example.gov/other" },
        { ...l, cycle: "Summer 2028" },
      ] as never),
    ).toHaveLength(1);
  });

  it("every committed curated file is valid and free of duplicates", () => {
    const dir = path.join(process.cwd(), "src/ingest/opportunities/curated");
    const all: CuratedFile["listings"] = [];
    for (const name of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      const { ok, problems } = curatedProblems(
        JSON.parse(readFileSync(path.join(dir, name), "utf8")),
      );
      expect(problems, name).toEqual([]);
      all.push(...ok!.listings);
      for (const l of ok!.listings) {
        // Accepting is a claim about today's page: it must name the cycle when recurring, and
        // a fixed deadline must not have passed when the page was read.
        if (l.deadlineKind === "fixed") expect(l.deadline! >= l.readOn, l.title).toBe(true);
        expect(isNonOfficialHost(l.sourceUrl), l.sourceUrl).toBe(false);
      }
    }
    expect(curatedDuplicates(all)).toEqual([]);
  });

  it("the civil-rights file holds civil and human rights listings with attributable review notes", () => {
    const raw = JSON.parse(
      readFileSync(
        path.join(process.cwd(), "src/ingest/opportunities/curated/2026-12-civil-rights.json"),
        "utf8",
      ),
    );
    const { ok, problems } = curatedProblems(raw);
    expect(problems).toEqual([]);
    expect(ok!.batch).toBe("2026-12-civil-rights");
    expect(ok!.listings.length).toBeGreaterThanOrEqual(10);
    for (const l of ok!.listings) {
      expect(["civil_rights", "human_rights", "public_interest"], l.title).toContain(l.category);
      expect(
        l.reviewNote.startsWith("[Claude (AI assistant) - delegated review for the site owner]"),
      ).toBe(true);
      // Pay is recorded only in the page's words.
      if (l.compensation === "paid" || l.compensation === "stipend")
        expect(l.compensationText, l.title).toBeTruthy();
    }
    // Every organization looked at but not used is recorded with a reason.
    expect(ok!.skipped.length).toBeGreaterThan(0);
    for (const s of ok!.skipped) expect(s.reason.length, s.organization).toBeGreaterThan(10);
  });
});

describe("application tracking", () => {
  const listing = {
    slug: "x",
    title: "Intern",
    organization: "Org",
    deadlineKind: "fixed" as const,
    deadline: addDays(TODAY, 10),
  };
  const row = (over: Record<string, unknown>) => ({
    id: "1",
    status: "interested" as const,
    ownDeadline: null,
    listing,
    updatedAt: new Date("2026-12-01"),
    ...over,
  });

  it("collects upcoming listing deadlines and own target dates for items still to apply to", () => {
    const dates = trackedDates([row({ ownDeadline: addDays(TODAY, 3) })] as never, TODAY);
    expect(dates.map((d) => d.kind)).toEqual(["own_deadline", "listing_deadline"]);
    expect(dates.map((d) => d.uid)).toEqual([
      "saved-opportunity-1-own",
      "saved-opportunity-1-deadline",
    ]);
    expect(trackedDates([row({ status: "applied" })] as never, TODAY)).toEqual([]);
    expect(trackedDates([row({ listing: null, ownDeadline: TODAY })] as never, TODAY)).toEqual([]);
    expect(
      trackedDates(
        [row({ listing: { ...listing, deadline: addDays(TODAY, -1) } })] as never,
        TODAY,
      ),
    ).toEqual([]);
  });

  it("sorts by nearest date, then items still to apply to, and counts statuses", () => {
    const a = row({ id: "a", listing: { ...listing, deadline: addDays(TODAY, 20) } });
    const b = row({ id: "b" });
    const c = row({ id: "c", status: "not_pursuing" });
    const d = row({ id: "d", listing: { ...listing, deadlineKind: "rolling", deadline: null } });
    expect(sortTracked([c, d, a, b] as never, TODAY).map((r: { id: string }) => r.id)).toEqual([
      "b",
      "a",
      "d",
      "c",
    ]);
    expect(nextTrackedDate(b as never, TODAY)).toBe(addDays(TODAY, 10));
    const counts = statusCounts([a, b, c] as never);
    expect(counts.interested).toBe(2);
    expect(counts.not_pursuing).toBe(1);
    expect(counts.offer).toBe(0);
  });
});
