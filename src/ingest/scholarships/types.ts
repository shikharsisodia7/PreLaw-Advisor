import {
  AUDIENCE_STAGES,
  GEOGRAPHY_SCOPES,
  RECORDED_AVAILABILITY,
  RECURRENCES,
  SCHOLARSHIP_DEADLINE_KINDS,
  SPONSOR_TYPES,
  type AudienceStage,
  type GeographyScope,
  type RecordedAvailability,
  type ScholarshipRecurrence as Recurrence,
  type ScholarshipDeadlineKind,
  type ScholarshipEvidence,
  type SponsorType,
} from "@/db/schema/scholarships";
import { STATES } from "@/lib/geo";

/**
 * One scholarship as a reviewer read it on the provider's own page. The seed file
 * (`seed.ts`) is the versioned source of truth for the catalog; `npm run data:scholarships`
 * makes the table match it without deleting anything.
 */
export type ScholarshipSeed = {
  slug: string;
  name: string;
  provider: string;
  sponsorType: SponsorType;
  sourceUrl: string;
  applicationUrl: string | null;
  amountText: string | null;
  amountMinUsd: number | null;
  amountMaxUsd: number | null;
  eligibility: string | null;
  academicRequirements: string | null;
  geographyScope: GeographyScope;
  geographyStates: string[];
  geographyNote: string | null;
  audienceStages: AudienceStage[];
  /** practice_areas slugs, only where the provider's wording clearly names the area. */
  practiceAreas: string[];
  renewable: boolean | null;
  opensOn: string | null;
  opensText: string | null;
  deadline: string | null;
  deadlineKind: ScholarshipDeadlineKind;
  deadlineText: string | null;
  deadlineCycle: string | null;
  recurrence: Recurrence | null;
  availability: RecordedAvailability;
  /** Verbatim excerpts from the provider's page, by the field they support. */
  evidence: ScholarshipEvidence;
  /** How the page was read: the project's polite crawler, or the WebFetch tool when blocked. */
  fetchMethod: "crawler" | "webfetch" | "manual";
  /** Calendar date the reviewer read the page. */
  retrievedOn: string;
  /** Prefixed with the reviewer label; what was read and anything a later reviewer should know. */
  reviewNote: string;
  /**
   * Set when the record is too uncertain to publish (for example, the page could only be read
   * through a summarizing tool). It is loaded as `pending_review` with this reason, and stays
   * off the public site until a reviewer confirms it in /admin/scholarships.
   */
  hold?: string;
};

export const SEED_REVIEWER = "Claude (AI assistant) - delegated review for the site owner";
export const SEED_REVIEW_PREFIX = `[${SEED_REVIEWER}]`;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function validDate(v: string): boolean {
  if (!DATE.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

function isHttp(v: string | null): boolean {
  if (v === null) return true;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function enumProblems(x: ScholarshipSeed): string[] {
  const p: string[] = [];
  if (!SPONSOR_TYPES.includes(x.sponsorType)) p.push("unknown sponsorType");
  if (!GEOGRAPHY_SCOPES.includes(x.geographyScope)) p.push("unknown geographyScope");
  if (!SCHOLARSHIP_DEADLINE_KINDS.includes(x.deadlineKind)) p.push("unknown deadlineKind");
  if (!RECORDED_AVAILABILITY.includes(x.availability)) p.push("unknown availability");
  if (x.recurrence !== null && !RECURRENCES.includes(x.recurrence)) p.push("unknown recurrence");
  if (!["crawler", "webfetch", "manual"].includes(x.fetchMethod)) p.push("unknown fetchMethod");
  for (const st of x.audienceStages)
    if (!AUDIENCE_STAGES.includes(st)) p.push(`unknown audience stage ${st}`);
  if (new Set(x.audienceStages).size !== x.audienceStages.length) p.push("duplicate stage");
  return p;
}

function placeProblems(x: ScholarshipSeed): string[] {
  const p: string[] = [];
  for (const st of x.geographyStates) if (!(st in STATES)) p.push(`unknown state code ${st}`);
  if (x.geographyScope === "national" && x.geographyStates.length)
    p.push("a national scholarship cannot list states");
  if (x.geographyScope !== "national" && !x.geographyStates.length && !x.geographyNote)
    p.push("a restricted scholarship needs states or a geography note");
  return p;
}

function moneyProblems(x: ScholarshipSeed): string[] {
  const p: string[] = [];
  for (const [k, v] of [
    ["amountMinUsd", x.amountMinUsd],
    ["amountMaxUsd", x.amountMaxUsd],
  ] as const)
    if (v !== null && (!Number.isInteger(v) || v < 0 || v > 1_000_000))
      p.push(`${k} must be a whole number of dollars`);
  if (x.amountMinUsd !== null && x.amountMaxUsd !== null && x.amountMinUsd > x.amountMaxUsd)
    p.push("amountMinUsd is greater than amountMaxUsd");
  if ((x.amountMinUsd !== null || x.amountMaxUsd !== null) && !x.evidence.amount)
    p.push("a dollar amount needs an amount excerpt");
  return p;
}

function dateProblems(x: ScholarshipSeed): string[] {
  const p: string[] = [];
  if (!validDate(x.retrievedOn)) p.push("retrievedOn must be YYYY-MM-DD");
  if (x.deadline !== null && !validDate(x.deadline)) p.push("deadline must be YYYY-MM-DD");
  if (x.opensOn !== null && !validDate(x.opensOn)) p.push("opensOn must be YYYY-MM-DD");
  if (x.deadlineKind === "fixed" && x.deadline === null) p.push("a fixed deadline needs a date");
  if (x.deadlineKind !== "fixed" && x.deadline !== null)
    p.push("only a fixed deadline carries a date");
  if (x.deadline !== null && !x.evidence.deadline) p.push("a deadline date needs an excerpt");
  if (x.opensOn !== null && !(x.evidence.opening || x.evidence.deadline))
    p.push("an opening date needs an excerpt");
  if (x.deadline && x.opensOn && x.opensOn > x.deadline) p.push("opensOn is after the deadline");
  return p;
}

function textProblems(x: ScholarshipSeed): string[] {
  const p: string[] = [];
  if (!SLUG.test(x.slug) || x.slug.length > 120) p.push("slug must be kebab-case (≤120)");
  if (!x.name.trim()) p.push("name missing");
  if (!x.provider.trim()) p.push("provider missing");
  if (!isHttp(x.sourceUrl) || !x.sourceUrl) p.push("sourceUrl must be http(s)");
  if (!isHttp(x.applicationUrl)) p.push("applicationUrl must be http(s)");
  if (/lsac\.org/i.test(x.sourceUrl) || /lsac\.org/i.test(x.applicationUrl ?? ""))
    p.push("lsac.org is never a source");
  const excerpts = Object.values(x.evidence).filter((v) => typeof v === "string" && v.trim());
  if (!excerpts.length) p.push("at least one evidence excerpt is required");
  if (excerpts.some((v) => v!.length > 1200)) p.push("an excerpt is longer than 1,200 characters");
  if (x.hold !== undefined && (!x.hold.trim() || x.hold.length > 500))
    p.push("hold must be a reason of 1-500 characters");
  if (!x.reviewNote.startsWith(SEED_REVIEW_PREFIX))
    p.push(`reviewNote must start with ${SEED_REVIEW_PREFIX}`);
  if (x.eligibility && !x.evidence.eligibility && !x.evidence.other)
    p.push("eligibility needs an eligibility excerpt");
  return p;
}

/** Problems with the seed (empty when it can be loaded). */
export function validateScholarshipSeed(list: readonly ScholarshipSeed[]): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  for (const x of list) {
    if (slugs.has(x.slug)) problems.push(`${x.slug}: duplicate slug`);
    slugs.add(x.slug);
    for (const msg of [
      ...textProblems(x),
      ...enumProblems(x),
      ...placeProblems(x),
      ...moneyProblems(x),
      ...dateProblems(x),
    ])
      problems.push(`${x.slug}: ${msg}`);
  }
  return problems;
}

/** The excerpts joined for the legacy single-column `evidence_excerpt`. */
export function joinedEvidence(e: ScholarshipEvidence): string | null {
  const parts = (["eligibility", "amount", "deadline", "opening", "other"] as const)
    .map((k) => e[k])
    .filter((v): v is string => !!v && !!v.trim());
  return parts.length ? parts.map((v) => `“${v.trim()}”`).join(" … ") : null;
}

/** A timestamp for a date-only verification day that stays on that day in U.S. time zones. */
export function verificationTimestamp(day: string): Date {
  return new Date(`${day}T12:00:00Z`);
}
