import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { tuitionCosts } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { createSchool } from "./helpers";

type Row = {
  tuition_year: string | null;
  ft_resident_tuition: string | null;
  ft_resident_per_credit: string | null;
};

async function directoryRow(id: string) {
  const r = await getDb().execute<Row>(
    sql`select tuition_year, ft_resident_tuition, ft_resident_per_credit from school_directory where id = ${id}`,
  );
  return r.rows[0]!;
}

const row = (
  lawSchoolId: string,
  academicYear: string,
  basis: "annual" | "per_credit",
  tuition: number,
) => ({
  lawSchoolId,
  reportYear: Number(academicYear.slice(0, 4)),
  academicYear,
  track: "full_time" as const,
  residency: "resident" as const,
  basis,
  tuition,
  verificationStatus: "verified" as const,
});

describe("school_directory tuition", () => {
  it("never presents an older annual figure as current when the school now bills per credit", async () => {
    const s = await createSchool();
    await getDb()
      .insert(tuitionCosts)
      .values([
        row(s.id, "2017-2018", "annual", 48916),
        row(s.id, "2025-2026", "per_credit", 2260),
      ]);
    const d = await directoryRow(s.id);
    expect(d.tuition_year).toBe("2025-2026");
    expect(d.ft_resident_tuition).toBeNull();
    expect(Number(d.ft_resident_per_credit)).toBe(2260);
  });

  it("uses the latest annual figure when one exists for the latest year", async () => {
    const s = await createSchool();
    await getDb()
      .insert(tuitionCosts)
      .values([row(s.id, "2024-2025", "annual", 50000), row(s.id, "2025-2026", "annual", 52000)]);
    const d = await directoryRow(s.id);
    expect(d.tuition_year).toBe("2025-2026");
    expect(Number(d.ft_resident_tuition)).toBe(52000);
  });

  it("ignores unverified rows", async () => {
    const s = await createSchool();
    await getDb()
      .insert(tuitionCosts)
      .values([
        row(s.id, "2024-2025", "annual", 50000),
        {
          ...row(s.id, "2025-2026", "annual", 99999),
          verificationStatus: "pending_review" as const,
        },
      ]);
    const d = await directoryRow(s.id);
    expect(d.tuition_year).toBe("2024-2025");
    expect(Number(d.ft_resident_tuition)).toBe(50000);
  });
});
