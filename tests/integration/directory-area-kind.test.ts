import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { practiceAreas, programPracticeAreaLinks, programs } from "@/db/schema";
import { getDb, getPool } from "@/lib/db/client";
import { runTaxonomyJob } from "@/ingest/jobs/taxonomy";
import { finishRun, startRun } from "@/ingest/store";
import { searchDirectory } from "@/server/directory";
import { evidenceForSchools } from "@/server/taxonomy";
import { createSchool } from "./helpers";

/**
 * "Intellectual property" + "clinic" must mean a verified intellectual property CLINIC, not a
 * school with IP coursework (a certificate) and some unrelated clinic.
 */
async function areaId(slug: string): Promise<string> {
  const [a] = await getDb().select().from(practiceAreas).where(eq(practiceAreas.slug, slug));
  return a!.id;
}

async function program(lawSchoolId: string, kind: string, name: string, area?: string) {
  const db = getDb();
  const [p] = await db
    .insert(programs)
    .values({ lawSchoolId, kind, name, verificationStatus: "verified", status: "active" })
    .returning();
  if (area)
    await db.insert(programPracticeAreaLinks).values({
      programId: p!.id,
      lawSchoolId,
      practiceAreaId: await areaId(area),
      matchMethod: "keyword",
      verificationStatus: "verified",
      verifiedAt: new Date(),
    });
  return p!;
}

let ipClinicSchool: Awaited<ReturnType<typeof createSchool>>;
let ipCourseworkSchool: Awaited<ReturnType<typeof createSchool>>;

beforeAll(async () => {
  const t = await startRun(getDb(), "practice_areas", {}, { log: () => undefined });
  await runTaxonomyJob(t);
  await finishRun(t);
  ipClinicSchool = await createSchool();
  await program(
    ipClinicSchool.id,
    "clinic",
    "Intellectual Property Clinic",
    "intellectual-property",
  );
  ipCourseworkSchool = await createSchool();
  await program(
    ipCourseworkSchool.id,
    "certificate",
    "Certificate in Intellectual Property Law",
    "intellectual-property",
  );
  await program(ipCourseworkSchool.id, "clinic", "Immigration Clinic", "immigration-law");
});
afterAll(async () => {
  await getPool().end();
});

describe("area of law combined with a program type", () => {
  const ids = async (f: Parameters<typeof searchDirectory>[0]) => {
    const r = await searchDirectory(f, "name", 1);
    return new Set(r.rows.map((x) => x.id));
  };

  it("returns schools whose evidence for the area is a program of that type", async () => {
    const found = await ids({ area: "intellectual-property", programKind: "clinic" });
    expect(found.has(ipClinicSchool.id)).toBe(true);
    expect(found.has(ipCourseworkSchool.id)).toBe(false);
  });

  it("still returns both schools for the area alone, and both for clinics alone", async () => {
    const area = await ids({ area: "intellectual-property" });
    expect(area.has(ipClinicSchool.id) && area.has(ipCourseworkSchool.id)).toBe(true);
    const clinics = await ids({ programKind: "clinic" });
    expect(clinics.has(ipClinicSchool.id) && clinics.has(ipCourseworkSchool.id)).toBe(true);
  });

  it("shows only evidence of the chosen type under each result", async () => {
    const both = [ipClinicSchool.id, ipCourseworkSchool.id];
    const withKind = await evidenceForSchools(both, "intellectual-property", "clinic");
    expect(withKind.get(ipClinicSchool.id)?.map((e) => e.evidence_title)).toEqual([
      "Intellectual Property Clinic",
    ]);
    expect(withKind.has(ipCourseworkSchool.id)).toBe(false);
    const any = await evidenceForSchools(both, "intellectual-property");
    expect(any.get(ipCourseworkSchool.id)?.map((e) => e.relationship_type)).toEqual([
      "certificate",
    ]);
  });
});
