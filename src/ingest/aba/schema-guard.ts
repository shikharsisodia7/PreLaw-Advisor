/**
 * Dataset-level guard for ABA compilations whose parsers skip unknown columns by design
 * (employment categories, bar passage). If a core field stops being read for most schools,
 * the ABA has probably renamed a column. The year is then not imported and a
 * `schema_changed` error is recorded, so published values never silently become gaps.
 */
export type CoverageRule<T> = { field: string; present: (row: T) => boolean };

/** A field must be readable for at least this share of the rows the file contains. */
export const MIN_FIELD_SHARE = 0.8;

export function fieldCoverageProblems<T>(
  rows: T[],
  rules: CoverageRule<T>[],
  minShare = MIN_FIELD_SHARE,
): string[] {
  if (rows.length === 0) return ["no school rows"];
  const problems: string[] = [];
  for (const rule of rules) {
    const n = rows.filter(rule.present).length;
    if (n / rows.length < minShare)
      problems.push(`${rule.field} read for ${n} of ${rows.length} schools`);
  }
  return problems;
}
