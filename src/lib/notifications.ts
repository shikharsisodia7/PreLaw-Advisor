/**
 * Notification vocabulary and the pure rules that turn the student's own records into notices.
 * Server code (src/server/notifications.ts) reads the rows under RLS; everything here is
 * deterministic so it can be unit-tested. No notice is stored, emailed or invented: each one
 * names the record it comes from and links to it.
 */
import { humanize } from "@/lib/status";

export type NotificationKind =
  | "overdue_item"
  | "item_due"
  | "deadline"
  | "deposit_deadline"
  | "letter_overdue"
  | "letter_follow_up"
  | "opportunity_deadline"
  | "opportunity_target"
  | "scholarship_deadline"
  | "scholarship_overdue"
  | "status_change"
  | "lsat_test"
  | "advisor_feedback"
  | "appointment"
  | "school_data_change";

export type Notification = {
  key: string;
  kind: NotificationKind;
  /** Date-only string the notice is about (due date, or the day something changed). */
  date: string;
  title: string;
  detail: string;
  href: string;
  /** Needs action now (past a date the student set), rather than a reminder. */
  urgent: boolean;
};

/** A row as read from the database, before it is worded. */
export type NotificationRow = {
  kind: NotificationKind;
  id: string;
  date: string;
  title: string;
  detail: string | null;
  ref: string | null;
};

/** How far ahead reminders look, in days. */
export const REMINDER_WINDOW = 14;
/** How far back "recent activity" notices look, in days. */
export const RECENT_WINDOW = 30;

export type NotificationCategory =
  | "checklist"
  | "deadlines"
  | "recommenders"
  | "opportunities"
  | "status"
  | "lsat"
  | "advising"
  | "school_data";

/** Categories the student can turn off. Kept in step with the 0035 CHECK constraint. */
export const NOTIFICATION_CATEGORIES: {
  key: NotificationCategory;
  label: string;
  description: string;
  kinds: NotificationKind[];
}[] = [
  {
    key: "checklist",
    label: "Checklist items",
    description: "Application checklist items that are due soon or past their due date.",
    kinds: ["overdue_item", "item_due"],
  },
  {
    key: "deadlines",
    label: "Deadlines and deposits",
    description: "Deadlines on your calendar and seat-deposit dates you recorded with a decision.",
    kinds: ["deadline", "deposit_deadline"],
  },
  {
    key: "recommenders",
    label: "Recommenders",
    description: "Letters past the target date you set, and your follow-up dates.",
    kinds: ["letter_overdue", "letter_follow_up"],
  },
  {
    key: "opportunities",
    label: "Saved opportunities and scholarships",
    description:
      "Published closing dates of experience listings you saved, and the dates of scholarships you saved.",
    kinds: [
      "opportunity_deadline",
      "opportunity_target",
      "scholarship_deadline",
      "scholarship_overdue",
    ],
  },
  {
    key: "status",
    label: "Application status changes",
    description: "A record of status changes on your applications in the last 30 days.",
    kinds: ["status_change"],
  },
  {
    key: "lsat",
    label: "Planned LSAT dates",
    description: "Official LSAT dates you marked as planned, in the next 30 days.",
    kinds: ["lsat_test"],
  },
  {
    key: "advising",
    label: "Advisor feedback and appointments",
    description: "Notes an advisor shared with you, and confirmed appointments.",
    kinds: ["advisor_feedback", "appointment"],
  },
  {
    key: "school_data",
    label: "Changes at your saved schools",
    description: "Verified updates to official data for schools on your list since you saved them.",
    kinds: ["school_data_change"],
  },
];

export const CATEGORY_KEYS = new Set<string>(NOTIFICATION_CATEGORIES.map((c) => c.key));

const CATEGORY_OF = new Map<NotificationKind, NotificationCategory>(
  NOTIFICATION_CATEGORIES.flatMap((c) => c.kinds.map((k) => [k, c.key] as const)),
);

export function categoryOf(kind: NotificationKind): NotificationCategory {
  return CATEGORY_OF.get(kind)!;
}

/** Notices that record something that already happened, not something to act on. */
export const ACTIVITY_KINDS = new Set<NotificationKind>([
  "status_change",
  "advisor_feedback",
  "school_data_change",
]);

/** Labels for the kinds of official school data a verified change can touch. */
export const SCHOOL_DATA_LABELS: Record<string, string> = {
  programs: "Programs",
  program_practice_area_links: "Areas of law",
  admissions_requirements: "Application requirements",
  application_deadlines: "Deadlines",
  essay_prompts: "Essays and statements",
  test_policies: "Admission tests",
  recommendation_requirements: "Recommendation letters",
  admissions_statistics: "Admissions statistics",
  tuition_costs: "Tuition",
  employment_reports: "Employment outcomes",
  bar_passage_reports: "Bar passage",
  law_schools: "School details",
};

export function schoolDataLabel(entityTable: string): string {
  return SCHOOL_DATA_LABELS[entityTable] ?? humanize(entityTable);
}

function base(r: NotificationRow) {
  return { key: `${r.kind}-${r.id}`, kind: r.kind, date: r.date };
}

/**
 * A saved scholarship's date: the student's own target ("mine") or the provider's published
 * deadline, coming up or already past.
 */
function scholarshipNotice(r: NotificationRow): Notification {
  const mine = r.detail === "mine";
  const overdue = r.kind === "scholarship_overdue";
  let detail = mine
    ? "Your target date for this saved scholarship"
    : "Saved scholarship: the provider's published deadline";
  if (overdue)
    detail = mine
      ? "Your target date for this saved scholarship has passed"
      : "The provider's published deadline has passed; update your tracking";
  return { ...base(r), title: r.title, detail, href: "/saved-scholarships", urgent: overdue };
}

/** Word one row as a notice. `today` decides whether a dated reminder is already overdue. */
export function toNotification(r: NotificationRow, today: string): Notification {
  switch (r.kind) {
    case "overdue_item":
      return {
        ...base(r),
        title: r.title,
        detail: `${r.detail} · checklist item past its due date`,
        href: `/applications/${r.ref}#checklist`,
        urgent: true,
      };
    case "item_due":
      return {
        ...base(r),
        title: r.title,
        detail: `${r.detail} · checklist item due`,
        href: `/applications/${r.ref}#checklist`,
        urgent: false,
      };
    case "deadline":
      return {
        ...base(r),
        title: r.title,
        detail: r.detail ? `${r.detail} · deadline` : "Deadline",
        href: r.ref ? `/applications/${r.ref}#status` : "/deadlines",
        urgent: false,
      };
    case "deposit_deadline":
      return {
        ...base(r),
        title: r.title,
        detail: `${r.detail} · the deposit date you recorded with your decision`,
        href: `/applications/${r.ref}#decision`,
        urgent: r.date < today,
      };
    case "letter_overdue":
      return {
        ...base(r),
        title: `Letter from ${r.title}`,
        detail: "Past the target date you set; consider a follow-up",
        href: "/recommenders",
        urgent: true,
      };
    case "letter_follow_up":
      return {
        ...base(r),
        title: `Follow up with ${r.title}`,
        detail: "The check-in date you set for this letter",
        href: "/recommenders",
        urgent: r.date < today,
      };
    case "opportunity_deadline":
      return {
        ...base(r),
        title: r.title,
        detail: `${r.detail} · saved opportunity closes`,
        href: `/experience/${r.ref}`,
        urgent: false,
      };
    case "opportunity_target":
      return {
        ...base(r),
        title: r.title,
        detail:
          r.date < today
            ? `${r.detail} · your target date has passed`
            : `${r.detail} · your target date`,
        href: "/saved-opportunities",
        urgent: r.date < today,
      };
    case "scholarship_deadline":
    case "scholarship_overdue":
      return scholarshipNotice(r);
    case "status_change":
      return {
        ...base(r),
        title: r.title,
        detail: `You changed the status to ${humanize(r.detail ?? "")}`,
        href: `/applications/${r.ref}#status`,
        urgent: false,
      };
    case "lsat_test":
      return {
        ...base(r),
        title: r.title,
        detail: "Check your LSAC account for test-day details",
        href: "/lsat",
        urgent: false,
      };
    case "advisor_feedback":
      return {
        ...base(r),
        title: `Feedback from ${r.title}`,
        detail: r.detail ? truncate(r.detail, 140) : "A note your advisor shared with you",
        href: "/advising",
        urgent: false,
      };
    case "appointment":
      return {
        ...base(r),
        title: r.title,
        detail: r.detail ? `Advising appointment with ${r.detail}` : "Advising appointment",
        href: "/advising/appointments",
        urgent: false,
      };
    case "school_data_change":
      return {
        ...base(r),
        title: r.title,
        detail: `${schoolDataLabel(r.detail ?? "")} updated from a verified official source`,
        href: `/schools/${r.ref}`,
        urgent: false,
      };
  }
}

function truncate(s: string, n: number): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n - 1).trimEnd()}…` : one;
}

/** Urgent first, then by date (soonest first). */
export function sortNotifications(list: Notification[]): Notification[] {
  return [...list].sort(
    (a, b) => Number(b.urgent) - Number(a.urgent) || a.date.localeCompare(b.date),
  );
}

/** Drop notices whose category the student turned off. Unknown categories are ignored. */
export function withoutMuted(list: Notification[], muted: readonly string[]): Notification[] {
  if (!muted.length) return list;
  const off = new Set(muted);
  return list.filter((n) => !off.has(categoryOf(n.kind)));
}

/** Count shown on the portal tab bar: things to act on, not records of past activity. */
export function alertCount(list: Notification[]): number {
  return list.filter((n) => !ACTIVITY_KINDS.has(n.kind)).length;
}

/** Keep only known category keys, once each, in catalog order. */
export function normalizeMuted(input: readonly string[]): NotificationCategory[] {
  const set = new Set(input);
  return NOTIFICATION_CATEGORIES.map((c) => c.key).filter((k) => set.has(k));
}
