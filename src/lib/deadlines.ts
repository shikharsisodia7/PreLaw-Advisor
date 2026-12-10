/**
 * Deadline arithmetic on DATE-ONLY values. Official deadlines usually publish a date without
 * a time; PreLaw Advisor never invents one. Days-remaining is computed between calendar
 * dates in the viewer's time zone, so a deadline "on Feb 1" is due today for the whole of
 * Feb 1 locally.
 */

export const DEFAULT_TIME_ZONE = process.env.NEXT_PUBLIC_DEFAULT_TIME_ZONE || "America/Los_Angeles";

/** Today's calendar date (YYYY-MM-DD) in `timeZone`. */
export function todayIn(timeZone: string = DEFAULT_TIME_ZONE, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function toUtcDay(isoDate: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) throw new RangeError(`Not an ISO date: ${isoDate}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000;
}

/** Whole days from `today` until `due` (negative when past). */
export function daysUntil(due: string, today: string): number {
  return Math.round(toUtcDay(due) - toUtcDay(today));
}

export type Urgency = "past" | "today" | "this_week" | "soon" | "later";

export function urgency(due: string, today: string): Urgency {
  const d = daysUntil(due, today);
  if (d < 0) return "past";
  if (d === 0) return "today";
  if (d <= 7) return "this_week";
  if (d <= 30) return "soon";
  return "later";
}

export function relativeLabel(due: string, today: string): string {
  const d = daysUntil(due, today);
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  if (d > 1) return `In ${d} days`;
  if (d === -1) return "Yesterday";
  return `${Math.abs(d)} days ago`;
}

/** Format a date-only value without shifting it through a time zone. */
export function formatDateOnly(
  iso: string | null | undefined,
  opts: { withWeekday?: boolean; short?: boolean } = {},
): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: opts.short ? "short" : "long",
    day: "numeric",
    weekday: opts.withWeekday ? "short" : undefined,
  }).format(d);
}

/** Format an optional time published with a deadline ("11:59 PM ET"), or nothing. */
export function formatDeadlineTime(
  time: string | null | undefined,
  timeZone: string | null | undefined,
): string | null {
  if (!time) return null;
  const m = /^(\d{2}):(\d{2})/.exec(time);
  if (!m) return null;
  const h = Number(m[1]);
  const label = `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
  return timeZone ? `${label} ${timeZone}` : label;
}

/** Month grid (weeks × 7) of ISO dates for a calendar view; days outside the month are null. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** A date-only string shifted by whole days, computed on the calendar date (no time zone). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d! + days));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}
