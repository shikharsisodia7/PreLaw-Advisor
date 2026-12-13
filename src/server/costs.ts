import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";

/**
 * Latest verified full-time tuition, fees and living estimates per school. The year is the latest
 * academic year with ANY verified full-time tuition row, so a school that moved to per-credit
 * billing is not shown with an old annual figure; its annual columns are then null and
 * `per_credit` says why.
 */
type CostRow = {
  law_school_id: string;
  institution_type: "public" | "private" | null;
  academic_year: string | null;
  ft_res: string | null;
  ft_res_fees: string | null;
  ft_nr: string | null;
  ft_nr_fees: string | null;
  /** The latest year has a full-time per-credit rate. */
  per_credit: boolean;
  living_off: string | null;
  living_on: string | null;
};

export async function latestCosts(schoolIds: string[]) {
  if (!schoolIds.length) return new Map<string, CostRow>();
  const rows = await getDb().execute<CostRow>(sql`
    select s.id as law_school_id, s.institution_type::text as institution_type, y.academic_year,
      t.tuition::text as ft_res, t.fees::text as ft_res_fees, n.tuition::text as ft_nr, n.fees::text as ft_nr_fees,
      exists(select 1 from tuition_costs p where p.law_school_id = s.id and p.track = 'full_time' and p.basis = 'per_credit' and p.academic_year = y.academic_year and p.verification_status = 'verified') as per_credit,
      (select amount::text from cost_of_attendance_components c where c.law_school_id = s.id and c.academic_year = y.academic_year and c.component = 'living_off_campus' and c.verification_status = 'verified' limit 1) as living_off,
      (select amount::text from cost_of_attendance_components c where c.law_school_id = s.id and c.academic_year = y.academic_year and c.component = 'living_on_campus' and c.verification_status = 'verified' limit 1) as living_on
    from law_schools s
    left join lateral (select academic_year from tuition_costs where law_school_id = s.id and track = 'full_time' and verification_status = 'verified' order by academic_year desc limit 1) y on true
    left join lateral (select tuition, fees from tuition_costs where law_school_id = s.id and track = 'full_time' and residency = 'resident' and basis = 'annual' and academic_year = y.academic_year and verification_status = 'verified' limit 1) t on true
    left join lateral (select tuition, fees from tuition_costs where law_school_id = s.id and track = 'full_time' and residency = 'nonresident' and basis = 'annual' and academic_year = y.academic_year and verification_status = 'verified' limit 1) n on true
    where s.id in (${sql.join(
      schoolIds.map((i) => sql`${i}::uuid`),
      sql`, `,
    )})`);
  return new Map(rows.rows.map((r) => [r.law_school_id, r]));
}
