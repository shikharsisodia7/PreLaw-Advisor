import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { schoolCoverageStates } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { currentCycle } from "@/lib/cycles";
import { buildCoverageReport } from "@/ingest/coverage";
import { createSchool, ensureTestCycle } from "./helpers";

// The page re-checks the admin role itself; here the check passes.
vi.mock("@/lib/session", () => ({
  requireAdminPage: async () => ({ id: "admin", email: "a@example.test", name: "Admin" }),
}));

let blocked: Awaited<ReturnType<typeof createSchool>>;
let cycleId: string;
const SOURCE = "https://law.example.edu/admissions/apply";

beforeAll(async () => {
  const label = currentCycle().label;
  await ensureTestCycle(label);
  const c = await getDb().query.admissionsCycles.findFirst({
    where: (t, { eq }) => eq(t.label, label),
  });
  cycleId = c!.id;
  blocked = await createSchool();
  await getDb()
    .insert(schoolCoverageStates)
    .values([
      {
        lawSchoolId: blocked.id,
        cycleId,
        dimension: "applicationDeadline",
        state: "retrieval_blocked",
        reason: "The admissions page answered 403 to the crawler; robots.txt allows it.",
        sourceUrl: SOURCE,
        determinedBy: "ingestion:admissions",
        determinedAt: new Date("2026-11-30T10:00:00Z"),
      },
      {
        // Stored as present, but no verified value is published.
        lawSchoolId: blocked.id,
        cycleId,
        dimension: "essays",
        state: "verified_present",
        reason: "Personal statement found.",
        sourceUrl: SOURCE,
        determinedBy: "Reviewer (test)",
        determinedAt: new Date("2026-11-29T10:00:00Z"),
      },
    ]);
});

describe("unresolved data drill-down", () => {
  it("carries the stored reason, source URL and determined date for each unresolved record", async () => {
    const report = await buildCoverageReport(getDb());
    const mine = report.unresolved.filter((u) => u.slug === blocked.slug);

    const deadline = mine.find((u) => u.dimension === "currentApplicationDeadline");
    expect(deadline).toMatchObject({
      state: "retrieval_blocked",
      basis: "stored",
      reason: "The admissions page answered 403 to the crawler; robots.txt allows it.",
      sourceUrl: SOURCE,
      determinedBy: "ingestion:admissions",
      determinedAt: "2026-11-30T10:00:00Z",
    });

    // A stored "present" with no published value is unresolved, and says so.
    const essays = mine.find((u) => u.dimension === "essays");
    expect(essays?.state).toBe("unresolved");
    expect(essays?.reason).toMatch(/Recorded as present by Reviewer \(test\) on 2026-11-29/);
    expect(essays?.sourceUrl).toBe(SOURCE);

    // Nothing stored: the reason says that no check has recorded a result.
    const tests = mine.find((u) => u.dimension === "testPolicy");
    expect(tests?.basis).toBe("derived");
    expect(tests?.reason).toMatch(/no check of the school's own site has recorded a result/);

    // Every unresolved record explains itself.
    expect(report.unresolved.every((u) => u.reason.length > 0)).toBe(true);
  });

  it("the admin page lists each record with why, the source and the date", async () => {
    const { default: Page } = await import("@/app/admin/health/unresolved/page");
    const html = renderToStaticMarkup(
      await Page({ searchParams: Promise.resolve({ dimension: "currentApplicationDeadline" }) }),
    );
    expect(html).toContain(blocked.name);
    expect(html).toContain("The admissions page answered 403 to the crawler");
    expect(html).toContain(`href="${SOURCE}"`);
    expect(html).toContain("2026-11-30");
    expect(html).toContain("ingestion:admissions");
    // Filtered to one category: another category's record is not listed.
    expect(html).not.toContain("Recorded as present by Reviewer");
  });
});
