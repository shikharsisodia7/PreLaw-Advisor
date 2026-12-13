import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  barPassageReports,
  dataSources,
  employmentOutcomes,
  employmentReports,
  sourceSnapshots,
  tuitionCosts,
} from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { latestCosts } from "@/server/costs";
import { publishedOutcomes } from "@/server/finance";
import { createSchool } from "./helpers";

type School = Awaited<ReturnType<typeof createSchool>>;
let school: School;
let empty: School;
let snapshotId: string;

beforeAll(async () => {
  school = await createSchool();
  empty = await createSchool();
  const [src] = await getDb()
    .insert(dataSources)
    .values({
      key: `test-aba-${school.id}`,
      organization: "American Bar Association",
      title: "Standard 509 disclosures",
      homepageUrl: "https://www.abarequireddisclosures.org",
    })
    .returning();
  const [snap] = await getDb()
    .insert(sourceSnapshots)
    .values({
      dataSourceId: src!.id,
      url: "https://www.abarequireddisclosures.org/example",
      title: "Fixture report",
      retrievedAt: new Date("2026-01-15T00:00:00Z"),
    })
    .returning();
  snapshotId = snap!.id;
});

afterAll(async () => {
  await getPool().end();
});

describe("per-credit rates in latestCosts", () => {
  it("returns the published full-time per-credit rates, fees and source for the latest year", async () => {
    const s = await createSchool();
    await getDb()
      .insert(tuitionCosts)
      .values(
        (["resident", "nonresident"] as const).map((residency) => ({
          lawSchoolId: s.id,
          reportYear: 2025,
          academicYear: "2025-2026",
          track: "full_time" as const,
          residency,
          basis: "per_credit" as const,
          tuition: residency === "resident" ? 459 : 1006,
          fees: 3704,
          snapshotId,
          verificationStatus: "verified" as const,
        })),
      );
    const c = (await latestCosts([s.id])).get(s.id)!;
    expect(c).toMatchObject({
      academic_year: "2025-2026",
      ft_res: null,
      ft_nr: null,
      per_credit: true,
      pc_res: "459",
      pc_nr: "1006",
      pc_res_fees: "3704",
      pc_snapshot_id: snapshotId,
      pc_report_year: 2025,
    });
  });
});

describe("published outcomes beside a scenario", () => {
  it("returns the latest employment shares and first-time bar passage with sources", async () => {
    const [old] = await getDb()
      .insert(employmentReports)
      .values({
        lawSchoolId: school.id,
        reportYear: 2024,
        graduationYear: 2023,
        totalGraduates: 100,
        verificationStatus: "verified",
      })
      .returning();
    const [latest] = await getDb()
      .insert(employmentReports)
      .values({
        lawSchoolId: school.id,
        reportYear: 2025,
        graduationYear: 2024,
        totalGraduates: 200,
        snapshotId,
        verificationStatus: "verified",
      })
      .returning();
    await getDb()
      .insert(employmentOutcomes)
      .values([
        {
          reportId: old!.id,
          dimension: "status",
          category: "bar_passage_required",
          label: "Bar",
          ftLt: 10,
        },
        {
          reportId: latest!.id,
          dimension: "status",
          category: "bar_passage_required",
          label: "Bar",
          ftLt: 150,
        },
        {
          reportId: latest!.id,
          dimension: "status",
          category: "jd_advantage",
          label: "JDA",
          ftLt: 9,
        },
      ]);
    await getDb().insert(barPassageReports).values({
      lawSchoolId: school.id,
      reportYear: 2025,
      kind: "first_time",
      graduationYear: 2024,
      passPct: 81.25,
      snapshotId,
      verificationStatus: "verified",
    });

    const o = await publishedOutcomes(school.id);
    expect(o.employment).toMatchObject({
      reportYear: 2025,
      graduationYear: 2024,
      totalGraduates: 200,
      barRequired: 150,
      barRequiredPct: 75,
      jdAdvantage: 9,
      jdAdvantagePct: 4.5,
    });
    expect(o.employment!.source?.url).toBe("https://www.abarequireddisclosures.org/example");
    expect(o.bar).toMatchObject({ reportYear: 2025, graduationYear: 2024, passPct: 81.25 });
    expect(o.bar!.source?.organization).toBe("American Bar Association");
  });

  it("returns null for what a school has not reported, never zero", async () => {
    expect(await publishedOutcomes(empty.id)).toEqual({ employment: null, bar: null });
    // A report with no graduate total gives no share.
    const s = await createSchool();
    const [r] = await getDb()
      .insert(employmentReports)
      .values({
        lawSchoolId: s.id,
        reportYear: 2025,
        graduationYear: 2024,
        verificationStatus: "verified",
      })
      .returning();
    await getDb().insert(employmentOutcomes).values({
      reportId: r!.id,
      dimension: "status",
      category: "bar_passage_required",
      label: "Bar",
      ftLt: 12,
    });
    const o = await publishedOutcomes(s.id);
    expect(o.employment).toMatchObject({
      barRequired: 12,
      barRequiredPct: null,
      jdAdvantage: null,
      jdAdvantagePct: null,
    });
    expect(o.bar).toBeNull();
  });
});
