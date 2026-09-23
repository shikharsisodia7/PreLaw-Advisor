/**
 * Deterministic validation rules. A record from a structured official dataset is
 * auto-approved only when every applicable rule passes; any failure routes the record to
 * the admin review queue with the failing rule names attached.
 */

export type CheckResult = { rule: string; passed: boolean; message?: string };

const LSAT_MIN = 120;
const LSAT_MAX = 180;
const GPA_MAX = 4.33;

export function checkRange(
  rule: string,
  value: number | null | undefined,
  min: number,
  max: number,
): CheckResult {
  if (value === null || value === undefined) return { rule, passed: true };
  const passed = Number.isFinite(value) && value >= min && value <= max;
  return passed ? { rule, passed } : { rule, passed, message: `${value} outside [${min}, ${max}]` };
}

export function checkOrderedPercentiles(
  rule: string,
  p25: number | null | undefined,
  p50: number | null | undefined,
  p75: number | null | undefined,
): CheckResult {
  const vals = [p25, p50, p75].filter((v): v is number => v !== null && v !== undefined);
  for (let i = 1; i < vals.length; i++) {
    if (vals[i]! < vals[i - 1]!) {
      return { rule, passed: false, message: `percentiles not ordered: ${p25}/${p50}/${p75}` };
    }
  }
  return { rule, passed: true };
}

export function lsatChecks(
  p25?: number | null,
  p50?: number | null,
  p75?: number | null,
): CheckResult[] {
  return [
    checkRange("lsat_25_range", p25, LSAT_MIN, LSAT_MAX),
    checkRange("lsat_50_range", p50, LSAT_MIN, LSAT_MAX),
    checkRange("lsat_75_range", p75, LSAT_MIN, LSAT_MAX),
    checkOrderedPercentiles("lsat_ordered", p25, p50, p75),
  ];
}

export function gpaChecks(
  p25?: number | null,
  p50?: number | null,
  p75?: number | null,
): CheckResult[] {
  return [
    checkRange("gpa_25_range", p25, 0, GPA_MAX),
    checkRange("gpa_50_range", p50, 0, GPA_MAX),
    checkRange("gpa_75_range", p75, 0, GPA_MAX),
    checkOrderedPercentiles("gpa_ordered", p25, p50, p75),
  ];
}

export function percentCheck(rule: string, value: number | null | undefined): CheckResult {
  return checkRange(rule, value, 0, 100);
}

export function nonNegative(rule: string, value: number | null | undefined): CheckResult {
  if (value === null || value === undefined) return { rule, passed: true };
  return value >= 0 ? { rule, passed: true } : { rule, passed: false, message: `${value} < 0` };
}

/**
 * Sum of parts must match the stated total (when all are present).
 *
 * The ABA's own tables routinely disagree with their totals by a unit or two (rounding,
 * late corrections), so a gap within max(2, 1% of the total) passes; a parse error such as
 * a misaligned column produces far larger gaps. With `breakdownOptional`, all-zero parts
 * mean the school did not report the breakdown at all, which is not a contradiction.
 */
export function checkSum(
  rule: string,
  parts: (number | null | undefined)[],
  total: number | null | undefined,
  opts: { breakdownOptional?: boolean } = {},
): CheckResult {
  if (total === null || total === undefined || parts.some((p) => p === null || p === undefined)) {
    return { rule, passed: true };
  }
  const sum = (parts as number[]).reduce((a, b) => a + b, 0);
  if (opts.breakdownOptional && sum === 0) return { rule, passed: true };
  const tolerance = total === 0 ? 0 : Math.max(2, Math.round(total * 0.01));
  return Math.abs(sum - total) <= tolerance
    ? { rule, passed: true }
    : { rule, passed: false, message: `parts sum ${sum} ≠ total ${total}` };
}

/** passers ≤ takers and the stated rate matches passers/takers within rounding. */
export function checkPassRate(
  rule: string,
  takers: number | null | undefined,
  passers: number | null | undefined,
  pct: number | null | undefined,
): CheckResult {
  if (takers == null || passers == null) return { rule, passed: true };
  if (passers > takers)
    return { rule, passed: false, message: `passers ${passers} > takers ${takers}` };
  if (pct == null || takers === 0) return { rule, passed: true };
  const computed = (passers / takers) * 100;
  return Math.abs(computed - pct) <= 0.6
    ? { rule, passed: true }
    : { rule, passed: false, message: `stated ${pct}% vs computed ${computed.toFixed(2)}%` };
}

export function validUrl(rule: string, value: string | null | undefined): CheckResult {
  if (!value) return { rule, passed: true };
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:"
      ? { rule, passed: true }
      : { rule, passed: false, message: `unsupported protocol ${u.protocol}` };
  } catch {
    return { rule, passed: false, message: `invalid URL ${value}` };
  }
}

/** ISO date string (YYYY-MM-DD) that is a real calendar date. */
export function validIsoDate(rule: string, value: string | null | undefined): CheckResult {
  if (!value) return { rule, passed: true };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return { rule, passed: false, message: `not ISO date: ${value}` };
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const ok =
    d.getUTCFullYear() === Number(m[1]) &&
    d.getUTCMonth() === Number(m[2]) - 1 &&
    d.getUTCDate() === Number(m[3]);
  return ok
    ? { rule, passed: true }
    : { rule, passed: false, message: `invalid calendar date ${value}` };
}

/**
 * A newly observed record may only replace the canonical value for the SAME effective year.
 * An observation for an older year must never overwrite a newer one.
 */
export function checkNotOlder(
  rule: string,
  incomingYear: number,
  existingYear: number | null,
): CheckResult {
  if (existingYear === null || incomingYear >= existingYear) return { rule, passed: true };
  return {
    rule,
    passed: false,
    message: `incoming year ${incomingYear} older than existing ${existingYear}`,
  };
}

export function allPassed(checks: CheckResult[]): boolean {
  return checks.every((c) => c.passed);
}

export function failures(checks: CheckResult[]): string[] {
  return checks
    .filter((c) => !c.passed)
    .map((c) => (c.message ? `${c.rule}: ${c.message}` : c.rule));
}
