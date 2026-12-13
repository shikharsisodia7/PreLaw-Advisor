import { z } from "zod";
import { STATES } from "@/lib/geo";
import {
  AUTOMATED_ACCESS,
  AVAILABILITIES,
  CLASS_YEARS,
  COMMITMENTS,
  COMPENSATIONS,
  DEADLINE_KINDS,
  EMPLOYER_TYPES,
  OPPORTUNITY_CATEGORIES,
  RECURRENCES,
  SAVED_STATUSES,
  SOURCE_TYPES,
  TERMS,
  UNDERGRAD_ELIGIBLE,
  WORK_MODES,
} from "./labels";
import { isValidHttpUrl } from "./normalize";

/** Input validation for Experience Finder actions (pure; shared by actions and tests). */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const optText = (max: number) =>
  z
    .string()
    .max(max, `Keep this under ${max.toLocaleString("en-US")} characters.`)
    .optional()
    .nullable()
    .transform((s) => (s?.trim() ? s.trim() : null));

const reqText = (max: number, label: string) =>
  z
    .string({ message: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be under ${max.toLocaleString("en-US")} characters.`);

export const httpUrl = (label: string) =>
  z
    .string({ message: `${label} is required.` })
    .trim()
    .max(1000, `${label} is too long.`)
    .refine(isValidHttpUrl, `${label} must be a full http:// or https:// address.`);

export const optHttpUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(1000, `${label} is too long.`)
    .optional()
    .nullable()
    .transform((s) => s || null)
    .refine((s) => s === null || isValidHttpUrl(s), `${label} must be a full http(s) address.`);

const optDate = z
  .string()
  .optional()
  .nullable()
  .transform((s) => (s?.trim() ? s.trim() : null))
  .refine((s) => s === null || DATE_RE.test(s), "Use a date in YYYY-MM-DD form.");

const uniq = <T extends string>(values: readonly T[]) =>
  z
    .array(z.enum(values as unknown as [T, ...T[]]))
    .max(values.length)
    .transform((a) => [...new Set(a)]);

export const listingInputSchema = z
  .object({
    organization: reqText(200, "Organization"),
    title: reqText(200, "Title"),
    description: reqText(6000, "Description"),
    category: z.enum(OPPORTUNITY_CATEGORIES, { message: "Choose a category." }),
    employerType: z.enum(EMPLOYER_TYPES, { message: "Choose an employer type." }),
    city: optText(100),
    state: z
      .string()
      .optional()
      .nullable()
      .transform((s) => (s ? s.toUpperCase() : null))
      .refine((s) => s === null || s in STATES, "Unknown state."),
    country: z
      .string()
      .trim()
      .regex(/^[A-Z]{2}$/, "Use a two-letter country code.")
      .default("US"),
    workMode: z.enum(WORK_MODES),
    compensation: z.enum(COMPENSATIONS),
    compensationText: optText(500),
    terms: uniq(TERMS),
    commitment: z.enum(COMMITMENTS),
    eligibilityText: optText(3000),
    classYears: uniq(CLASS_YEARS),
    undergradEligible: z.enum(UNDERGRAD_ELIGIBLE),
    majorRequirements: optText(1000),
    experienceRequirements: optText(1000),
    deadlineKind: z.enum(DEADLINE_KINDS),
    deadline: optDate,
    deadlineText: optText(300),
    cycle: optText(60),
    recurrence: z.enum(RECURRENCES).default("unknown"),
    applicationUrl: optHttpUrl("Application URL"),
    sourceUrl: httpUrl("Source URL"),
    sourceId: z
      .string()
      .optional()
      .nullable()
      .transform((s) => s || null)
      .refine((s) => s === null || z.string().uuid().safeParse(s).success, "Unknown source."),
    sourceAuthority: z.coerce
      .number({ message: "Choose a source authority level." })
      .int()
      .min(1, "Authority runs from 1 to 8.")
      .max(8, "Authority runs from 1 to 8."),
    evidenceExcerpt: optText(2000),
    availability: z.enum(AVAILABILITIES),
    practiceAreaIds: z
      .array(z.string().uuid())
      .max(10, "Choose at most 10 areas of law.")
      .default([]),
  })
  .superRefine((v, ctx) => {
    if (v.deadlineKind === "fixed" && !v.deadline)
      ctx.addIssue({
        code: "custom",
        path: ["deadline"],
        message: "A fixed deadline needs its date (YYYY-MM-DD).",
      });
    if (v.deadlineKind !== "fixed" && v.deadline)
      ctx.addIssue({
        code: "custom",
        path: ["deadline"],
        message: "Choose “Fixed date” to record a deadline date, or clear the date.",
      });
    if (v.compensation === "not_published" && v.compensationText)
      ctx.addIssue({
        code: "custom",
        path: ["compensationText"],
        message: "Compensation details need a compensation type other than “Not published”.",
      });
  });
export type ListingInput = z.output<typeof listingInputSchema>;

/** "I read the official application page on <date>" — required to mark a listing verified. */
export const verificationConfirmSchema = z.object({
  confirmRead: z.literal(true, {
    message: "Confirm that you read the official application page.",
  }),
  readOn: z.string().regex(DATE_RE, "Give the date you read the page (YYYY-MM-DD)."),
});

export const sourceInputSchema = z.object({
  organization: reqText(200, "Organization"),
  name: reqText(200, "Page name"),
  url: httpUrl("URL"),
  sourceType: z.enum(SOURCE_TYPES, { message: "Choose a source type." }),
  authorityLevel: z.coerce.number().int().min(1).max(8),
  automatedAccess: z.enum(AUTOMATED_ACCESS),
  termsNote: optText(1000),
  verificationFrequencyDays: z.coerce
    .number()
    .int()
    .min(1, "Check at least once a year (1–365 days).")
    .max(365, "Check at least once a year (1–365 days)."),
  active: z.boolean(),
  notes: optText(2000),
});
export type SourceInput = z.output<typeof sourceInputSchema>;

export const suggestionSchema = z.object({
  url: httpUrl("The link"),
  organization: optText(200),
  title: optText(200),
  notes: optText(2000),
});

export const savedUpdateSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(SAVED_STATUSES),
  notes: optText(2000),
  /** The student's own target date (date-only). */
  ownDeadline: optDate,
  /** When the student applied (date-only). */
  appliedOn: optDate,
});

export const manualCheckSchema = z.object({
  opportunityId: z.string().uuid(),
  result: z.enum(["confirmed", "changed", "closed", "not_found"]),
  note: optText(2000),
});

export const candidateDecisionSchema = z
  .object({
    candidateId: z.string().uuid(),
    decision: z.enum(["in_review", "needs_info", "rejected", "duplicate"]),
    note: optText(2000),
    duplicateOfOpportunityId: z
      .string()
      .optional()
      .nullable()
      .transform((s) => s || null)
      .refine((s) => s === null || z.string().uuid().safeParse(s).success, "Unknown listing."),
    duplicateOfCandidateId: z
      .string()
      .optional()
      .nullable()
      .transform((s) => s || null)
      .refine((s) => s === null || z.string().uuid().safeParse(s).success, "Unknown candidate."),
  })
  .superRefine((v, ctx) => {
    if ((v.decision === "rejected" || v.decision === "needs_info") && !v.note)
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "Add a note saying why, so the next reviewer can follow it.",
      });
    if (v.decision === "duplicate" && !v.duplicateOfOpportunityId && !v.duplicateOfCandidateId)
      ctx.addIssue({
        code: "custom",
        path: ["duplicateOfOpportunityId"],
        message: "Say which listing or candidate this duplicates.",
      });
  });
