/** Axis helpers for LSAT charts (x = whole days, y = scores or percentages). */
import { dayNumber, fromDayNumber, monthYear, shortDate } from "./dates";

/** A y-domain around the values, padded and kept inside [min, max]. */
export function scoreDomain(values: number[], min = 120, max = 180, pad = 3): [number, number] {
  if (!values.length) return [min, max];
  let lo = Math.max(min, Math.floor((Math.min(...values) - pad) / 5) * 5);
  let hi = Math.min(max, Math.ceil((Math.max(...values) + pad) / 5) * 5);
  if (hi - lo < 10) {
    hi = Math.min(max, lo + 10);
    lo = Math.max(min, hi - 10);
  }
  return [lo, hi];
}

/** An x-domain in days with a little room either side. */
export function dayDomain(dates: string[]): [number, number] {
  if (!dates.length) return [0, 1];
  const ds = dates.map(dayNumber);
  const lo = Math.min(...ds);
  const hi = Math.max(...ds);
  const pad = Math.max(3, Math.round((hi - lo) * 0.04));
  return [lo - pad, hi + pad];
}

/** Up to `n` evenly spaced date ticks, labelled "Mar 2026" (or "Mar 3, 2026" for short spans). */
export function dateTicks([lo, hi]: [number, number], n = 5): { value: number; label: string }[] {
  const span = hi - lo;
  const count = Math.max(2, Math.min(n, Math.floor(span / 7) + 1));
  const short = span < 75;
  const out: { value: number; label: string }[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < count; i++) {
    const v = Math.round(lo + (span * (i + 0.5)) / count);
    const iso = fromDayNumber(v);
    const label = short ? shortDate(iso).replace(/, \d{4}$/, "") : monthYear(iso);
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ value: v, label });
  }
  return out;
}
