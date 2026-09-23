/**
 * Descriptive positioning of an applicant's number against a school's PUBLISHED class
 * percentiles. This is not a prediction: published percentiles describe an entering class
 * and say nothing about any individual's chance of admission. No probabilities are
 * computed anywhere in PreLaw Advisor.
 */

export type Band =
  "below_25" | "between_25_50" | "at_median" | "between_50_75" | "above_75" | "insufficient_data";

export const BAND_LABELS: Record<Band, string> = {
  below_25: "Below the published 25th percentile",
  between_25_50: "Between the published 25th percentile and median",
  at_median: "At the published median",
  between_50_75: "Between the published median and 75th percentile",
  above_75: "Above the published 75th percentile",
  insufficient_data: "Not enough published data to compare",
};

export const BAND_SHORT: Record<Band, string> = {
  below_25: "Below 25th",
  between_25_50: "25th–median",
  at_median: "At median",
  between_50_75: "Median–75th",
  above_75: "Above 75th",
  insufficient_data: "No comparison",
};

export type Percentiles = { p25: number | null; p50: number | null; p75: number | null };

/**
 * Place `value` relative to published percentiles. Boundaries: a value equal to the 25th
 * percentile is "between 25th and median"; equal to the 75th is "between median and 75th".
 * Requires all three percentiles in non-decreasing order; otherwise reports insufficient data.
 */
export function positionAgainst(value: number | null | undefined, p: Percentiles): Band {
  if (value === null || value === undefined || !Number.isFinite(value)) return "insufficient_data";
  const { p25, p50, p75 } = p;
  if (p25 === null || p50 === null || p75 === null) return "insufficient_data";
  if (!(p25 <= p50 && p50 <= p75)) return "insufficient_data";
  if (value < p25) return "below_25";
  if (value === p50) return "at_median";
  if (value < p50) return "between_25_50";
  if (value <= p75) return "between_50_75";
  return "above_75";
}

/**
 * Horizontal position (0–100) for drawing a marker on a percentile bar spanning
 * [min, max]. Purely visual.
 */
export function markerPercent(value: number, min: number, max: number): number {
  if (max <= min) return 50;
  return Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
}

/** Scale bounds used to draw percentile bars. */
export const SCALES = {
  lsat: { min: 140, max: 180, step: 1 },
  gpa: { min: 2.8, max: 4.1, step: 0.01 },
} as const;

/**
 * GRE and LSAT are different tests. PreLaw Advisor never converts one into the other;
 * a GRE comparison is only shown when the school published GRE percentiles.
 */
export function greComparisonAvailable(p: { verbal: Percentiles; quant: Percentiles }): boolean {
  const ok = (x: Percentiles) => x.p25 !== null && x.p50 !== null && x.p75 !== null;
  return ok(p.verbal) && ok(p.quant);
}
