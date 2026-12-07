import type { Tone } from "@/components/ui/badge";

/** Labels for the Advisor Center's own vocabularies. */

export const ROLE_LABELS = {
  peer_advisor: "Peer advisor",
  faculty_advisor: "Faculty advisor",
  faculty_administrator: "Faculty administrator",
} as const;

export const RELATIONSHIP_STATUS = {
  pending: { label: "Pending", tone: "warning" },
  active: { label: "Connected", tone: "success" },
  declined: { label: "Declined", tone: "neutral" },
  ended: { label: "Ended", tone: "neutral" },
} as const satisfies Record<string, { label: string; tone: Tone }>;

export const APPOINTMENT_STATUS = {
  requested: { label: "Requested", tone: "warning" },
  confirmed: { label: "Confirmed", tone: "success" },
  declined: { label: "Declined", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  completed: { label: "Completed", tone: "info" },
} as const satisfies Record<string, { label: string; tone: Tone }>;
export const APPOINTMENT_STATUSES = Object.keys(APPOINTMENT_STATUS) as Array<
  keyof typeof APPOINTMENT_STATUS
>;

export const APPOINTMENT_MODES = {
  video: "Video call",
  phone: "Phone call",
  in_person: "In person",
} as const;
export const APPOINTMENT_MODE_KEYS = ["video", "phone", "in_person"] as const;

export const EVENT_KINDS = {
  workshop: "Workshop",
  info_session: "Information session",
  recruitment: "Law school recruitment visit",
  panel: "Panel",
  office_hours: "Office hours",
  other: "Other",
} as const;
export const EVENT_KIND_KEYS = [
  "workshop",
  "info_session",
  "recruitment",
  "panel",
  "office_hours",
  "other",
] as const;

export const EVENT_STATUS = {
  draft: { label: "Draft", tone: "neutral" },
  published: { label: "Published", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
} as const satisfies Record<string, { label: string; tone: Tone }>;

export const AUDIENCES = {
  my_students: "My connected students only",
  public: "Everyone signed in to PreLaw Advisor",
} as const;
export const AUDIENCE_KEYS = ["my_students", "public"] as const;

export const RESOURCE_KINDS = {
  guide: "Guide",
  worksheet: "Worksheet",
  link: "Link",
  video: "Video",
  template: "Template",
  other: "Other",
} as const;
export const RESOURCE_KIND_KEYS = [
  "guide",
  "worksheet",
  "link",
  "video",
  "template",
  "other",
] as const;

export const NOTE_VISIBILITY = {
  advisor_only: "Only me",
  shared_with_student: "Shared with the student",
} as const;

export const REPORT_METRICS = {
  students: "Connected students",
  sharing: "Students sharing each category",
  lsat_band: "Highest official LSAT (students sharing LSAT history)",
  application_status: "Students with at least one application in each status",
  appointments: "Students with at least one appointment in each status",
} as const;

export function labelOf<T extends Record<string, string | { label: string }>>(
  map: T,
  key: string,
): string {
  const v = (map as Record<string, string | { label: string }>)[key];
  if (v === undefined) return key;
  return typeof v === "string" ? v : v.label;
}
