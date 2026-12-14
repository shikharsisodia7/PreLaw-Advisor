import { describe, expect, it } from "vitest";
import { addDays, formatDateOnly } from "@/lib/deadlines";
import { dateOfTimestamp } from "@/lib/opportunities/availability";
import {
  RECORDED_CLAIM_DAYS,
  scholarshipStatus,
  statusExplanation,
  type StatusInput,
} from "@/lib/scholarships/status";
import {
  activeScholarshipFilterCount,
  parseScholarshipFilters,
  scholarshipFiltersToQuery,
  stagesFor,
} from "@/lib/scholarships/filters";
import { amountLabel, geographyLabel, renewableLabel } from "@/lib/scholarships/labels";
import { optDateOnly, savedScholarshipUpdateSchema } from "@/lib/scholarships/schemas";
import { SCHOLARSHIP_SEED } from "@/ingest/scholarships/seed";
import {
  SEED_REVIEWER,
  SEED_REVIEW_PREFIX,
  validateScholarshipSeed,
  verificationTimestamp,
  type ScholarshipSeed,
} from "@/ingest/scholarships/types";
import { excerptFound, missingExcerpts, visibleText } from "@/ingest/scholarships/page-text";
import {
  AWAITING_REVIEW,
  MIN_READABLE_TEXT,
  SCHOLARSHIP_FAILURE_FLAG,
  failureResult,
  flagFor,
  readResult,
  seedDiff,
  seedOwnsReviewState,
  seedReviewState,
  seedValues,
} from "@/ingest/jobs/scholarships";

const TODAY = "2026-12-12";

function input(over: Partial<StatusInput> = {}): StatusInput {
  return {
    availability: "unknown",
    deadlineKind: "not_published",
    deadline: null,
    opensOn: null,
    lastVerifiedOn: TODAY,
    ...over,
  };
}

describe("scholarship status is derived from dates", () => {
  it("never shows an expired fixed deadline as accepting, whatever was recorded", () => {
    const s = input({ deadlineKind: "fixed", deadline: "2026-12-11", availability: "accepting" });
    expect(scholarshipStatus(s, TODAY)).toEqual({ status: "closed", reason: "deadline_passed" });
  });

  it("treats the deadline day itself as still open", () => {
    const s = input({ deadlineKind: "fixed", deadline: TODAY, opensOn: "2026-11-01" });
    expect(scholarshipStatus(s, TODAY).status).toBe("accepting");
  });

  it("is upcoming before the published opening date", () => {
    const s = input({ deadlineKind: "fixed", deadline: "2027-03-01", opensOn: "2027-01-05" });
    expect(scholarshipStatus(s, TODAY)).toEqual({ status: "upcoming", reason: "opens_later" });
  });

  it("does not claim accepting for a future deadline with no opening date or recorded state", () => {
    const s = input({ deadlineKind: "fixed", deadline: "2027-03-01" });
    expect(scholarshipStatus(s, TODAY)).toEqual({ status: "unknown", reason: "deadline_ahead" });
  });

  it("honors a recorded closed state before the deadline", () => {
    const s = input({ deadlineKind: "fixed", deadline: "2027-03-01", availability: "closed" });
    expect(scholarshipStatus(s, TODAY).status).toBe("closed");
  });

  it("keeps discontinued scholarships discontinued", () => {
    const s = input({
      availability: "discontinued",
      deadlineKind: "fixed",
      deadline: "2027-01-01",
    });
    expect(scholarshipStatus(s, TODAY).status).toBe("discontinued");
  });

  it("trusts an undated recorded claim only while the verification is recent", () => {
    const fresh = input({ availability: "accepting", deadlineKind: "rolling" });
    expect(scholarshipStatus(fresh, TODAY).status).toBe("accepting");
    const edge = { ...fresh, lastVerifiedOn: addDays(TODAY, -RECORDED_CLAIM_DAYS) };
    expect(scholarshipStatus(edge, TODAY).status).toBe("accepting");
    const stale = { ...fresh, lastVerifiedOn: addDays(TODAY, -RECORDED_CLAIM_DAYS - 1) };
    expect(scholarshipStatus(stale, TODAY)).toEqual({ status: "unknown", reason: "stale_claim" });
    const never = { ...fresh, lastVerifiedOn: null };
    expect(scholarshipStatus(never, TODAY).status).toBe("unknown");
  });

  it("explains a passed deadline with the exact calendar day", () => {
    const s = input({ deadlineKind: "fixed", deadline: "2026-04-01" });
    const text = statusExplanation(s, scholarshipStatus(s, TODAY));
    expect(text).toContain("April 1, 2026");
  });
});

describe("date-only handling", () => {
  it("compares deadlines as strings across a month and year boundary", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    // DST change in the U.S. (2027-03-14) does not shift a date-only value.
    expect(addDays("2027-03-13", 1)).toBe("2027-03-14");
  });

  it("formats a date-only value without a time-zone shift", () => {
    expect(formatDateOnly("2027-01-01")).toContain("January 1, 2027");
  });

  it("stores a verification day as a timestamp that reads back as the same day", () => {
    for (const day of ["2026-12-12", "2027-03-14", "2027-11-07", "2027-01-01"])
      expect(dateOfTimestamp(verificationTimestamp(day))).toBe(day);
  });

  it("accepts only real calendar days for a student's own deadline", () => {
    expect(optDateOnly.safeParse("2027-02-28").success).toBe(true);
    expect(optDateOnly.safeParse("2027-02-30").success).toBe(false);
    expect(optDateOnly.safeParse("2028-02-29").success).toBe(true);
    expect(optDateOnly.safeParse("02/01/2027").success).toBe(false);
    expect(optDateOnly.parse("")).toBeNull();
  });
});

describe("filters", () => {
  it("parses a whitelist and ignores unknown values", () => {
    const f = parseScholarshipFilters({
      q: "  bar  ",
      stage: "law_student",
      state: "ny",
      stateOnly: "1",
      sponsor: "not-a-type",
      renewable: "yes",
      status: "accepting",
      within: "45",
      sort: "best",
      page: "-3",
      area: "Bad Slug!",
    });
    expect(f.q).toBe("bar");
    expect(f.stage).toBe("law_student");
    expect(f.state).toBe("NY");
    expect(f.stateOnly).toBe(true);
    expect(f.sponsor).toBeNull();
    expect(f.renewable).toBe("yes");
    expect(f.status).toBe("accepting");
    expect(f.within).toBeNull();
    expect(f.sort).toBe("deadline");
    expect(f.page).toBe(1);
    expect(f.area).toBeNull();
  });

  it("offers no 'best' sort and swaps an inverted amount range", () => {
    expect(parseScholarshipFilters({ sort: "amount" }).sort).toBe("amount");
    expect(parseScholarshipFilters({ sort: "best" }).sort).toBe("deadline");
    const f = parseScholarshipFilters({ min: "10000", max: "1000" });
    expect([f.minAmount, f.maxAmount]).toEqual([1000, 10000]);
  });

  it("drops stateOnly without a state and rejects impossible dates", () => {
    expect(parseScholarshipFilters({ stateOnly: "1" }).stateOnly).toBe(false);
    expect(parseScholarshipFilters({ before: "2027-13-01" }).before).toBeNull();
    expect(parseScholarshipFilters({ before: "2027-03-01" }).before).toBe("2027-03-01");
  });

  it("round-trips through the shareable query string", () => {
    const f = parseScholarshipFilters({
      q: "public interest",
      state: "CA",
      area: "public-interest-law",
      min: "2500",
      status: "open",
      within: "90",
      sort: "name",
      page: "2",
    });
    const again = parseScholarshipFilters(
      Object.fromEntries(new URLSearchParams(scholarshipFiltersToQuery(f))),
    );
    expect(again).toEqual(f);
    expect(activeScholarshipFilterCount(f)).toBe(6);
    expect(scholarshipFiltersToQuery(f, { page: 1 })).not.toContain("page=");
  });

  it("maps the law-student stage to every J.D. year", () => {
    expect(stagesFor("law_student")).toEqual(["1l", "2l", "3l"]);
    expect(stagesFor("prelaw")).toEqual(["prelaw"]);
  });
});

describe("labels never fill in unknowns", () => {
  it("says Not reported when no amount is stated", () => {
    expect(amountLabel({ amountText: null, amountMinUsd: null, amountMaxUsd: null })).toBe(
      "Not reported",
    );
    expect(renewableLabel(null)).toBe("Not reported");
  });

  it("names the states of a restricted scholarship", () => {
    expect(
      geographyLabel({ geographyScope: "national", geographyStates: [], geographyNote: null }),
    ).toMatch(/national/i);
    expect(
      geographyLabel({ geographyScope: "state", geographyStates: ["NY"], geographyNote: null }),
    ).toContain("New York");
  });
});

describe("saved scholarship form", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  it("parses an award amount written with $ and commas when awarded", () => {
    const v = savedScholarshipUpdateSchema.parse({
      id,
      status: "awarded",
      awardAmountUsd: "$5,000",
      awardNote: "paid to school",
    });
    expect(v.awardAmountUsd).toBe(5000);
    expect(v.awardNote).toBe("paid to school");
  });

  it("clears the award fields unless the status is awarded", () => {
    const v = savedScholarshipUpdateSchema.parse({
      id,
      status: "submitted",
      awardAmountUsd: "5000",
    });
    expect(v.awardAmountUsd).toBeNull();
  });

  it("rejects fractional or oversized amounts", () => {
    expect(
      savedScholarshipUpdateSchema.safeParse({ id, status: "awarded", awardAmountUsd: "12.50" })
        .success,
    ).toBe(false);
    expect(
      savedScholarshipUpdateSchema.safeParse({ id, status: "awarded", awardAmountUsd: "2000000" })
        .success,
    ).toBe(false);
  });
});

function seed(over: Partial<ScholarshipSeed> = {}): ScholarshipSeed {
  return {
    slug: "test-scholarship",
    name: "Test Scholarship",
    provider: "Test Bar Foundation",
    sponsorType: "bar_foundation",
    sourceUrl: "https://example.org/scholarship",
    applicationUrl: null,
    amountText: "$5,000",
    amountMinUsd: 5000,
    amountMaxUsd: 5000,
    eligibility: "Law students.",
    academicRequirements: null,
    geographyScope: "national",
    geographyStates: [],
    geographyNote: null,
    audienceStages: ["1l"],
    practiceAreas: [],
    renewable: null,
    opensOn: null,
    opensText: null,
    deadline: "2027-03-01",
    deadlineKind: "fixed",
    deadlineText: "March 1, 2027",
    deadlineCycle: "2027",
    recurrence: "annual",
    availability: "accepting",
    evidence: {
      amount: "one $5,000 scholarship",
      eligibility: "open to law students",
      deadline: "Applications are due March 1, 2027.",
    },
    fetchMethod: "crawler",
    retrievedOn: "2026-12-10",
    reviewNote: `${SEED_REVIEW_PREFIX} Read the page.`,
    ...over,
  };
}

describe("the versioned seed", () => {
  it("passes validation and has unique slugs", () => {
    expect(validateScholarshipSeed(SCHOLARSHIP_SEED)).toEqual([]);
    expect(SCHOLARSHIP_SEED.length).toBeGreaterThanOrEqual(60);
  });

  it("never uses LSAC, always quotes the page and records the reviewer", () => {
    for (const x of SCHOLARSHIP_SEED) {
      expect(x.sourceUrl).not.toMatch(/lsac\.org/i);
      expect(Object.values(x.evidence).some((v) => !!v?.trim())).toBe(true);
      expect(x.reviewNote.startsWith(SEED_REVIEW_PREFIX)).toBe(true);
    }
  });

  it("holds every record read only through a summarizing tool with weak evidence", () => {
    const held = SCHOLARSHIP_SEED.filter((x) => x.hold).map((x) => x.slug);
    // HNBA answers the crawler and a browser with a bot challenge, so WebFetch is its only read.
    expect(held).toContain("hnba-via-fund-law-student-scholarships");
    // Cobell was held for the same reason until it was read in a browser on 2026-12-14.
    const cobell = SCHOLARSHIP_SEED.find((x) => x.slug === "cobell-graduate-scholarship")!;
    expect(cobell.fetchMethod).toBe("manual");
    expect(cobell.hold).toBeUndefined();
  });

  it("rejects a dollar amount with no amount excerpt", () => {
    const bad = seed({ evidence: { eligibility: "open to law students" } });
    expect(validateScholarshipSeed([bad]).join()).toMatch(/amount excerpt/);
  });

  it("rejects a fixed deadline without a date or excerpt", () => {
    expect(validateScholarshipSeed([seed({ deadline: null })]).join()).toMatch(/needs a date/);
    const noQuote = seed({ evidence: { amount: "one $5,000 scholarship" } });
    expect(validateScholarshipSeed([noQuote]).join()).toMatch(/deadline date needs an excerpt/);
  });

  it("rejects LSAC sources, a missing reviewer label and states on a national scholarship", () => {
    const problems = validateScholarshipSeed([
      seed({ sourceUrl: "https://www.lsac.org/x", reviewNote: "read it", geographyStates: ["CA"] }),
    ]).join();
    expect(problems).toMatch(/lsac/);
    expect(problems).toMatch(/reviewNote/);
    expect(problems).toMatch(/national scholarship cannot list states/);
  });

  it("rejects an opening date after the deadline and duplicate slugs", () => {
    const p = validateScholarshipSeed([seed({ opensOn: "2027-04-01" }), seed()]).join();
    expect(p).toMatch(/opensOn is after the deadline/);
    expect(p).toMatch(/duplicate slug/);
  });
});

describe("loader bookkeeping", () => {
  it("ignores jsonb key order when diffing evidence", () => {
    const x = seed();
    const values = seedValues(x);
    const stored = {
      ...values,
      evidence: {
        deadline: x.evidence.deadline,
        eligibility: x.evidence.eligibility,
        amount: x.evidence.amount,
      },
    };
    expect(seedDiff(stored, values)).toEqual({});
    expect(Object.keys(seedDiff({ ...stored, amountMaxUsd: 6000 }, values))).toEqual([
      "amountMaxUsd",
    ]);
  });

  it("publishes nothing by default: every seed record loads as pending review", () => {
    const plain = seedReviewState(seed());
    expect(plain.verificationStatus).toBe("pending_review");
    expect(plain.reviewedBy).toBeNull();
    expect(plain.needsReviewReason).toBe(AWAITING_REVIEW);
    const held = seedReviewState(seed({ hold: "Confirm the amount." }), true);
    expect(held.verificationStatus).toBe("pending_review");
    expect(held.needsReviewReason).toBe("Confirm the amount.");
    const optIn = seedReviewState(seed(), true);
    expect(optIn.verificationStatus).toBe("verified");
    expect(optIn.reviewedBy).toBe(SEED_REVIEWER);
  });

  it("lets a person's decision win until the seed is re-researched", () => {
    const x = seed({ retrievedOn: "2026-12-10" });
    expect(seedOwnsReviewState({ lastVerifiedAt: null, reviewedBy: null }, x)).toBe(true);
    expect(
      seedOwnsReviewState(
        { lastVerifiedAt: verificationTimestamp("2026-12-10"), reviewedBy: SEED_REVIEWER },
        x,
      ),
    ).toBe(true);
    const person = "Pat Reviewer (data reviewer)";
    expect(
      seedOwnsReviewState(
        { lastVerifiedAt: new Date("2026-12-11T18:00:00Z"), reviewedBy: person },
        x,
      ),
    ).toBe(false);
    expect(
      seedOwnsReviewState(
        { lastVerifiedAt: verificationTimestamp("2026-12-01"), reviewedBy: person },
        x,
      ),
    ).toBe(true);
  });
});

describe("re-verification results", () => {
  it("maps fetch failures without treating a block as a missing page", () => {
    expect(failureResult({ code: "http_error", status: 404 })).toBe("not_found");
    expect(failureResult({ code: "http_error", status: 410 })).toBe("not_found");
    expect(failureResult({ code: "http_error", status: 403 })).toBe("blocked");
    expect(failureResult({ code: "robots_disallowed", status: null })).toBe("blocked");
    expect(failureResult({ code: "timeout", status: null })).toBe("fetch_failed");
  });

  it("flags changed and broken pages at once, and repeated failures only after the threshold", () => {
    expect(flagFor("changed", 0, ["amount"])).toMatch(/amount/);
    expect(flagFor("not_found", 1, [])).toMatch(/404/);
    expect(flagFor("blocked", SCHOLARSHIP_FAILURE_FLAG - 1, [])).toBeNull();
    expect(flagFor("blocked", SCHOLARSHIP_FAILURE_FLAG, [])).toMatch(/Check it by hand/);
    expect(flagFor("confirmed", 0, [])).toBeNull();
  });

  it("treats a near-empty page as an unreadable fetch, not a change", () => {
    expect(readResult(200, "Loading…", ["amount"]).result).toBe("fetch_failed");
    expect(readResult(202, "x".repeat(MIN_READABLE_TEXT * 2), []).result).toBe("fetch_failed");
    const page = "word ".repeat(MIN_READABLE_TEXT);
    expect(readResult(200, page, []).result).toBe("confirmed");
    expect(readResult(200, page, ["deadline"]).result).toBe("changed");
  });

  it("finds excerpts in visible text regardless of punctuation and layout", () => {
    const html = `<html><head><script>var x="$9,999";</script></head><body>
      <h2>Scholarship</h2><p>One  award of <strong>$5,000</strong>.</p>
      <ul><li>Deadline: March&nbsp;1, 2027</li></ul></body></html>`;
    const text = visibleText(html);
    expect(text).not.toContain("9,999");
    expect(excerptFound(text, "One award of $5,000")).toBe(true);
    expect(excerptFound(text, "Deadline: March 1, 2027")).toBe(true);
    expect(missingExcerpts(text, { amount: "One award of $5,000", other: "Renewable" })).toEqual([
      "other",
    ]);
  });
});
