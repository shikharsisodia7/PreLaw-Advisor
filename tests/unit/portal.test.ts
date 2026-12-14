import { describe, expect, it } from "vitest";
import {
  buildEntries,
  entriesInMonth,
  groupTasks,
  kindLabel,
  toIcsEvents,
  upcomingEntries,
  type CalendarRow,
} from "@/lib/calendar";
import { essayFileName, essayLimitsText, essayPlainText, parseVersion } from "@/lib/essays";
import { feeState, feeSummary } from "@/lib/fees";
import { buildIcs, icsUtc } from "@/lib/ics";
import { letterRequirementText, lettersNeeded } from "@/lib/letters";
import {
  alertCount,
  categoryOf,
  NOTIFICATION_CATEGORIES,
  normalizeMuted,
  sortNotifications,
  toNotification,
  withoutMuted,
  type NotificationKind,
  type NotificationRow,
} from "@/lib/notifications";

// ── iCalendar validation ───────────────────────────────────────────────────

type IcsComponent = { name: string; props: { name: string; params: string; value: string }[] };

/**
 * A strict little RFC 5545 reader for the tests: checks the physical line rules (CRLF only,
 * at most 75 octets, folded continuation lines), unfolds, and returns components with their
 * properties. Throws on anything malformed.
 */
function parseIcs(text: string): IcsComponent[] {
  if (!text.endsWith("\r\n")) throw new Error("must end with CRLF");
  if (/[^\r]\n/.test(text) || /\r(?!\n)/.test(text)) throw new Error("bare LF or CR");
  const physical = text.slice(0, -2).split("\r\n");
  const enc = new TextEncoder();
  for (const l of physical)
    if (enc.encode(l).length > 75) throw new Error(`line over 75 octets: ${l}`);
  const lines: string[] = [];
  for (const l of physical) {
    if (l.startsWith(" ")) lines[lines.length - 1] += l.slice(1);
    else lines.push(l);
  }
  const stack: IcsComponent[] = [];
  const done: IcsComponent[] = [];
  for (const line of lines) {
    const m = /^([A-Z-]+)((?:;[A-Z-]+=[^:;]+)*):(.*)$/.exec(line);
    if (!m) throw new Error(`malformed line: ${line}`);
    const [, name, params, value] = m as unknown as [string, string, string, string];
    if (name === "BEGIN") stack.push({ name: value, props: [] });
    else if (name === "END") {
      const c = stack.pop();
      if (!c || c.name !== value) throw new Error(`unbalanced END:${value}`);
      done.push(c);
    } else {
      if (!stack.length) throw new Error("property outside a component");
      stack.at(-1)!.props.push({ name, params, value });
    }
  }
  if (stack.length) throw new Error("unclosed component");
  return done;
}

const prop = (c: IcsComponent, name: string) => c.props.find((p) => p.name === name);
const unescape = (v: string) =>
  v.replace(/\\([\\;,nN])/g, (_, ch: string) => (ch === "n" || ch === "N" ? "\n" : ch));

const row = (r: Partial<CalendarRow> & Pick<CalendarRow, "kind" | "id" | "date">): CalendarRow => ({
  title: "Title",
  detail: null,
  ref: null,
  done: false,
  due_time: null,
  time_zone: null,
  start_at: null,
  end_at: null,
  note: null,
  notes: null,
  official: false,
  ...r,
});

describe("iCalendar export", () => {
  const now = new Date("2026-12-10T08:30:00Z");
  const entries = buildEntries([
    row({
      kind: "deadline",
      id: "d1",
      date: "2027-02-01",
      title: "Regular decision; final, really",
      detail: "Santa Clara",
      ref: "app1",
      note: "regular",
      notes: "Line one\nLine two",
      official: true,
      due_time: "23:59:00",
      time_zone: "PT",
    }),
    row({ kind: "follow_up", id: "r1", date: "2026-12-31", title: "Prof. Rivera", ref: "r1" }),
    row({
      kind: "appointment",
      id: "ap1",
      date: "2026-12-14",
      title: "Statement review",
      detail: "Advisor Kim",
      time_zone: "America/Los_Angeles",
      start_at: "2026-12-14T23:00:00Z",
      end_at: "2026-12-14T23:30:00Z",
    }),
    row({ kind: "letter_target", id: "r2", date: "2026-12-20", title: "Done Prof", done: true }),
    row({
      kind: "opportunity",
      id: "o1",
      date: "2027-01-05",
      title: `${"Very long internship title ".repeat(6)}é`,
      detail: "Court",
      ref: "slug",
    }),
  ]);
  const ics = buildIcs(toIcsEvents(entries), { calendarName: "Mine, private", now });
  const comps = parseIcs(ics);
  const events = comps.filter((c) => c.name === "VEVENT");
  const cal = comps.find((c) => c.name === "VCALENDAR")!;

  it("is a well-formed VCALENDAR with the required properties", () => {
    expect(prop(cal, "VERSION")!.value).toBe("2.0");
    expect(prop(cal, "PRODID")).toBeDefined();
    expect(unescape(prop(cal, "X-WR-CALNAME")!.value)).toBe("Mine, private");
    for (const e of events) {
      expect(prop(e, "UID")!.value).toMatch(/@prelaw-advisor$/);
      expect(prop(e, "DTSTAMP")!.value).toBe("20261210T083000Z");
      expect(prop(e, "DTSTART")).toBeDefined();
      expect(prop(e, "SUMMARY")).toBeDefined();
    }
    const uids = events.map((e) => prop(e, "UID")!.value);
    expect(new Set(uids).size).toBe(uids.length);
  });

  it("leaves done entries out", () => {
    expect(events).toHaveLength(4);
    expect(ics).not.toContain("Done Prof");
  });

  it("writes date-only records as all-day events with an exclusive end", () => {
    const fu = events.find((e) => prop(e, "UID")!.value.startsWith("follow_up-r1"))!;
    expect(prop(fu, "DTSTART")).toMatchObject({ params: ";VALUE=DATE", value: "20261231" });
    expect(prop(fu, "DTEND")).toMatchObject({ params: ";VALUE=DATE", value: "20270101" });
    expect(unescape(prop(fu, "SUMMARY")!.value)).toBe("Follow-up: Follow up with Prof. Rivera");
    expect(prop(fu, "TRANSP")!.value).toBe("TRANSPARENT");
  });

  it("writes appointments as timed UTC events", () => {
    const ap = events.find((e) => prop(e, "UID")!.value.startsWith("appointment-ap1"))!;
    expect(prop(ap, "DTSTART")).toMatchObject({ params: "", value: "20261214T230000Z" });
    expect(prop(ap, "DTEND")!.value).toBe("20261214T233000Z");
    expect(prop(ap, "TRANSP")!.value).toBe("OPAQUE");
  });

  it("escapes text and keeps published times as words, never converted", () => {
    const d = events.find((e) => prop(e, "UID")!.value.startsWith("deadline-d1"))!;
    expect(unescape(prop(d, "SUMMARY")!.value)).toBe(
      "Santa Clara: Regular decision; final, really",
    );
    const desc = unescape(prop(d, "DESCRIPTION")!.value);
    expect(desc).toContain("Type: Regular");
    expect(desc).toContain("Due by 11:59 PM PT");
    expect(desc).toContain("verified published deadline");
    expect(desc).toContain("Line one\nLine two");
    expect(prop(d, "DTSTART")!.value).toBe("20270201");
  });

  it("folds long UTF-8 lines without splitting a character", () => {
    const o = events.find((e) => prop(e, "UID")!.value.startsWith("opportunity-o1"))!;
    expect(unescape(prop(o, "SUMMARY")!.value).endsWith("é")).toBe(true);
    expect(ics).toMatch(/\r\n /);
  });

  it("formats instants and rejects invalid ones", () => {
    expect(icsUtc("2026-01-02T03:04:05.678Z")).toBe("20260102T030405Z");
    expect(() => icsUtc("not a date")).toThrow();
    expect(() =>
      buildIcs([{ uid: "x", date: "2026-13", summary: "bad" }], { calendarName: "c" }),
    ).toThrow();
  });

  it("an empty calendar is still valid", () => {
    const empty = parseIcs(buildIcs([], { calendarName: "Empty", now }));
    expect(empty.map((c) => c.name)).toEqual(["VCALENDAR"]);
  });
});

// ── Calendar entries ───────────────────────────────────────────────────────

describe("calendar entries", () => {
  it("groups same-day checklist items for one application", () => {
    const grouped = groupTasks([
      row({ kind: "task", id: "1", date: "2027-02-01", ref: "a", title: "Résumé" }),
      row({ kind: "task", id: "2", date: "2027-02-01", ref: "a", title: "Fee", done: true }),
      row({ kind: "task", id: "3", date: "2027-02-01", ref: "a", title: "Essay" }),
      row({ kind: "task", id: "4", date: "2027-02-01", ref: "b", title: "Other school" }),
    ]);
    expect(grouped).toHaveLength(2);
    const a = grouped.find((g) => g.ref === "a")!;
    expect(a.title).toBe("2 of 3 checklist items open");
    expect(a.note).toBe("Résumé; Essay");
    expect(a.done).toBe(false);
    expect(grouped.find((g) => g.ref === "b")!.title).toBe("Other school");
  });

  it("marks a group done only when every item is done", () => {
    const [g] = groupTasks([
      row({ kind: "task", id: "1", date: "2027-02-01", ref: "a", done: true }),
      row({ kind: "task", id: "2", date: "2027-02-01", ref: "a", done: true }),
    ]);
    expect(g!.done).toBe(true);
    expect(g!.title).toBe("2 checklist items done");
  });

  it("sorts by day, then by time, and links each entry to its record", () => {
    const list = buildEntries([
      row({ kind: "lsat", id: "t", date: "2027-01-10", title: "Planned LSAT" }),
      row({ kind: "deposit", id: "x-1", date: "2027-01-09", ref: "app", title: "Seat deposit" }),
      row({ kind: "opportunity", id: "o", date: "2027-01-09", ref: "clerk", title: "Clerk" }),
    ]);
    expect(list.map((e) => e.kind)).toEqual(["deposit", "opportunity", "lsat"]);
    expect(list[0]!.href).toBe("/applications/app#decision");
    expect(list[1]!.href).toBe("/experience/clerk");
    expect(entriesInMonth(list, "2027-01")).toHaveLength(3);
    expect(entriesInMonth(list, "2027-02")).toHaveLength(0);
    expect(upcomingEntries(list, "2027-01-10", "2027-01-31").map((e) => e.kind)).toEqual(["lsat"]);
  });
});

describe("calendar: unconfirmed appointments", () => {
  const now = new Date("2026-12-10T08:30:00Z");
  const entries = buildEntries([
    row({
      kind: "appointment_request",
      id: "ap2",
      date: "2026-12-18",
      title: "Personal statement review",
      detail: "Advisor Kim",
      note: "video",
      notes: "Preferred times: afternoons",
    }),
    row({
      kind: "appointment",
      id: "ap1",
      date: "2026-12-14",
      title: "Statement review",
      detail: "Advisor Kim",
      time_zone: "America/Los_Angeles",
      start_at: "2026-12-14T23:00:00Z",
      end_at: "2026-12-14T23:30:00Z",
    }),
  ]);
  const req = entries.find((e) => e.kind === "appointment_request")!;
  const events = parseIcs(buildIcs(toIcsEvents(entries), { calendarName: "c", now })).filter(
    (c) => c.name === "VEVENT",
  );

  it("shows a request on the day asked for, labelled unconfirmed and with no time", () => {
    expect(req).toMatchObject({
      key: "appointment-ap2",
      date: "2026-12-18",
      title: "Personal statement review",
      href: "/advising/appointments",
      timeLabel: "No time confirmed",
      start: null,
      end: null,
      tentative: true,
      done: false,
    });
    expect(kindLabel(req.kind)).toBe("Unconfirmed appointment");
    expect(entries.find((e) => e.kind === "appointment")!.tentative).toBe(false);
  });

  it("exports a request as a tentative all-day event that says it is not booked", () => {
    const ev = events.find((e) => prop(e, "UID")!.value === "appointment-ap2@prelaw-advisor")!;
    expect(prop(ev, "STATUS")!.value).toBe("TENTATIVE");
    expect(prop(ev, "DTSTART")).toMatchObject({ params: ";VALUE=DATE", value: "20261218" });
    expect(prop(ev, "TRANSP")!.value).toBe("TRANSPARENT");
    expect(unescape(prop(ev, "SUMMARY")!.value)).toBe(
      "Unconfirmed appointment: Advisor Kim · Personal statement review",
    );
    const desc = unescape(prop(ev, "DESCRIPTION")!.value);
    expect(desc).toContain("Not confirmed.");
    expect(desc).toContain("not a booking");
    expect(desc).toContain("Preferred times: afternoons");
    expect(desc).not.toContain("Due by");
  });

  it("leaves confirmed appointments without a tentative status", () => {
    const ev = events.find((e) => prop(e, "UID")!.value === "appointment-ap1@prelaw-advisor")!;
    expect(prop(ev, "STATUS")).toBeUndefined();
    expect(prop(ev, "DTSTART")!.value).toBe("20261214T230000Z");
  });
});

// ── Notifications ──────────────────────────────────────────────────────────

const nrow = (kind: NotificationKind, date: string, extra: Partial<NotificationRow> = {}) =>
  ({
    kind,
    id: `${kind}-${date}`,
    date,
    title: "T",
    detail: "D",
    ref: "r",
    ...extra,
  }) as NotificationRow;

describe("calendar: saved scholarships", () => {
  it("lists a saved scholarship as its own kind linking to the tracker", () => {
    const [e] = buildEntries([
      row({ kind: "scholarship", id: "s1", date: "2027-02-01", title: "Bar Foundation Award" }),
    ]);
    expect(e).toMatchObject({
      kind: "scholarship",
      href: "/saved-scholarships",
      date: "2027-02-01",
      title: "Bar Foundation Award",
    });
  });
});

describe("notifications", () => {
  const today = "2026-12-10";

  it("every kind belongs to exactly one category", () => {
    const kinds = NOTIFICATION_CATEGORIES.flatMap((c) => c.kinds);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds).toHaveLength(15);
  });

  it("words saved-scholarship dates by whose date it is", () => {
    const mine = toNotification(
      nrow("scholarship_deadline", "2026-12-20", { detail: "mine" }),
      today,
    );
    expect(mine).toMatchObject({ href: "/saved-scholarships", urgent: false });
    expect(mine.detail).toMatch(/Your target date/);
    const late = toNotification(
      nrow("scholarship_overdue", "2026-12-01", { detail: "provider" }),
      today,
    );
    expect(late.urgent).toBe(true);
    expect(late.detail).toMatch(/published deadline has passed/);
  });

  it("marks reminders urgent only when their date has passed", () => {
    expect(toNotification(nrow("letter_follow_up", "2026-12-09"), today).urgent).toBe(true);
    expect(toNotification(nrow("letter_follow_up", "2026-12-10"), today).urgent).toBe(false);
    expect(toNotification(nrow("deposit_deadline", "2026-12-01"), today).urgent).toBe(true);
    expect(toNotification(nrow("deposit_deadline", "2026-12-20"), today).urgent).toBe(false);
    expect(toNotification(nrow("overdue_item", "2026-12-01"), today).urgent).toBe(true);
  });

  it("words advisor feedback and school changes from their records", () => {
    const fb = toNotification(
      nrow("advisor_feedback", "2026-12-08", { title: "Advisor Kim", detail: "x ".repeat(200) }),
      today,
    );
    expect(fb.title).toBe("Feedback from Advisor Kim");
    expect(fb.detail.length).toBeLessThanOrEqual(140);
    const ch = toNotification(
      nrow("school_data_change", "2026-12-08", { detail: "tuition_costs", ref: "yale" }),
      today,
    );
    expect(ch.detail).toBe("Tuition updated from a verified official source");
    expect(ch.href).toBe("/schools/yale");
  });

  it("sorts urgent first, then by date", () => {
    const list = sortNotifications(
      [
        nrow("item_due", "2026-12-12"),
        nrow("overdue_item", "2026-12-05"),
        nrow("deadline", "2026-12-11"),
      ].map((r) => toNotification(r, today)),
    );
    expect(list.map((n) => n.kind)).toEqual(["overdue_item", "deadline", "item_due"]);
  });

  it("hides muted categories and counts only things to act on", () => {
    const list = [
      nrow("letter_follow_up", "2026-12-12"),
      nrow("status_change", "2026-12-09"),
      nrow("advisor_feedback", "2026-12-09"),
      nrow("deadline", "2026-12-12"),
    ].map((r) => toNotification(r, today));
    expect(alertCount(list)).toBe(2);
    const shown = withoutMuted(list, ["recommenders", "status"]);
    expect(shown.map((n) => categoryOf(n.kind))).toEqual(["advising", "deadlines"]);
    expect(withoutMuted(list, [])).toHaveLength(4);
  });

  it("normalizes stored preferences to known categories in catalog order", () => {
    expect(normalizeMuted(["school_data", "bogus", "checklist", "checklist"])).toEqual([
      "checklist",
      "school_data",
    ]);
  });
});

// ── Fees, letters, essays ──────────────────────────────────────────────────

describe("application fees", () => {
  it("never treats a missing amount as $0", () => {
    const s = feeSummary([
      { applicationFee: 85, feePaid: true, feeWaived: false },
      { applicationFee: 75, feePaid: false, feeWaived: false },
      { applicationFee: 90, feePaid: false, feeWaived: true },
      { applicationFee: null, feePaid: false, feeWaived: false },
      { applicationFee: null, feePaid: true, feeWaived: false },
    ]);
    expect(s).toEqual({
      paid: 85,
      outstanding: 75,
      waived: 1,
      notEntered: 1,
      paidWithoutAmount: 1,
    });
    expect(feeState({ applicationFee: 90, feePaid: true, feeWaived: true })).toBe("waived");
  });
});

describe("letter requirements", () => {
  const base = {
    requiredCount: null,
    minimumCount: null,
    maximumCount: null,
    preferredRecommenders: null,
    notes: null,
    sourceUrl: null,
  };
  it("describes only what the school published", () => {
    expect(letterRequirementText({ ...base, requiredCount: 2, maximumCount: 4 })).toBe(
      "2 letters required, up to 4 accepted",
    );
    expect(letterRequirementText({ ...base, minimumCount: 1 })).toBe("At least 1 letter");
    expect(letterRequirementText({ ...base, maximumCount: 3 })).toBe("Up to 3 accepted");
    expect(letterRequirementText(base)).toBeNull();
    expect(letterRequirementText(undefined)).toBeNull();
    expect(lettersNeeded({ ...base, maximumCount: 3 })).toBeNull();
    expect(lettersNeeded({ ...base, minimumCount: 2 })).toBe(2);
  });
});

describe("essay export", () => {
  it("names files safely and keeps the text exactly", () => {
    expect(essayFileName("Personal Statement — Draft (Yale)", 3)).toBe(
      "personal-statement-draft-yale-v3.txt",
    );
    expect(essayFileName("¿¿", null)).toBe("essay.txt");
    const txt = essayPlainText({
      title: "Why Yale",
      kindLabel: "Supplemental essay",
      promptText: "Tell us why.",
      limits: essayLimitsText({ wordLimit: 250, characterLimit: null, pageLimit: null }),
      version: { number: 2, savedOn: "Dec 1, 2026", wordCount: 3, content: "Line one\nLine two" },
    });
    expect(txt).toContain("Limit: 250 words\r\n");
    expect(txt).toContain("Version 2, saved Dec 1, 2026 · 3 words\r\n");
    expect(txt.endsWith("Line one\r\nLine two\r\n")).toBe(true);
    expect(/[^\r]\n/.test(txt)).toBe(false);
  });

  it("accepts only sane version numbers", () => {
    expect(parseVersion("3")).toBe(3);
    expect(parseVersion("0")).toBeNull();
    expect(parseVersion("501")).toBeNull();
    expect(parseVersion("1e2")).toBeNull();
    expect(parseVersion(undefined)).toBeNull();
  });
});
