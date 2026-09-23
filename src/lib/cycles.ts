/**
 * Application cycles. A cycle is labelled by the academic years it spans — "2026-2027" is
 * the cycle in which applicants apply (from roughly August 2026) to begin law school in the
 * fall of 2027. PreLaw Advisor's cycle boundaries are August 1 through July 31; they are a
 * bookkeeping convention for grouping requirements, not a statement of any school's dates.
 */

export type CycleInfo = {
  label: string;
  entryYear: number;
  startsOn: string; // ISO date
  endsOn: string; // ISO date
};

export function cycleForEntryYear(entryYear: number): CycleInfo {
  return {
    label: `${entryYear - 1}-${entryYear}`,
    entryYear,
    startsOn: `${entryYear - 1}-08-01`,
    endsOn: `${entryYear}-07-31`,
  };
}

/** The cycle in progress on `date` (defaults to today, evaluated in UTC). */
export function currentCycle(date: Date = new Date()): CycleInfo {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth(); // 0-based; August = 7
  return cycleForEntryYear(m >= 7 ? y + 1 : y);
}

export function parseCycleLabel(label: string): CycleInfo | null {
  const m = /^(\d{4})-(\d{4})$/.exec(label);
  if (!m || Number(m[2]) !== Number(m[1]) + 1) return null;
  return cycleForEntryYear(Number(m[2]));
}

/**
 * The ABA 509 report for year N (published around December of N) describes the class that
 * entered in fall N. Its "application deadline" field therefore describes the cycle whose
 * applicants enter in fall N+1 — i.e. the cycle labelled `${N}-${N + 1}`.
 */
export function cycleForAba509Report(reportYear: number): CycleInfo {
  return cycleForEntryYear(reportYear + 1);
}
