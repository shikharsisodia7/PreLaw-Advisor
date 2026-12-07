/**
 * Calendar-date arithmetic on `YYYY-MM-DD` strings. Dates are converted to whole-day numbers in
 * UTC purely for counting, so no value is ever shifted by a time zone.
 */
import type { Weekday } from "./taxonomy";

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date in `YYYY-MM-DD` form (rejects 2026-02-30). */
export function isIsoDate(s: unknown): s is string {
  if (typeof s !== "string" || !ISO_DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Whole days since 1970-01-01 for an ISO date. */
export function dayNumber(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) throw new RangeError(`Not an ISO date: ${iso}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000;
}

export function fromDayNumber(n: number): string {
  return new Date(Math.round(n) * 86_400_000).toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  return fromDayNumber(dayNumber(iso) + n);
}

/** Days from `a` to `b` (negative when b is earlier). */
export function daysBetween(a: string, b: string): number {
  return dayNumber(b) - dayNumber(a);
}

const WEEKDAY_KEYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function weekdayOf(iso: string): Weekday {
  return WEEKDAY_KEYS[new Date(dayNumber(iso) * 86_400_000).getUTCDay()]!;
}

/** The Monday on or before `iso`. Weeks run Monday to Sunday. */
export function weekStart(iso: string): string {
  const dow = new Date(dayNumber(iso) * 86_400_000).getUTCDay(); // 0 = Sunday
  return addDays(iso, -((dow + 6) % 7));
}

export function weekDates(iso: string): string[] {
  const start = weekStart(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function addMonths(iso: string, n: number): string {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, "0")}-01`;
}

export function monthEnd(iso: string): string {
  return addDays(addMonths(iso, 1), -1);
}

/**
 * Month grid of Monday-to-Sunday weeks. Every cell holds a date; `inMonth` marks the days that
 * belong to the month shown.
 */
export function monthGridMonday(iso: string): { date: string; inMonth: boolean }[][] {
  const first = monthStart(iso);
  const last = monthEnd(iso);
  const start = weekStart(first);
  const weeks: { date: string; inMonth: boolean }[][] = [];
  let cur = start;
  while (dayNumber(cur) <= dayNumber(last)) {
    const week = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(cur, i);
      return { date, inMonth: date >= first && date <= last };
    });
    weeks.push(week);
    cur = addDays(cur, 7);
  }
  return weeks;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "Mar 3, 2026" */
export function shortDate(iso: string | null | undefined): string {
  if (!iso || !ISO_DATE_RE.test(iso.slice(0, 10))) return "No date";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number) as [number, number, number];
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** "Mar 2026" */
export function monthYear(iso: string): string {
  return `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
}

/** "March 2026" */
export function longMonthYear(iso: string): string {
  return `${MONTHS_LONG[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
}

/** "Mar 3" */
export function monthDay(iso: string): string {
  return `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
}
