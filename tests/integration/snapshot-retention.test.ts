import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inArray, sql } from "drizzle-orm";
import { candidateChanges, sourceSnapshots } from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import {
  ensureDataSource,
  finishRun,
  saveSnapshot,
  startRun,
  trimSnapshotArchive,
} from "@/ingest/store";
import { unpackSnapshotBytes } from "@/ingest/snapshot-bytes";
import type { FetchSuccess } from "@/ingest/http";
import { createSchool } from "./helpers";

let schoolId: string;
let sourceId: string;

beforeAll(async () => {
  schoolId = (await createSchool()).id;
  sourceId = await ensureDataSource(getDb(), {
    key: "test_snapshot_retention",
    organization: "Test",
    title: "Retention",
    homepageUrl: "https://retention.example.edu/",
    sourceType: "law_school",
    authorityLevel: 1,
    dataCategories: ["admissions"],
    retrievalMethod: "crawl",
    automatedAccess: "allowed",
    verificationFrequencyDays: 90,
  });
});
afterAll(async () => {
  await getPool().end();
});

const page = (
  path: string,
  body: string,
  contentType = "text/html; charset=utf-8",
): FetchSuccess => ({
  ok: true,
  url: `https://retention.example.edu${path}`,
  finalUrl: `https://retention.example.edu${path}`,
  status: 200,
  contentType,
  body: Buffer.from(body),
  retrievedAt: new Date(),
});

async function candidate(snapshotId: string, status: "pending" | "rejected", runId: string) {
  await getDb()
    .insert(candidateChanges)
    .values({
      runId,
      lawSchoolId: schoolId,
      entityTable: "admissions_requirements",
      entityKey: { lawSchoolId: schoolId },
      field: "notes",
      newValue: "x",
      snapshotId,
      validationPassed: true,
      status,
    });
}

describe("snapshot bytes on the hosted database", () => {
  it("stores text pages compressed and reads them back unchanged", async () => {
    const db = getDb();
    const ctx = await startRun(db, "admissions", {}, { log: () => undefined });
    const html = `<html><body>${"Apply by March 1. ".repeat(200)}${Date.now()}</body></html>`;
    const id = (await saveSnapshot(ctx, {
      dataSourceId: sourceId,
      fetched: page("/compressed", html),
      title: "compressed",
      lawSchoolId: schoolId,
    }))!;
    const [row] = await db
      .select()
      .from(sourceSnapshots)
      .where(inArray(sourceSnapshots.id, [id]));
    expect(row!.rawContent!.length).toBeLessThan(html.length / 5);
    expect(unpackSnapshotBytes(row!.rawContent!).toString("utf8")).toBe(html);
    expect(row!.byteSize).toBe(html.length);
    await finishRun(ctx, {});
  });

  it("keeps cited pages, drops uncited pages and binary files written since the run began", async () => {
    const db = getDb();
    const since = new Date(
      (await db.execute<{ t: string }>(sql`select now()::text as t`)).rows[0]!.t,
    );
    const ctx = await startRun(db, "admissions", {}, { log: () => undefined });
    const stamp = Date.now();
    const save = (path: string, body: string, type?: string) =>
      saveSnapshot(ctx, {
        dataSourceId: sourceId,
        fetched: page(path, `${body} ${stamp}`, type),
        title: path,
        lawSchoolId: schoolId,
      }) as Promise<string>;
    const pending = await save("/pending", "<p>pending</p>");
    const rejected = await save("/rejected", "<p>rejected</p>");
    const uncited = await save("/uncited", "<p>nothing found</p>");
    const pdf = await save("/report.pdf", "%PDF-1.7 binary", "application/pdf");
    // A later identical page points at the first copy instead of storing it twice.
    const original = await save("/original", "<p>same</p>");
    const duplicate = await save("/original", "<p>same</p>");
    await candidate(pending, "pending", ctx.runId);
    await candidate(rejected, "rejected", ctx.runId);
    await candidate(duplicate, "pending", ctx.runId);
    await finishRun(ctx, {});

    const trimmed = await trimSnapshotArchive(db, since);
    expect(trimmed).toBeGreaterThanOrEqual(3);

    const rows = await db
      .select({
        id: sourceSnapshots.id,
        raw: sourceSnapshots.rawContent,
        ref: sourceSnapshots.rawReference,
      })
      .from(sourceSnapshots)
      .where(inArray(sourceSnapshots.id, [pending, rejected, uncited, pdf, original, duplicate]));
    const kept = (id: string) => rows.find((r) => r.id === id)!.raw !== null;
    expect(kept(pending)).toBe(true);
    expect(kept(rejected)).toBe(false);
    expect(kept(uncited)).toBe(false);
    expect(kept(pdf)).toBe(false);
    expect(rows.find((r) => r.id === duplicate)!.ref).toBe(`snapshot:${original}`);
    expect(kept(original)).toBe(true);
    // URL, hash and size stay on every row.
    const meta = await db
      .select({ hash: sourceSnapshots.contentHash, size: sourceSnapshots.byteSize })
      .from(sourceSnapshots)
      .where(inArray(sourceSnapshots.id, [uncited, pdf]));
    expect(meta.every((m) => m.hash && m.size)).toBe(true);
  });
});
