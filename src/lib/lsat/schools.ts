/**
 * The student's official LSAT beside a school's published 25th / 50th / 75th percentiles.
 * Descriptive arithmetic only: the differences and the band say where a number falls among a
 * past entering class's published figures. They are not a prediction of anything.
 */
import { type Band, positionAgainst } from "@/lib/positioning";

export type Percentiles = { p25: number | null; p50: number | null; p75: number | null };

export type ScoreVsSchool = {
  score: number;
  /** score − percentile; null when the school did not report that percentile. */
  vs25: number | null;
  vs50: number | null;
  vs75: number | null;
  band: Band;
};

export function compareScore(score: number | null, p: Percentiles): ScoreVsSchool | null {
  if (score === null) return null;
  const d = (x: number | null) => (x === null ? null : score - x);
  return {
    score,
    vs25: d(p.p25),
    vs50: d(p.p50),
    vs75: d(p.p75),
    band: positionAgainst(score, p),
  };
}

export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
