/**
 * Minimal RFC 5545 (iCalendar) writer.
 *
 * Deadlines are stored as calendar dates, so they become all-day VALUE=DATE events: a UTC
 * timestamp would shift to the previous day for applicants west of UTC. When a school publishes
 * a time, it is shown in the event text with its time zone rather than converted. The only
 * timed events are advising appointments, which are stored as instants; they are written in UTC
 * (`...Z`), which every calendar converts to the viewer's zone.
 */

export type IcsEvent = {
  uid: string;
  date: string; // YYYY-MM-DD
  summary: string;
  description?: string | null;
  /** A stored instant (ISO 8601). When set, the event is timed instead of all-day. */
  start?: string | null;
  /** End instant for a timed event; omitted when unknown (never invented). */
  end?: string | null;
  /** Not confirmed yet: written as STATUS:TENTATIVE. */
  tentative?: boolean;
};

export function escapeIcsText(s: string): string {
  return s
    .replaceAll("\\", String.raw`\\`)
    .replaceAll(";", String.raw`\;`)
    .replaceAll(",", String.raw`\,`)
    .replace(/\r?\n/g, String.raw`\n`);
}

/** Fold lines longer than 75 octets (RFC 5545 §3.1), never splitting a UTF-8 sequence. */
export function foldIcsLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (curBytes + b > limit) {
      out.push(cur);
      cur = "";
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

function compactDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error(`Invalid date: ${iso}`);
  return iso.replaceAll("-", "");
}

function nextDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** "20270115T170000Z" for an instant. */
export function icsUtc(instant: Date | string): string {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid instant: ${String(instant)}`);
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

function eventTimes(e: IcsEvent): string[] {
  if (e.start) {
    const lines = [`DTSTART:${icsUtc(e.start)}`];
    if (e.end && new Date(e.end) > new Date(e.start)) lines.push(`DTEND:${icsUtc(e.end)}`);
    return lines;
  }
  return [
    `DTSTART;VALUE=DATE:${compactDate(e.date)}`,
    `DTEND;VALUE=DATE:${compactDate(nextDay(e.date))}`,
  ];
}

export function buildIcs(events: IcsEvent[], opts: { calendarName: string; now?: Date }): string {
  const stamp = icsUtc(opts.now ?? new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PreLaw Advisor//Deadlines//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(opts.calendarName)}`,
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}@prelaw-advisor`,
      `DTSTAMP:${stamp}`,
      ...eventTimes(e),
      `SUMMARY:${escapeIcsText(e.summary)}`,
      ...(e.description ? [`DESCRIPTION:${escapeIcsText(e.description)}`] : []),
      ...(e.tentative ? ["STATUS:TENTATIVE"] : []),
      e.start ? "TRANSP:OPAQUE" : "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}
