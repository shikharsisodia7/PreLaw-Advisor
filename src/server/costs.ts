import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";

/** Latest verified full-time tuition, fees and living estimates per school. */
type CostRow = {
  law_school_id: string;
  academic_year: string | null;
  ft_res: string | null;
  ft_res_fees: string | null;
  ft_nr: string | null;
  ft_nr_fees: string | null;
  living_off: string | null;
  living_on: string | null;
};

export async function latestCosts(schoolIds: string[]) {
  if (!schoolIds.length) return new Map<string, CostRow>();
  const rows = await getDb().execute<CostRow>(sql`
    select s.id as law_school_id, t.academic_year,
      t.tuition::text as ft_res, t.fees::text as ft_res_fees, n.tuition::text as ft_nr, n.fees::text as ft_nr_fees,
      (select amount::text from cost_of_attendance_components c where c.law_school_id = s.id and c.academic_year = t.academic_year and c.component = 'living_off_campus' and c.verification_status = 'verified' limit 1) as living_off,
      (select amount::text from cost_of_attendance_components c where c.law_school_id = s.id and c.academic_year = t.academic_year and c.component = 'living_on_campus' and c.verification_status = 'verified' limit 1) as living_on
    from law_schools s
    left join lateral (select academic_year, tuition, fees from tuition_costs where law_school_id = s.id and track = 'full_time' and residency = 'resident' and basis = 'annual' and verification_status = 'verified' order by academic_year desc limit 1) t on true
    left join lateral (select tuition, fees from tuition_costs where law_school_id = s.id and track = 'full_time' and residency = 'nonresident' and basis = 'annual' and academic_year = t.academic_year and verification_status = 'verified' limit 1) n on true
    where s.id in (${sql.join(
      schoolIds.map((i) => sql`${i}::uuid`),
      sql`, `,
    )})`);
  return new Map(rows.rows.map((r) => [r.law_school_id, r]));
}
