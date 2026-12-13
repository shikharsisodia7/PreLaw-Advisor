/**
 * GRE history for the LSAT Center. The GRE is its own test: Verbal Reasoning and Quantitative
 * Reasoning are scored 130–170 and Analytical Writing 0–6. Nothing here converts a GRE score to
 * an LSAT score or the other way round, and nothing estimates a chance of admission. Comparisons
 * place a score among a school's published GRE percentiles, as a description.
 */
import { compareScore, type Percentiles, type ScoreVsSchool } from "./schools";

export type GreRowLike = {
  id: string;
  test: string;
  greVerbal: number | null;
  greQuant: number | null;
  greWriting: number | null;
  testDate: string | null;
  isPlanned: boolean;
  attemptKind?: string | null;
  attemptStatus?: string | null;
  createdAt?: Date | string | null;
};

export type GreScore = {
  id: string;
  testDate: string | null;
  verbal: number | null;
  quant: number | null;
  writing: number | null;
};

/** Official, completed GRE rows with at least one score, oldest first; undated rows last. */
export function completedGre(rows: readonly GreRowLike[]): GreScore[] {
  const created = (r: GreRowLike) => (r.createdAt ? new Date(r.createdAt).getTime() : 0);
  return rows
    .filter(
      (r) =>
        r.test === "gre" &&
        (r.attemptKind ?? "official") === "official" &&
        (r.attemptStatus ?? "completed") === "completed" &&
        !r.isPlanned &&
        (r.greVerbal !== null || r.greQuant !== null || r.greWriting !== null),
    )
    .sort((a, b) => {
      if (a.testDate && b.testDate && a.testDate !== b.testDate)
        return a.testDate < b.testDate ? -1 : 1;
      if (a.testDate && !b.testDate) return -1;
      if (!a.testDate && b.testDate) return 1;
      return created(a) - created(b);
    })
    .map((r) => ({
      id: r.id,
      testDate: r.testDate,
      verbal: r.greVerbal,
      quant: r.greQuant,
      writing: r.greWriting === null ? null : Number(r.greWriting),
    }));
}

/** The most recent dated completed GRE (an undated one only when none is dated). */
export function latestGre(scores: readonly GreScore[]): GreScore | null {
  const dated = scores.filter((s) => s.testDate);
  return dated.at(-1) ?? scores.at(-1) ?? null;
}

/** Planned or scheduled official GRE dates on or after `today`, soonest first. */
export function plannedGre(rows: readonly GreRowLike[], today: string): string[] {
  return rows
    .filter(
      (r) =>
        r.test === "gre" &&
        (r.isPlanned || r.attemptStatus === "scheduled") &&
        !!r.testDate &&
        r.testDate >= today,
    )
    .map((r) => r.testDate!)
    .sort((a, b) => a.localeCompare(b));
}

export type GreMeasure = "verbal" | "quant" | "writing";
export const GRE_MEASURES: readonly GreMeasure[] = ["verbal", "quant", "writing"];
export const GRE_MEASURE_LABELS: Record<GreMeasure, string> = {
  verbal: "Verbal Reasoning",
  quant: "Quantitative Reasoning",
  writing: "Analytical Writing",
};
export const GRE_MEASURE_SHORT: Record<GreMeasure, string> = {
  verbal: "Verbal",
  quant: "Quant",
  writing: "Writing",
};

export type SchoolGrePercentiles = Record<GreMeasure, Percentiles>;

export function hasAnyGrePercentile(p: SchoolGrePercentiles): boolean {
  return GRE_MEASURES.some((m) => p[m].p25 !== null || p[m].p50 !== null || p[m].p75 !== null);
}

/** Each measure of one GRE beside the same measure's published percentiles. */
export function compareGre(
  score: GreScore | null,
  p: SchoolGrePercentiles,
): Record<GreMeasure, ScoreVsSchool | null> {
  return {
    verbal: compareScore(score?.verbal ?? null, p.verbal),
    quant: compareScore(score?.quant ?? null, p.quant),
    writing: compareScore(score?.writing ?? null, p.writing),
  };
}
