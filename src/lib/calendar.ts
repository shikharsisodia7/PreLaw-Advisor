/**
 * The student's calendar: every dated record they entered (or imported from a verified official
 * deadline) in one list. Pure functions only; src/server/calendar.ts reads the rows under RLS.
 *
 * Dates are calendar days (YYYY-MM-DD) and are compared as text, never parsed through Date.
 * Appointments are the only timed entries: they keep their stored instant and zone. An appointment
 * the advisor has not confirmed yet is its own kind ("Unconfirmed appointment") on the day the
 * student asked for, with no time, so it is never mistaken for a booking.
 */
import { formatTimeInZone } from "@/lib/advising/time";
import { formatDeadlineTime } from "@/lib/deadlines";
import type { IcsEvent } from "@/lib/ics";
import { humanize } from "@/lib/status";

export type CalendarKind =
  | "deadline"
  | "task"
  | "deposit"
  | "letter_target"
  | "follow_up"
  | "opportunity"
  | "scholarship"
  | "appointment"
  | "appointment_request"
  | "lsat";

/** Display order and wording for each kind; the label is always shown as text. */
export const CALENDAR_KINDS: { key: CalendarKind; label: string; description: string }[] = [
  { key: "deadline", label: "Deadline", description: "Deadlines you added or imported" },
  { key: "task", label: "Checklist", description: "Application checklist items with a due date" },
  { key: "deposit", label: "Deposit", description: "Seat-deposit dates from your decisions" },
  { key: "letter_target", label: "Letter target", description: "When you need a letter" },
  { key: "follow_up", label: "Follow-up", description: "When to check in with a recommender" },
  { key: "opportunity", label: "Opportunity", description: "Saved opportunities' closing dates" },
  {
    key: "scholarship",
    label: "Scholarship",
    description: "Saved scholarships: your own date, or the published deadline",
  },
  { key: "appointment", label: "Appointment", description: "Confirmed advising appointments" },
  {
    key: "appointment_request",
    label: "Unconfirmed appointment",
    description:
      "Appointment requests on the day you asked for; not booked until your advisor confirms",
  },
  { key: "lsat", label: "LSAT", description: "Planned official LSAT test dates" },
];

const LABEL = new Map(CALENDAR_KINDS.map((k) => [k.key, k.label]));
export const kindLabel = (k: CalendarKind) => LABEL.get(k)!;

export type CalendarEntry = {
  /** Unique and stable: also the iCalendar UID. */
  key: string;
  kind: CalendarKind;
  /** The calendar day (YYYY-MM-DD) in the student's view. */
  date: string;
  title: string;
  /** Short text for a calendar cell, read after the kind label ("Follow-up: Prof. Rivera"). */
  short: string;
  /** School, organization or advisor the entry belongs to. */
  detail: string | null;
  href: string;
  done: boolean;
  /**
   * A published or entered time shown as text ("11:59 PM ET"), never converted; for an
   * appointment, its time range in the zone it was scheduled in.
   */
  timeLabel: string | null;
  /** Appointments only: stored instants. */
  start: string | null;
  end: string | null;
  /** Deadline type, or the titles grouped into a checklist entry. */
  note: string | null;
  /** The student's own notes on the record. */
  notes: string | null;
  /** Copied from a school's verified published deadline. */
  official: boolean;
  /** Not confirmed yet (an appointment request): exported as a tentative event. */
  tentative: boolean;
};

/** A row as read by src/server/calendar.ts. */
export type CalendarRow = {
  kind: CalendarKind;
  id: string;
  date: string;
  title: string;
  detail: string | null;
  ref: string | null;
  done: boolean;
  due_time: string | null;
  time_zone: string | null;
  start_at: string | null;
  end_at: string | null;
  note: string | null;
  notes: string | null;
  official: boolean;
};

function hrefFor(r: CalendarRow): string {
  switch (r.kind) {
    case "deadline":
      return r.ref ? `/applications/${r.ref}#status` : "/deadlines";
    case "task":
      return `/applications/${r.ref}#checklist`;
    case "deposit":
      return `/applications/${r.ref}#decision`;
    case "letter_target":
    case "follow_up":
      return r.ref ? `/recommenders?edit=${r.ref}#edit` : "/recommenders";
    case "opportunity":
      return `/experience/${r.ref}`;
    case "scholarship":
      return "/saved-scholarships";
    case "appointment":
    case "appointment_request":
      return "/advising/appointments";
    case "lsat":
      return "/lsat/scores";
  }
}

function titleFor(r: CalendarRow): string {
  switch (r.kind) {
    case "letter_target":
      return `Letter from ${r.title}`;
    case "follow_up":
      return `Follow up with ${r.title}`;
    default:
      return r.title;
  }
}

function timeLabelFor(r: CalendarRow): string | null {
  if (r.kind === "appointment_request") return "No time confirmed";
  if (r.kind === "appointment") {
    if (!r.start_at || !r.time_zone) return null;
    const start = formatTimeInZone(r.start_at, r.time_zone);
    return r.end_at ? `${start} – ${formatTimeInZone(r.end_at, r.time_zone)}` : start;
  }
  return formatDeadlineTime(r.due_time, r.time_zone);
}

export function rowToEntry(r: CalendarRow): CalendarEntry {
  return {
    // A request keeps its appointment's key, so re-importing after confirmation replaces the
    // tentative event instead of adding a second one.
    key: `${r.kind === "appointment_request" ? "appointment" : r.kind}-${r.id}`,
    kind: r.kind,
    date: r.date,
    title: titleFor(r),
    short: r.title,
    detail: r.detail,
    href: hrefFor(r),
    done: r.done,
    timeLabel: timeLabelFor(r),
    start: r.kind === "appointment" ? r.start_at : null,
    end: r.kind === "appointment" ? r.end_at : null,
    note: r.note,
    notes: r.notes,
    official: r.official,
    tentative: r.kind === "appointment_request",
  };
}

/**
 * Checklist items for one application that share a due date are shown as one entry ("3
 * checklist items"), because generated items usually all carry the school's deadline. A single
 * item keeps its own title.
 */
export function groupTasks(rows: CalendarRow[]): CalendarRow[] {
  const out: CalendarRow[] = [];
  const groups = new Map<string, CalendarRow[]>();
  for (const r of rows) {
    if (r.kind !== "task") {
      out.push(r);
      continue;
    }
    const k = `${r.ref}|${r.date}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  for (const items of groups.values()) {
    if (items.length === 1) {
      out.push(items[0]!);
      continue;
    }
    const open = items.filter((i) => !i.done);
    const first = items[0]!;
    out.push({
      ...first,
      id: `${first.ref}-${first.date}`,
      title: open.length
        ? `${open.length} of ${items.length} checklist items open`
        : `${items.length} checklist items done`,
      done: open.length === 0,
      note: (open.length ? open : items)
        .map((i) => i.title)
        .slice(0, 12)
        .join("; "),
    });
  }
  return out;
}

const KIND_ORDER = new Map(CALENDAR_KINDS.map((k, i) => [k.key, i]));

/** By day, then appointments by start time, then by kind and title. */
export function sortEntries(list: CalendarEntry[]): CalendarEntry[] {
  return [...list].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.start ?? "").localeCompare(b.start ?? "") ||
      KIND_ORDER.get(a.kind)! - KIND_ORDER.get(b.kind)! ||
      a.title.localeCompare(b.title),
  );
}

export function buildEntries(rows: CalendarRow[]): CalendarEntry[] {
  return sortEntries(groupTasks(rows).map(rowToEntry));
}

export function entriesByDate(list: CalendarEntry[]): Map<string, CalendarEntry[]> {
  const m = new Map<string, CalendarEntry[]>();
  for (const e of list) m.set(e.date, [...(m.get(e.date) ?? []), e]);
  return m;
}

/** Entries in one month, given as "YYYY-MM". */
export function entriesInMonth(list: CalendarEntry[], month: string): CalendarEntry[] {
  return list.filter((e) => e.date.startsWith(`${month}-`));
}

/** Open entries from `today` up to and including `until`. */
export function upcomingEntries(
  list: CalendarEntry[],
  today: string,
  until: string,
): CalendarEntry[] {
  return list.filter((e) => !e.done && e.date >= today && e.date <= until);
}

/**
 * Calendar-file events for every open entry. Summaries name the kind so an imported event is
 * clear on its own; descriptions say where the date came from and that the file is a copy.
 */
export function toIcsEvents(list: CalendarEntry[], siteUrl?: string): IcsEvent[] {
  return list
    .filter((e) => !e.done)
    .map((e) => {
      const label = kindLabel(e.kind);
      const summary =
        e.kind === "deadline"
          ? [e.detail, e.title].filter(Boolean).join(": ")
          : `${label}: ${[e.detail, e.title].filter(Boolean).join(" · ")}`;
      const lines = [
        e.kind === "deadline" && e.note ? `Type: ${humanize(e.note)}` : null,
        e.kind === "task" && e.note ? `Items: ${e.note}` : null,
        e.timeLabel && !e.start && !e.tentative ? `Due by ${e.timeLabel}` : null,
        e.official ? "Imported from the school's verified published deadline." : null,
        e.tentative
          ? "Not confirmed. You asked for this day; your advisor has not set a time, so this is not a booking yet."
          : null,
        !e.start && !e.timeLabel && (e.kind === "deadline" || e.kind === "opportunity")
          ? "No time published — treat the whole day as the deadline and confirm with the source."
          : null,
        e.notes,
        siteUrl ? `${siteUrl}${e.href}` : null,
      ];
      return {
        uid: e.key,
        date: e.date,
        summary,
        description: lines.filter(Boolean).join("\n") || null,
        start: e.start,
        end: e.end,
        tentative: e.tentative,
      };
    });
}
