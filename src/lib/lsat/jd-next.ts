/**
 * JD-Next, an admissions assessment taken at the end of an online course. It is its own test
 * with its own scale: never converted to or from the LSAT or GRE, never charted with them and
 * never compared with a school's LSAT figures.
 *
 * The scale is what JD-Next publishes: "a scaled score (400–1,000 in 10-point increments), with
 * 1,000 as the highest." The database enforces the same rule (`jd_next_range`, drizzle/0037).
 */
export const JD_NEXT_SCALE = {
  min: 400,
  max: 1000,
  step: 10,
  sourceUrl: "https://jdnext.org/explore-jd-next/admissions-test/test-format-and-scoring/",
  retrieved: "2026-12-12",
} as const;

/** True for a whole score on JD-Next's published scale. */
export function isJdNextScore(v: number | null | undefined): v is number {
  return (
    typeof v === "number" &&
    Number.isInteger(v) &&
    v >= JD_NEXT_SCALE.min &&
    v <= JD_NEXT_SCALE.max &&
    v % JD_NEXT_SCALE.step === 0
  );
}

export const JD_NEXT_SCALE_TEXT = `${JD_NEXT_SCALE.min}–${JD_NEXT_SCALE.max.toLocaleString("en-US")} in ${JD_NEXT_SCALE.step}-point steps`;
