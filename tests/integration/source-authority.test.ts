import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { admissionsStatistics, candidateChanges, dataSources } from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { applyRecord, ensureDataSource, finishRun, saveSnapshot, startRun } from "@/ingest/store";
import { lsatChecks } from "@/ingest/validate";
import { createSchool } from "./helpers";

let schoolId: string;
afterAll(async () => {
  await getPool().end();
});
beforeAll(async () => {
  schoolId = (await createSchool()).id;
});

const fetched = (url: string, body: string) => ({
  ok: true as const,
  url,
  finalUrl: url,
  status: 200,
  contentType: "text/plain",
  body: Buffer.from(body),
  retrievedAt: new Date(),
});

describe("source registry and evidence hierarchy", () => {
  it("stores registry metadata on data sources", async () => {
    const db = getDb();
    const id = await ensureDataSource(db, {
      key: "test_registry_official",
      organization: "Test",
      title: "Official",
      homepageUrl: "https://example.edu/",
      sourceType: "law_school",
      authorityLevel: 1,
      dataCategories: ["admissions"],
      retrievalMethod: "crawl",
      automatedAccess: "allowed",
      verificationFrequencyDays: 90,
    });
    const [row] = await db.select().from(dataSources).where(eq(dataSources.id, id));
    expect(row).toMatchObject({
      sourceType: "law_school",
      authorityLevel: 1,
      dataCategories: ["admissions"],
      retrievalMethod: "crawl",
      automatedAccess: "allowed",
      verificationFrequencyDays: 90,
    });
  });

  it("rejects an out-of-range authority level at the database", async () => {
    await expect(
      ensureDataSource(getDb(), {
        key: "test_registry_bad",
        organization: "Test",
        title: "Bad",
        homepageUrl: "https://example.org/",
        authorityLevel: 9,
      }),
    ).rejects.toThrow();
  });

  it("sends a lower-authority change to review and lets a higher-authority one apply", async () => {
    const db = getDb();
    const official = await ensureDataSource(db, {
      key: "test_auth_official",
      organization: "School",
      title: "Official page",
      homepageUrl: "https://law.example.edu/",
      authorityLevel: 1,
    });
    const secondary = await ensureDataSource(db, {
      key: "test_auth_secondary",
      organization: "Blog",
      title: "Secondary",
      homepageUrl: "https://blog.example.com/",
      authorityLevel: 8,
    });
    const ctx = await startRun(db, "aba509", {}, { log: () => undefined });
    const snapOfficial = (await saveSnapshot(ctx, {
      dataSourceId: official,
      fetched: fetched("https://law.example.edu/a", "official-1"),
      title: "Official",
    }))!;
    const snapSecondary = (await saveSnapshot(ctx, {
      dataSourceId: secondary,
      fetched: fetched("https://blog.example.com/a", "secondary-1"),
      title: "Secondary",
    }))!;
    const key = { lawSchoolId: schoolId, reportYear: 2024, cohort: "all" };
    const base = {
      table: admissionsStatistics,
      tableName: "admissions_statistics",
      key,
      lawSchoolId: schoolId,
    };
    const v = (lsat50: number) => ({ lsat25: 150, lsat50, lsat75: 158 });
    const first = await applyRecord(ctx, {
      ...base,
      snapshotId: snapOfficial,
      values: v(154),
      checks: lsatChecks(150, 154, 158),
    });
    expect(first.action).toBe("inserted");

    const lower = await applyRecord(ctx, {
      ...base,
      snapshotId: snapSecondary,
      values: v(156),
      checks: lsatChecks(150, 156, 158),
    });
    expect(lower.action).toBe("pending");
    const [still] = await db
      .select()
      .from(admissionsStatistics)
      .where(eq(admissionsStatistics.id, first.id!));
    expect(still!.lsat50).toBe(154);
    const [cand] = await db
      .select()
      .from(candidateChanges)
      .where(
        and(
          eq(candidateChanges.lawSchoolId, schoolId),
          eq(candidateChanges.field, "lsat50"),
          eq(candidateChanges.status, "pending"),
        ),
      );
    expect(cand!.validationErrors).toContain(
      "source has lower authority than the current value's source",
    );

    // Equal authority (a new official snapshot) still applies normally.
    const snapOfficial2 = (await saveSnapshot(ctx, {
      dataSourceId: official,
      fetched: fetched("https://law.example.edu/a", "official-2"),
      title: "Official",
    }))!;
    const same = await applyRecord(ctx, {
      ...base,
      snapshotId: snapOfficial2,
      values: v(155),
      checks: lsatChecks(150, 155, 158),
    });
    expect(same.action).toBe("updated");
    await finishRun(ctx, {});
  });
});
