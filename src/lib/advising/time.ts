/**
 * Wall-clock times for appointments and events. An advisor enters a local date and time in a
 * named IANA time zone; it is stored as an instant (timestamptz) and always displayed with the
 * zone it was entered in, so nobody has to guess which clock a time refers to.
 */

export const TIME_ZONES = [
  { id: "America/Los_Angeles", label: "Pacific (Los Angeles)" },
  { id: "America/Denver", label: "Mountain (Denver)" },
  { id: "America/Phoenix", label: "Mountain, no DST (Phoenix)" },
  { id: "America/Chicago", label: "Central (Chicago)" },
  { id: "America/New_York", label: "Eastern (New York)" },
  { id: "America/Anchorage", label: "Alaska (Anchorage)" },
  { id: "Pacific/Honolulu", label: "Hawaii (Honolulu)" },
] as const;
export type TimeZoneId = (typeof TIME_ZONES)[number]["id"];
export const TIME_ZONE_IDS = TIME_ZONES.map((t) => t.id) as [TimeZoneId, ...TimeZoneId[]];

export const LOCAL_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Offset of `timeZone` from UTC at `instant`, in milliseconds (positive east of UTC). */
function zoneOffsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second"));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * `YYYY-MM-DDTHH:MM` in `timeZone` → the instant it names, or null when the input is malformed
 * or names a time that does not exist (a spring-forward gap).
 */
export function zonedLocalToUtc(local: string, timeZone: string): Date | null {
  const m = LOCAL_DATETIME_RE.exec(local);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  if (new Date(wall).getUTCDate() !== d) return null;
  let guess = wall - zoneOffsetMs(wall, timeZone);
  guess = wall - zoneOffsetMs(guess, timeZone);
  // Round-trip check rejects times skipped by a daylight-saving change.
  return toLocalInput(new Date(guess), timeZone) === local ? new Date(guess) : null;
}

/** An instant → `YYYY-MM-DDTHH:MM` in `timeZone` (for a datetime-local default value). */
export function toLocalInput(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

/** "Tue, Dec 8, 2026, 3:00 PM PST" in `timeZone`. */
export function formatInZone(instant: Date | string | null | undefined, timeZone: string): string {
  if (!instant) return "Not scheduled";
  const d = typeof instant === "string" ? new Date(instant) : instant;
  if (Number.isNaN(d.getTime())) return "Not scheduled";
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(d);
}

/** "3:00 PM PST" — the end of a range on the same day. */
export function formatTimeInZone(instant: Date | string | null | undefined, timeZone: string) {
  if (!instant) return "";
  const d = typeof instant === "string" ? new Date(instant) : instant;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(d);
}

/** "Dec 8, 2026" for a timestamp, in `timeZone`. */
export function formatDayInZone(instant: Date | string | null | undefined, timeZone: string) {
  if (!instant) return "—";
  const d = typeof instant === "string" ? new Date(instant) : instant;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function isTimeZoneId(v: unknown): v is TimeZoneId {
  return typeof v === "string" && (TIME_ZONE_IDS as readonly string[]).includes(v);
}

/** "Pacific (Los Angeles)" for a listed zone, otherwise the IANA id with spaces. */
export function timeZoneLabel(zone: string): string {
  return TIME_ZONES.find((t) => t.id === zone)?.label ?? zone.replace(/_/g, " ");
}

/**
 * The zone an appointment is shown in: its stored zone (drizzle/0025) when valid, otherwise the
 * site default. `fallback` is true for rows saved before zones were recorded, so the page can
 * say the time is shown in the default zone.
 */
export function appointmentZone(
  stored: string | null | undefined,
  defaultZone: string,
): { zone: string; label: string; fallback: boolean } {
  const zone = isTimeZoneId(stored) ? stored : defaultZone;
  return { zone, label: timeZoneLabel(zone), fallback: !isTimeZoneId(stored) };
}
