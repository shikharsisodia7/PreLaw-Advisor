import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  admissionsCycles,
  admissionsStatistics,
  applicationDeadlines,
  lawSchools,
  schoolCoverageStates,
  testPolicies,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import {
  directoryUnknownExclusions,
  searchDirectory,
  type ExploreFilters,
} from "@/server/directory";
import { createSchool, ensureTestCycle } from "./helpers";

/**
 * The directory must never treat "nothing reported" as a failed filter without saying so, and a
 * text search must list name matches before schools that only share a place name.
 */
const STATE = "QQ"; // A code no real school uses, so other fixtures cannot leak into counts.

type School = Awaited<ReturnType<typeof createSchool>>;
let high: School;
let low: School;
let unreported: School;
let cycleId: string;

async function place(s: School, name: string, searchText: string) {
  await getDb()
    .update(lawSchools)
    .set({ state: STATE, name, searchText })
    .where(eq(lawSchools.id, s.id));
}

async function lsat(s: School, median: number) {
  await getDb().insert(admissionsStatistics).values({
    lawSchoolId: s.id,
    reportYear: 2025,
    cohort: "all",
    lsat50: median,
    verificationStatus: "verified",
  });
}

beforeAll(async () => {
  const label = currentCycle().label;
  await ensureTestCycle(label);
  const [c] = await getDb()
    .select()
    .from(admissionsCycles)
    .where(eq(admissionsCycles.label, label));
  cycleId = c!.id;

  high = await createSchool();
  low = await createSchool();
  unreported = await createSchool();
  // Alphabetical order puts "Aardvark" first; relevance for "zephyr" must not.
  await place(high, "Aardvark Law School", "Aardvark Law School Zephyr QQ");
  await place(low, "Zephyr College of Law", "Zephyr College of Law Harbor QQ");
  await place(unreported, "Middle Law School", "Middle Law School Harbor QQ");
  await lsat(high, 170);
  await lsat(low, 150);

  // Test policy: high accepts the GRE; low has a verified LSAT-only row (GRE unknown);
  // unreported has a verified "does not accept the GRE".
  await getDb()
    .insert(testPolicies)
    .values([
      {
        lawSchoolId: high.id,
        cycleId,
        test: "gre",
        accepted: true,
        verificationStatus: "verified",
      },
      {
        lawSchoolId: low.id,
        cycleId,
        test: "lsat",
        accepted: true,
        verificationStatus: "verified",
      },
      {
        lawSchoolId: unreported.id,
        cycleId,
        test: "gre",
        accepted: false,
        verificationStatus: "verified",
      },
    ]);

  // Deadlines: high has a late regular deadline, low admits on a rolling basis.
  const entry = Number(label.slice(5));
  await getDb()
    .insert(applicationDeadlines)
    .values({
      lawSchoolId: high.id,
      cycleId,
      kind: "regular",
      label: "Regular deadline",
      deadlineDate: `${entry}-04-15`,
      verificationStatus: "verified",
    });
  await getDb().insert(schoolCoverageStates).values({
    lawSchoolId: low.id,
    cycleId,
    dimension: "applicationDeadline",
    state: "verified_rolling_no_fixed_deadline",
    reason: "Fixture: rolling admission.",
    determinedBy: "test",
  });
});

afterAll(async () => {
  await getPool().end();
});

const ids = async (f: ExploreFilters, sort: Parameters<typeof searchDirectory>[1] = "name") =>
  (await searchDirectory({ states: [STATE], ...f }, sort, 1)).rows.map((r) => r.id);

describe("unknown values are reported, not hidden", () => {
  it("excludes a school with no median LSAT from an LSAT filter and counts it", async () => {
    expect(await ids({ lsatMin: 160 })).toEqual([high.id]);
    const excluded = await directoryUnknownExclusions({ states: [STATE], lsatMin: 160 });
    expect(excluded).toEqual([expect.objectContaining({ keys: ["lsatMin", "lsatMax"], count: 1 })]);
  });

  it("counts unknowns against the other filters in force", async () => {
    // With a text filter that only "unreported" and "low" match, one school has no LSAT.
    const excluded = await directoryUnknownExclusions({
      states: [STATE],
      q: "harbor",
      lsatMax: 160,
    });
    expect(excluded.find((e) => e.keys.includes("lsatMax"))?.count).toBe(1);
    // A filter with no unknowns among the matches reports nothing.
    expect(await directoryUnknownExclusions({ states: [STATE] })).toEqual([]);
  });

  it("matches the GRE only on a verified policy, and counts schools whose GRE policy is unknown", async () => {
    expect(await ids({ acceptsTest: "gre" })).toEqual([high.id]);
    const excluded = await directoryUnknownExclusions({ states: [STATE], acceptsTest: "gre" });
    // "low" has a verified LSAT policy but nothing on the GRE: unknown, not a refusal.
    // "unreported" says no to the GRE: a known answer, not counted.
    expect(excluded).toEqual([expect.objectContaining({ keys: ["acceptsTest"], count: 1 })]);
  });

  it("filters by a date-only deadline and names rolling-admission schools among the unknowns", async () => {
    const entry = Number(currentCycle().label.slice(5));
    expect(await ids({ deadlineFrom: `${entry}-04-15` })).toEqual([high.id]);
    expect(await ids({ deadlineFrom: `${entry}-04-16` })).toEqual([]);
    const excluded = await directoryUnknownExclusions({
      states: [STATE],
      deadlineFrom: `${entry}-03-01`,
    });
    expect(excluded).toEqual([
      expect.objectContaining({
        keys: ["deadlineFrom"],
        count: 2,
        detail: expect.objectContaining({ count: 1 }),
      }),
    ]);
  });

  it("finds rolling admission from the coverage state", async () => {
    expect(await ids({ rolling: true })).toEqual([low.id]);
  });
});

describe("text search relevance", () => {
  it("lists a school named for the words before one that only shares a place name", async () => {
    expect(await ids({ q: "zephyr" }, "name")).toEqual([high.id, low.id]);
    expect(await ids({ q: "zephyr" }, "relevance")).toEqual([low.id, high.id]);
  });
});
