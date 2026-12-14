import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  enrollmentDemographics,
  facultyStatistics,
  lawSchools,
  transferStatistics,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import {
  directoryStateCounts,
  directoryUnknownExclusions,
  filtersFromParams,
  searchDirectory,
  studentBodyCoverage,
  type ExploreFilters,
} from "@/server/directory";
import { createSchool } from "./helpers";

/**
 * Full-time faculty, transfers in and the people-of-color share of J.D. students filter on each
 * school's latest verified 509 report. A school with no value is left out and counted, never
 * treated as failing the filter.
 */
const STATE = "QX"; // A code no real school uses.

type School = Awaited<ReturnType<typeof createSchool>>;
let big: School;
let small: School;
let blank: School;

const verified = "verified" as const;

async function demographics(
  s: School,
  year: number,
  poc: number,
  total: number,
  women: number | null = null,
  black: number | null = null,
) {
  await getDb()
    .insert(enrollmentDemographics)
    .values([
      {
        lawSchoolId: s.id,
        reportYear: year,
        group: "people_of_color",
        total: poc,
        verificationStatus: verified,
      },
      {
        lawSchoolId: s.id,
        reportYear: year,
        group: "total",
        total,
        women,
        verificationStatus: verified,
      },
      ...(black === null
        ? []
        : [
            {
              lawSchoolId: s.id,
              reportYear: year,
              group: "black" as const,
              total: black,
              verificationStatus: verified,
            },
          ]),
    ]);
}

beforeAll(async () => {
  big = await createSchool();
  small = await createSchool();
  blank = await createSchool();
  for (const s of [big, small, blank])
    await getDb().update(lawSchools).set({ state: STATE }).where(eq(lawSchools.id, s.id));
  await getDb()
    .insert(facultyStatistics)
    .values([
      // An older report must not be used once a newer one exists.
      { lawSchoolId: big.id, reportYear: 2024, fullTimeFaculty: 10, verificationStatus: verified },
      { lawSchoolId: big.id, reportYear: 2025, fullTimeFaculty: 80, verificationStatus: verified },
      {
        lawSchoolId: small.id,
        reportYear: 2025,
        fullTimeFaculty: 25,
        verificationStatus: verified,
      },
      // Unverified rows never count.
      {
        lawSchoolId: blank.id,
        reportYear: 2025,
        fullTimeFaculty: 50,
        verificationStatus: "unverified",
      },
    ]);
  await getDb()
    .insert(transferStatistics)
    .values([
      { lawSchoolId: big.id, reportYear: 2025, transfersIn: 30, verificationStatus: verified },
      { lawSchoolId: small.id, reportYear: 2025, transfersIn: 0, verificationStatus: verified },
    ]);
  // big: 45.0% people of color, 55.0% women, 12.0% Black.
  await demographics(big, 2025, 450, 1000, 550, 120);
  // small: an older report (30.0% people of color, 60.0% women, 10.0% Black) ...
  await demographics(small, 2024, 90, 300, 180, 30);
  // ... and the latest (20.0% people of color, 40.0% women), which has no Black row at all.
  await demographics(small, 2025, 60, 300, 120);
});

afterAll(async () => {
  await getPool().end();
});

const ids = async (f: ExploreFilters) =>
  (await searchDirectory({ states: [STATE], ...f }, "name", 1)).rows.map((r) => r.id).sort();
const excluded = async (f: ExploreFilters) =>
  (await directoryUnknownExclusions({ states: [STATE], ...f })).map((e) => [e.label, e.count]);

describe("full-time faculty filter", () => {
  it("uses the latest verified report and counts schools with no value", async () => {
    expect(await ids({ facultyMin: 50 })).toEqual([big.id]);
    expect(await ids({ facultyMax: 30 })).toEqual([small.id]);
    expect(await ids({ facultyMin: 20, facultyMax: 90 })).toEqual([big.id, small.id].sort());
    expect(await excluded({ facultyMin: 50 })).toEqual([
      ["no reported full-time faculty count", 1],
    ]);
  });
});

describe("transfers-in filter", () => {
  it("treats a reported zero as a value, and a missing report as unknown", async () => {
    expect(await ids({ transfersInMax: 0 })).toEqual([small.id]);
    expect(await ids({ transfersInMin: 10 })).toEqual([big.id]);
    expect(await excluded({ transfersInMin: 10 })).toEqual([["no reported transfers in", 1]]);
  });
});

const poc = (f: Omit<ExploreFilters, "demoGroup">): ExploreFilters => ({
  demoGroup: "people_of_color",
  ...f,
});

describe("people-of-color share filter", () => {
  it("divides the ABA's people-of-color subtotal by all J.D. students, latest report", async () => {
    expect(await ids(poc({ demoPctMin: 40 }))).toEqual([big.id]);
    expect(await ids(poc({ demoPctMax: 25 }))).toEqual([small.id]);
    expect(await ids(poc({ demoPctMin: 25, demoPctMax: 35 }))).toEqual([]);
    expect(await excluded(poc({ demoPctMin: 40 }))).toEqual([
      ["no reported J.D. enrollment figure for the chosen group (People of color)", 1],
    ]);
  });

  it("reads an older pocPctMin link the same way", async () => {
    const { filters } = filtersFromParams({ pocPctMin: "40" });
    expect(await ids(filters)).toEqual([big.id]);
  });

  it("agrees with a direct SQL count", async () => {
    const r = await getDb().execute<{ n: number }>(sql`
      select count(*)::int as n from law_schools s
      join lateral (
        select round(100.0 * p.total / nullif(a.total, 0), 1) as pct
        from enrollment_demographics p join enrollment_demographics a
          on a.law_school_id = p.law_school_id and a.report_year = p.report_year and a."group" = 'total'
        where p.law_school_id = s.id and p."group" = 'people_of_color'
        order by p.report_year desc limit 1) x on true
      where s.state = ${STATE} and x.pct >= 15`);
    const { total } = await searchDirectory(
      { states: [STATE], demoGroup: "people_of_color", demoPctMin: 15 },
      "name",
      1,
    );
    expect(total).toBe(r.rows[0]!.n);
    expect(total).toBe(2);
  });
});

describe("a chosen group's share", () => {
  it("reads women from the all-students row of the latest report", async () => {
    expect(await ids({ demoGroup: "women", demoPctMin: 50 })).toEqual([big.id]);
    // small's older report was 60% women; only the latest (40%) counts.
    expect(await ids({ demoGroup: "women", demoPctMax: 45 })).toEqual([small.id]);
    expect(await excluded({ demoGroup: "women", demoPctMin: 50 })).toEqual([
      ["no reported J.D. enrollment figure for the chosen group (Women)", 1],
    ]);
  });

  it("does not fall back to an older report when the latest has no row for the group", async () => {
    expect(await ids({ demoGroup: "black", demoPctMin: 5 })).toEqual([big.id]);
    // small had a Black row in 2024 but none in 2025: unknown, not 10%, and not 0.
    expect(await ids({ demoGroup: "black", demoPctMax: 20 })).toEqual([big.id]);
    expect(await excluded({ demoGroup: "black", demoPctMax: 20 })).toEqual([
      ["no reported J.D. enrollment figure for the chosen group (Black or African American)", 2],
    ]);
  });

  it("uses the same join for the map counts", async () => {
    const counts = await directoryStateCounts({
      states: [STATE],
      demoGroup: "women",
      demoPctMin: 30,
    });
    expect(counts).toEqual([{ state: STATE, schools: 2 }]);
  });
});

describe("report years beside the filters", () => {
  it("counts only schools whose latest verified report has a value", async () => {
    const c = await studentBodyCoverage();
    // Other test files may add schools; these three must be inside the counts.
    expect(c.faculty.schools).toBeGreaterThanOrEqual(2);
    expect(c.faculty.yearMax).toBeGreaterThanOrEqual(2025);
    expect(c.transfers.schools).toBeGreaterThanOrEqual(2);
    expect(c.demographics.schools).toBeGreaterThanOrEqual(2);
    const r = await getDb().execute<{ n: number }>(sql`
      select count(*)::int as n from (
        select distinct on (f.law_school_id) f.full_time_faculty as v
        from faculty_statistics f join law_schools s on s.id = f.law_school_id
        where s.directory_status = 'active' and f.verification_status = 'verified'
        order by f.law_school_id, f.report_year desc) x where v is not null`);
    expect(c.faculty.schools).toBe(r.rows[0]!.n);
  });
});
