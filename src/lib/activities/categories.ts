/** Activity categories, in the order a résumé lists them. */
export const ACTIVITY_CATEGORIES = [
  "legal_internship",
  "employment",
  "research",
  "leadership",
  "volunteer",
  "extracurricular",
  "honor",
  "other",
] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const ACTIVITY_LABELS: Record<ActivityCategory, string> = {
  legal_internship: "Legal internship or clinic",
  employment: "Work experience",
  research: "Research",
  leadership: "Leadership",
  volunteer: "Volunteer and service",
  extracurricular: "Activities and organizations",
  honor: "Honors and awards",
  other: "Other experience",
};

/** Résumé section headings, grouped so short lists stay readable. */
export const RESUME_SECTIONS: { heading: string; categories: ActivityCategory[] }[] = [
  { heading: "Legal experience", categories: ["legal_internship"] },
  { heading: "Work experience", categories: ["employment"] },
  { heading: "Research", categories: ["research"] },
  { heading: "Leadership and activities", categories: ["leadership", "extracurricular"] },
  { heading: "Service", categories: ["volunteer"] },
  { heading: "Honors and awards", categories: ["honor"] },
  { heading: "Additional experience", categories: ["other"] },
];

type Dated = { startDate: string | null; endDate: string | null; isCurrent: boolean };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Jun 2025" from a date-only string, without going through Date/UTC. */
export function monthYear(d: string): string {
  const [y, m] = d.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

/** "Jun 2025 – Present", "Jun 2025 – Aug 2025", or "" when no dates were entered. */
export function dateRange(a: Dated): string {
  if (!a.startDate && !a.endDate) return a.isCurrent ? "Present" : "";
  const start = a.startDate ? monthYear(a.startDate) : "";
  let end = "";
  if (a.isCurrent) end = "Present";
  else if (a.endDate) end = monthYear(a.endDate);
  if (start && end) return start === end ? start : `${start} – ${end}`;
  return start || end;
}

/**
 * Estimated total hours (hours per week × weeks per year × years), shown only when the student
 * entered both rates; labeled as an estimate wherever it appears.
 */
export function estimatedHours(a: {
  hoursPerWeek: string | number | null;
  weeksPerYear: number | null;
}): number | null {
  const h = a.hoursPerWeek === null ? null : Number(a.hoursPerWeek);
  if (h === null || !Number.isFinite(h) || a.weeksPerYear === null) return null;
  return Math.round(h * a.weeksPerYear);
}

/** Most recent first: current activities, then by end date, then start date. */
export function sortActivities<T extends Dated & { sortOrder: number }>(rows: T[]): T[] {
  const key = (a: T) => (a.isCurrent ? "9999-12-31" : (a.endDate ?? a.startDate ?? "0000-00-00"));
  return [...rows].sort(
    (x, y) =>
      key(y).localeCompare(key(x)) ||
      (y.startDate ?? "").localeCompare(x.startDate ?? "") ||
      x.sortOrder - y.sortOrder,
  );
}
