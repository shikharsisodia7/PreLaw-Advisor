import { z } from "zod";
import { SOURCE_TYPES } from "@/db/schema/opportunities";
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
  TERMS,
  UNDERGRAD_ELIGIBLE,
  WORK_MODES,
} from "./labels";
import { hostOf, isValidHttpUrl, programKey, urlKey } from "./normalize";

/*
 * Curated, human-read listings kept in versioned files (src/ingest/opportunities/curated/*.json)
 * and loaded by `npm run data:opportunities -- curated`. Every entry records the official page a
 * reviewer read in a session (HTTP status, final URL, time) and a verbatim evidence excerpt from
 * that page; the loader refuses an entry whose excerpt it cannot find on the page again.
 *
 * Pure: shared by the loader, the check script and the unit tests.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Job boards and aggregators are never a source: a listing must come from the organization's
 * own page or its own application system (USAJOBS, its Greenhouse/Lever/Workday board, or a
 * government's NEOGOV page).
 */
export const NON_OFFICIAL_HOSTS = [
  "indeed.com",
  "linkedin.com",
  "joinhandshake.com",
  "handshake.com",
  "glassdoor.com",
  "ziprecruiter.com",
  "simplyhired.com",
  "monster.com",
  "careerbuilder.com",
  "idealist.org",
  "psjd.org",
  "lawcrossing.com",
  "internships.com",
  "chegg.com",
  "wayup.com",
  "lsac.org",
] as const;

export function isNonOfficialHost(raw: string | null | undefined): boolean {
  const h = hostOf(raw);
  return !!h && NON_OFFICIAL_HOSTS.some((b) => h === b || h.endsWith(`.${b}`));
}

const text = (max: number) => z.string().trim().min(1).max(max);
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((s) => s || null);
const url = z
  .string()
  .trim()
  .max(1000)
  .refine(isValidHttpUrl, "must be a full http(s) URL")
  .refine((u) => !isNonOfficialHost(u), "job boards, aggregators and LSAC are not sources");
const isoDate = z.string().regex(DATE_RE, "use YYYY-MM-DD");
const practiceAreaSlugSchema = z.string().regex(/^[a-z0-9-]{2,80}$/);

export const curatedSourceSchema = z.object({
  organization: text(200),
  name: text(200),
  url,
  sourceType: z.enum(SOURCE_TYPES),
  /** 1 = the organization's own official page. Curated sources are always 1–3. */
  authorityLevel: z.number().int().min(1).max(3),
  automatedAccess: z.enum(AUTOMATED_ACCESS),
  termsNote: optText(1000),
  verificationFrequencyDays: z.number().int().min(7).max(365).default(30),
  /** What was checked when the source was added (stored in the source's notes). */
  checked: text(1500),
});
export type CuratedSource = z.output<typeof curatedSourceSchema>;

const curatedListingFields = z.object({
  organization: text(200),
  title: text(200),
  /** In the reviewer's own words, 1–5 sentences. Never copied marketing text. */
  description: z.string().trim().min(40).max(1500),
  category: z.enum(OPPORTUNITY_CATEGORIES),
  employerType: z.enum(EMPLOYER_TYPES),
  city: optText(100),
  state: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable()
    .optional()
    .transform((s) => s ?? null),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .default("US"),
  workMode: z.enum(WORK_MODES),
  compensation: z.enum(COMPENSATIONS),
  compensationText: optText(500),
  terms: z.array(z.enum(TERMS)).max(4).default([]),
  commitment: z.enum(COMMITMENTS),
  eligibilityText: optText(1500),
  classYears: z.array(z.enum(CLASS_YEARS)).max(6).default([]),
  undergradEligible: z.enum(UNDERGRAD_ELIGIBLE),
  majorRequirements: optText(600),
  experienceRequirements: optText(600),
  deadlineKind: z.enum(DEADLINE_KINDS),
  deadline: isoDate
    .nullable()
    .optional()
    .transform((s) => s ?? null),
  /** The deadline wording exactly as the page gives it. */
  deadlineText: optText(300),
  /** The cycle the page names ("Summer 2027"), or null. */
  cycle: optText(60),
  recurrence: z.enum(RECURRENCES),
  availability: z.enum(AVAILABILITIES),
  applicationUrl: url
    .nullable()
    .optional()
    .transform((s) => s ?? null),
  /** The official page that was read. Its source must be in the same file (by urlKey). */
  sourceUrl: url,
  /** Verbatim text from the page (normalized comparison), 20–300 characters. */
  evidenceExcerpt: z.string().trim().min(20).max(300),
  /** The day a person read the page. */
  readOn: isoDate,
  fetch: z.object({
    httpStatus: z.number().int().min(200).max(299),
    finalUrl: url,
    retrievedAt: z.string().datetime({ offset: true }),
  }),
  /** What the reviewer read, stored with the verification. */
  reviewNote: text(800),
  practiceAreas: z.array(practiceAreaSlugSchema).max(5).default([]),
});

type ListingFields = z.output<typeof curatedListingFields>;
type Issue = [path: string, message: string];

/** The page's own wording each choice needs (deadline, pay, undergraduate eligibility). */
function wordingIssues(v: ListingFields): Issue[] {
  const out: Issue[] = [];
  if (v.deadlineKind === "fixed" && !v.deadline) out.push(["deadline", "fixed needs a date"]);
  if (v.deadlineKind !== "fixed" && v.deadline)
    out.push(["deadline", "date needs deadlineKind fixed"]);
  if (v.deadlineKind === "fixed" && !v.deadlineText)
    out.push(["deadlineText", "a fixed deadline needs the page's wording"]);
  if (v.compensation === "not_published" && v.compensationText)
    out.push([
      "compensationText",
      "compensation text needs a compensation other than not_published",
    ]);
  if ((v.compensation === "paid" || v.compensation === "stipend") && !v.compensationText)
    out.push(["compensationText", "paid or stipend needs the page's wording"]);
  if (v.undergradEligible === "yes" && !v.eligibilityText)
    out.push(["eligibilityText", "say what the page says about undergraduates"]);
  return out;
}

/** Place and timing: a state for U.S. listings, the open cycle, and no passed deadline. */
function placeAndTimingIssues(v: ListingFields): Issue[] {
  const out: Issue[] = [];
  if (v.country === "US" && !v.state && v.workMode !== "remote")
    out.push(["state", "a U.S. listing that is not remote needs a state"]);
  if (v.recurrence === "recurring" && v.availability === "accepting" && !v.cycle)
    out.push(["cycle", "an accepting recurring program needs the open cycle"]);
  if (v.availability === "accepting" && v.deadlineKind === "fixed" && v.deadline! < v.readOn)
    out.push(["availability", "a passed deadline cannot be accepting"]);
  if (v.deadlineKind === "fixed" && v.deadline! < v.readOn)
    out.push([
      "deadline",
      "the deadline had passed when read: record not_published with the wording in deadlineText",
    ]);
  return out;
}

export const curatedListingSchema = curatedListingFields.superRefine((v, ctx) => {
  for (const [path, message] of [...wordingIssues(v), ...placeAndTimingIssues(v)])
    ctx.addIssue({ code: "custom", path: [path], message });
});
export type CuratedListing = z.output<typeof curatedListingSchema>;

export const curatedFileSchema = z
  .object({
    /** File-level batch name, also used in notes ("2026-12-federal"). */
    batch: z.string().regex(/^[a-z0-9-]{3,60}$/),
    sources: z.array(curatedSourceSchema).max(400),
    listings: z.array(curatedListingSchema).max(600),
    /** Pages looked at but not used, and why (blocked, robots, no undergraduate program…). */
    skipped: z
      .array(
        z.object({
          organization: text(200),
          url: z.string().trim().max(1000),
          reason: text(500),
        }),
      )
      .max(600)
      .default([]),
  })
  .superRefine((f, ctx) => {
    const keys = new Set(f.sources.map((s) => urlKey(s.url)));
    f.listings.forEach((l, i) => {
      if (!keys.has(urlKey(l.sourceUrl)))
        ctx.addIssue({
          code: "custom",
          path: ["listings", i, "sourceUrl"],
          message: `no source in this file for ${l.sourceUrl}`,
        });
    });
  });
export type CuratedFile = z.output<typeof curatedFileSchema>;

/** Human-readable problems for one parsed file (empty when valid). */
export function curatedProblems(raw: unknown): { ok: CuratedFile | null; problems: string[] } {
  const p = curatedFileSchema.safeParse(raw);
  if (p.success) return { ok: p.data, problems: [] };
  const listings = (raw as { listings?: { title?: string }[] })?.listings ?? [];
  return {
    ok: null,
    problems: p.error.issues.map((i) => {
      const at = i.path.join(".");
      const idx = i.path[0] === "listings" ? Number(i.path[1]) : Number.NaN;
      const title = Number.isInteger(idx) ? ` (${listings[idx]?.title ?? "?"})` : "";
      return `${at}${title}: ${i.message}`;
    }),
  };
}

/** Duplicate listings across curated files: same organization, title and cycle. */
export function curatedDuplicates(
  listings: {
    organization: string;
    title: string;
    cycle: string | null;
    applicationUrl: string | null;
    sourceUrl: string;
  }[],
): string[] {
  const seen = new Map<string, number>();
  const out: string[] = [];
  listings.forEach((l, i) => {
    const k = programKey(l);
    const prev = seen.get(k);
    if (prev === undefined) seen.set(k, i);
    else out.push(`#${i} duplicates #${prev}: ${l.organization} — ${l.title}`);
  });
  return out;
}
