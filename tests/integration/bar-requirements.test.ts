import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, isNull } from "drizzle-orm";
import { barJurisdictionFacts, barJurisdictions } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { finishRun, startRun } from "@/ingest/store";
import { runBarJurisdictionsJob } from "@/ingest/jobs/bar-jurisdictions";
import {
  BAR_REQUIREMENTS_SEED,
  runBarRequirementsJob,
  type BarRequirementsOptions,
} from "@/ingest/jobs/bar-requirements";
import { getJurisdictionFacts } from "@/server/bar";
import type { BarRequirementsSeed } from "@/lib/bar/requirements";

async function run(opts: BarRequirementsOptions = {}) {
  const ctx = await startRun(getDb(), "bar_requirements", {}, { log: () => undefined });
  const summary = await runBarRequirementsJob(ctx, opts);
  await finishRun(ctx, summary);
  return { summary, counters: ctx.counters };
}

const active = (code: string, field: string) =>
  getDb()
    .select()
    .from(barJurisdictionFacts)
    .where(
      and(eq(barJurisdictionFacts.jurisdictionCode, code), eq(barJurisdictionFacts.field, field)),
    );

describe("bar requirements loader", () => {
  let jurisdictionsWereEmpty = false;
  beforeAll(async () => {
    jurisdictionsWereEmpty = (await getDb().select().from(barJurisdictions)).length === 0;
  });
  // Leave the shared test database as other files expect it (planning.test.ts publishes the
  // jurisdictions itself and checks that it inserted all 56).
  afterAll(async () => {
    await getDb().delete(barJurisdictionFacts);
    if (jurisdictionsWereEmpty) await getDb().delete(barJurisdictions);
  });

  it("refuses to publish before the jurisdictions exist", async ({ skip }) => {
    skip(!jurisdictionsWereEmpty, "another test file already loaded the jurisdictions");
    const { summary } = await run();
    expect(summary).toMatchObject({ published: false });
    expect(summary).toHaveProperty("missingJurisdictions");
  });

  it("publishes the seed, then changes nothing on a second run", async () => {
    const ctx = await startRun(getDb(), "bar_jurisdictions", {}, { log: () => undefined });
    await finishRun(ctx, await runBarJurisdictionsJob(ctx));

    await run();
    const before = await getDb().select().from(barJurisdictionFacts);
    expect(before).toHaveLength(BAR_REQUIREMENTS_SEED.facts.length);

    const second = await run();
    expect(second.summary).toMatchObject({
      published: true,
      inserted: 0,
      updated: 0,
      superseded: 0,
      unchanged: BAR_REQUIREMENTS_SEED.facts.length,
      outsideSeed: [],
    });
    const after = await getDb().select().from(barJurisdictionFacts);
    expect(after.map((r) => [r.id, r.updatedAt.toISOString()]).sort()).toEqual(
      before.map((r) => [r.id, r.updatedAt.toISOString()]).sort(),
    );
  });

  it("stores provenance and the delegated review note on each fact", async () => {
    const [ny] = await active("NY", "admission_on_motion");
    expect(ny).toMatchObject({
      verificationStatus: "verified",
      sourceUrl: "https://reports.ncbex.org/charts/chart-14/",
      sourceOrganization: "National Conference of Bar Examiners (NCBE)",
      retrievedOn: "2026-12-12",
      value: expect.objectContaining({ offered: "yes", yearsRequired: 5, yearsWindow: 7 }),
      extraSources: [
        expect.objectContaining({ url: "https://reports.ncbex.org/charts/chart-15/" }),
      ],
    });
    expect(ny!.reviewNote).toMatch(
      /^\[Claude \(AI assistant\) - delegated review for the site owner\] Read https:\/\/reports\.ncbex\.org/,
    );
  });

  it("holds a fact that contradicts another NCBE page and never shows it", async () => {
    const [ms] = await active("MS", "nextgen_exam");
    expect(ms!.verificationStatus).toBe("pending_review");
    expect(ms!.reviewNote).toMatch(/Held for review/);
    const facts = (await getJurisdictionFacts(["MS", "AR", "ny"])).get("MS")!;
    expect(facts.facts.nextgen_exam).toBeUndefined();
    expect(facts.pending).toEqual(["nextgen_exam"]);
    expect(facts.facts.ube_transfer).toBeDefined();
  });

  it("explains absent fields instead of filling them", async () => {
    const map = await getJurisdictionFacts(["AR", "NY"]);
    expect(map.get("AR")!.facts.nextgen_exam).toBeUndefined();
    expect(map.get("AR")!.gaps.nextgen_exam).toMatch(/Chart 17/);
    expect(map.get("NY")!.facts.exam_format?.sourceUrl).toBe(
      "https://reports.ncbex.org/charts/chart-5/",
    );
  });

  it("keeps the old row when a value changes", async () => {
    const changed: BarRequirementsSeed = {
      ...BAR_REQUIREMENTS_SEED,
      facts: BAR_REQUIREMENTS_SEED.facts.map((f) =>
        f.code === "WA" && f.field === "ube_transfer"
          ? { ...f, value: { ...(f.value as object), maxAge: "3 years", maxAgeMonths: [36] } }
          : f,
      ) as BarRequirementsSeed["facts"],
    };
    const { summary } = await run({ seed: changed });
    expect(summary).toMatchObject({ inserted: 0, superseded: 1, updated: 0 });
    const rows = await active("WA", "ube_transfer");
    expect(rows).toHaveLength(2);
    const old = rows.find((r) => r.supersededAt !== null)!;
    expect(old.verificationStatus).toBe("superseded");
    expect(old.value).toMatchObject({ maxAge: "40 months" });
    const [current] = await getDb()
      .select()
      .from(barJurisdictionFacts)
      .where(
        and(
          eq(barJurisdictionFacts.jurisdictionCode, "WA"),
          eq(barJurisdictionFacts.field, "ube_transfer"),
          isNull(barJurisdictionFacts.supersededAt),
        ),
      );
    expect(current!.value).toMatchObject({ maxAge: "3 years" });

    // Back to the reviewed seed: a second supersede, still no row deleted.
    await run();
    expect(await active("WA", "ube_transfer")).toHaveLength(3);
  });

  it("writes nothing when the seed is invalid", async () => {
    const broken = {
      ...BAR_REQUIREMENTS_SEED,
      facts: [{ ...BAR_REQUIREMENTS_SEED.facts[0]!, code: "ZZ" }],
    } as BarRequirementsSeed;
    const before = (await getDb().select().from(barJurisdictionFacts)).length;
    const { summary, counters } = await run({ seed: broken });
    expect(summary).toMatchObject({ published: false });
    expect(counters.errors).toBeGreaterThan(0);
    expect(await getDb().select().from(barJurisdictionFacts)).toHaveLength(before);
  });
});
