import { z } from "zod";
import {
  ISSUE_CATEGORIES,
  ISSUE_STATUSES,
  type IssueCategory,
  type IssueStatus,
} from "@/db/schema/pilot";
import { safeRedirectPath } from "@/lib/safe-redirect";

/** Pure rules for issue reports: labels, validation and spam heuristics. Unit tested. */

export const ISSUE_CATEGORY_LABELS: Record<IssueCategory, string> = {
  incorrect_statistic: "A statistic looks wrong",
  outdated_deadline: "A deadline or requirement is out of date",
  missing_specialization: "A specialization, clinic or program is missing",
  incorrect_program: "A program listing is wrong",
  broken_source_link: "A source link is broken",
  website_bug: "Something on the site does not work",
  opportunity_closed: "An opportunity is closed or no longer offered",
  opportunity_incorrect: "An opportunity's details are wrong",
  other: "Other feedback",
};

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  new: "New",
  under_review: "Under review",
  resolved: "Resolved",
  duplicate: "Duplicate",
  rejected: "Rejected",
};

/** Closing a report always needs a reason a later reviewer can read. */
export const CLOSED_STATUSES: ReadonlySet<IssueStatus> = new Set([
  "resolved",
  "duplicate",
  "rejected",
]);

/** Data sections a report can point at (school profile tabs plus site areas). */
export const ISSUE_SECTIONS: Record<string, string> = {
  overview: "Overview",
  admissions: "Admissions statistics (ABA 509)",
  requirements: "Application requirements and deadlines",
  costs: "Costs and scholarships",
  outcomes: "Employment outcomes",
  bar: "Bar passage",
  programs: "Programs, clinics and certificates",
  areas: "Areas of law",
  application: "My application",
  sources: "Sources",
  directory: "Law school search",
  compare: "Comparison",
  map: "Map",
  workspace: "My workspace",
  experience: "Experience Finder",
  careers: "Legal careers",
  lsat: "LSAT Center",
  other: "Somewhere else",
};

/** Minimum time between loading the form and submitting it; bots post instantly. */
export const MIN_FILL_MS = 2500;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

export const issueReportSchema = z.object({
  category: z.enum(ISSUE_CATEGORIES, { message: "Choose what kind of problem this is." }),
  description: z
    .string()
    .trim()
    .min(10, "Describe the problem in at least 10 characters.")
    .max(4000, "Keep the description under 4,000 characters."),
  school: z
    .string()
    .trim()
    .max(120)
    .regex(/^[a-z0-9-]*$/, "Unknown school.")
    .optional(),
  section: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || v in ISSUE_SECTIONS, "Unknown section.")
    .optional(),
  field: optionalText(120),
  pagePath: optionalText(500),
  sourceUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => v === "" || isHttpUrl(v), "The source link must start with http:// or https://")
    .transform((v) => (v === "" ? null : v))
    .optional(),
});
export type IssueReportInput = z.output<typeof issueReportSchema>;

export function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return (u.protocol === "https:" || u.protocol === "http:") && !!u.hostname;
  } catch {
    return false;
  }
}

/** A same-site path only (no scheme, host or protocol-relative URL), or null. */
export function cleanPagePath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const p = safeRedirectPath(raw, "");
  return p ? p.slice(0, 500) : null;
}

/**
 * Spam heuristics. Returns a reason when the submission looks automated; such submissions are
 * dropped quietly (the form still says thank you) so bots learn nothing.
 */
export function spamReason(input: {
  honeypot?: string | null;
  startedAt?: string | null;
  now?: number;
  description: string;
}): string | null {
  if (input.honeypot && input.honeypot.trim() !== "") return "honeypot";
  const started = Number(input.startedAt);
  const now = input.now ?? Date.now();
  if (!Number.isFinite(started) || started <= 0) return "no_timestamp";
  if (now - started < MIN_FILL_MS) return "too_fast";
  if (now - started > 1000 * 60 * 60 * 24) return "stale_form";
  const links = input.description.match(/https?:\/\//gi)?.length ?? 0;
  if (links > 3) return "too_many_links";
  return null;
}

export const adminIssueUpdateSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(ISSUE_STATUSES),
    priority: z.enum(["low", "normal", "high"]),
    resolutionNote: optionalText(2000),
    duplicateOf: z.string().trim().regex(/^\d*$/, "Give the report number, e.g. 12").optional(),
    linkedCandidateChangeId: z
      .string()
      .trim()
      .refine((v) => v === "" || z.string().uuid().safeParse(v).success, "Not a review item id")
      .optional(),
    linkedRecord: optionalText(500),
    featureArea: optionalText(120),
  })
  .superRefine((v, ctx) => {
    if (CLOSED_STATUSES.has(v.status) && !v.resolutionNote)
      ctx.addIssue({
        code: "custom",
        path: ["resolutionNote"],
        message: "Closing a report needs a note saying what was checked or changed.",
      });
    if (v.status === "duplicate" && !v.duplicateOf)
      ctx.addIssue({
        code: "custom",
        path: ["duplicateOf"],
        message: "Give the number of the report this duplicates.",
      });
  });

/** Advisor feedback or transcript items entered by an administrator. */
export const feedbackItemSchema = z.object({
  origin: z.enum(["advisor_feedback", "transcript", "internal"]),
  category: z.enum(ISSUE_CATEGORIES),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(3).max(4000),
  featureArea: optionalText(120),
  pagePath: optionalText(500),
  externalRef: optionalText(300),
  school: z
    .string()
    .trim()
    .max(120)
    .regex(/^[a-z0-9-]*$/)
    .optional(),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
});
