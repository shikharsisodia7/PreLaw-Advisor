import {
  type AutoCheckResult,
  type Availability,
  type CandidateOrigin,
  type CandidateStatus,
  type Commitment,
  type Compensation,
  type DeadlineKind,
  type EmployerType,
  type FetchStatus,
  type OpportunityCategory,
  type PublicationStatus,
  type Recurrence,
  type SavedOpportunityStatus,
  type ReviewAction,
  type SourceType,
  type VerificationResult,
  type WorkMode,
} from "@/db/schema/opportunities";

/*
 * Labels for the Experience Finder. Category descriptions are definitions of the kind of
 * experience, not claims about any program; a listing's own facts come only from its
 * verified official page.
 */

export { EMPLOYER_TYPES, OPPORTUNITY_CATEGORIES, SOURCE_TYPES } from "@/db/schema/opportunities";

export const CATEGORY_LABELS: Record<OpportunityCategory, string> = {
  law_firm_internship: "Law firm internship",
  undergraduate_legal_internship: "Undergraduate legal internship",
  paralegal: "Paralegal role",
  legal_assistant: "Legal assistant role",
  judicial_internship: "Judicial internship",
  court_internship: "Court internship",
  prosecutor_internship: "Prosecutor's office internship",
  public_defender_internship: "Public defender internship",
  government_internship: "Government internship",
  congressional_internship: "Congressional internship",
  legislative_internship: "State legislative internship",
  legal_aid_volunteer: "Legal aid volunteering",
  human_rights: "Human rights",
  civil_rights: "Civil rights",
  public_interest: "Public interest",
  policy_research: "Policy research",
  undergraduate_research: "Undergraduate research",
  law_school_summer_program: "Law school summer program",
  attorney_shadowing: "Attorney shadowing",
  mentorship: "Mentorship program",
  mock_trial: "Mock trial",
  debate: "Debate",
  prelaw_society: "Prelaw society",
  legal_technology: "Legal technology",
  compliance_internship: "Compliance internship",
  regulatory_affairs: "Regulatory affairs",
  summer_fellowship: "Summer fellowship",
  prelaw_pipeline: "Pre-law pipeline program",
  court_volunteer: "Court volunteer program",
  other: "Other",
};

/** What each category means on this site (definitions only, used by the browse explainer). */
export const CATEGORY_DESCRIPTIONS: Record<OpportunityCategory, string> = {
  law_firm_internship: "Work inside a private law firm, usually supporting attorneys and staff.",
  undergraduate_legal_internship:
    "Legal-setting internships that the host describes as open to undergraduates.",
  paralegal: "Paid or unpaid paralegal positions an employer opens to students or new graduates.",
  legal_assistant: "Administrative and case-support roles in a legal office.",
  judicial_internship: "Internships in a judge's chambers or a court's judicial offices.",
  court_internship: "Internships in a court's administrative, clerk or public-information offices.",
  prosecutor_internship:
    "Internships in a district attorney's or U.S. Attorney's office supporting prosecutors.",
  public_defender_internship:
    "Internships with a public defender office supporting the defense of clients.",
  government_internship: "Internships with a government agency or department.",
  congressional_internship: "Internships in a member, committee or leadership office of Congress.",
  legislative_internship: "Internships with a state legislature or its members.",
  legal_aid_volunteer: "Volunteer or intern roles with organizations that give free legal help.",
  human_rights: "Work with organizations focused on human rights.",
  civil_rights: "Work with organizations focused on civil rights and civil liberties.",
  public_interest: "Work with nonprofit or public interest legal organizations.",
  policy_research: "Research and writing roles on law and public policy.",
  undergraduate_research: "Research positions on legal topics open to undergraduates.",
  law_school_summer_program:
    "Programs run by law schools or law-school organizations for prospective law students.",
  attorney_shadowing: "Short programs to observe attorneys at work.",
  mentorship: "Structured programs that pair students with lawyers or law students.",
  mock_trial: "Competitive mock trial programs and teams.",
  debate: "Debate programs and competitions.",
  prelaw_society: "Student prelaw societies and their programs.",
  legal_technology: "Roles where law and technology meet.",
  compliance_internship: "Internships in an organization's compliance function.",
  regulatory_affairs: "Roles working with government regulation and regulators.",
  summer_fellowship: "Structured summer fellowships with a legal or policy focus.",
  prelaw_pipeline:
    "Programs that prepare undergraduates for law school: workshops, LSAT preparation, mentoring and application support.",
  court_volunteer:
    "Volunteer programs run by or for courts, such as self-help centers and court-appointed advocate programs.",
  other: "Experiences that do not fit another category.",
};

export const EMPLOYER_TYPE_LABELS: Record<EmployerType, string> = {
  law_firm: "Law firm",
  court: "Court",
  government: "Government agency",
  prosecutor: "Prosecutor's office",
  public_defender: "Public defender",
  legislature: "Legislature",
  nonprofit: "Nonprofit",
  legal_aid: "Legal aid organization",
  university: "University",
  law_school: "Law school",
  corporation: "Company",
  bar_association: "Bar association",
  other: "Other",
};

export const WORK_MODES = ["in_person", "remote", "hybrid", "unknown"] as const;
export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  in_person: "In person",
  remote: "Remote",
  hybrid: "Hybrid",
  unknown: "Not published",
};

export const COMPENSATIONS = [
  "paid",
  "unpaid",
  "stipend",
  "academic_credit",
  "varies",
  "not_published",
] as const;
export const COMPENSATION_LABELS: Record<Compensation, string> = {
  paid: "Paid",
  unpaid: "Unpaid",
  stipend: "Stipend",
  academic_credit: "Academic credit",
  varies: "Varies",
  not_published: "Not published",
};

export const COMMITMENTS = ["full_time", "part_time", "varies", "unknown"] as const;
export const COMMITMENT_LABELS: Record<Commitment, string> = {
  full_time: "Full time",
  part_time: "Part time",
  varies: "Varies",
  unknown: "Not published",
};

export const TERMS = ["summer", "fall", "winter", "spring"] as const;
export type Term = (typeof TERMS)[number];
export const TERM_LABELS: Record<Term, string> = {
  summer: "Summer",
  fall: "Fall",
  winter: "Winter",
  spring: "Spring",
};

export const CLASS_YEARS = [
  "first_year",
  "sophomore",
  "junior",
  "senior",
  "graduate",
  "recent_graduate",
] as const;
export type ClassYear = (typeof CLASS_YEARS)[number];
export const CLASS_YEAR_LABELS: Record<ClassYear, string> = {
  first_year: "First-year",
  sophomore: "Sophomore",
  junior: "Junior",
  senior: "Senior",
  graduate: "Graduate student",
  recent_graduate: "Recent graduate",
};

export const UNDERGRAD_ELIGIBLE = ["yes", "no", "unclear"] as const;
export const UNDERGRAD_LABELS: Record<(typeof UNDERGRAD_ELIGIBLE)[number], string> = {
  yes: "Open to undergraduates",
  no: "Not open to undergraduates",
  unclear: "Undergraduate eligibility not stated",
};

export const DEADLINE_KINDS = ["fixed", "rolling", "not_published"] as const;
export const DEADLINE_KIND_LABELS: Record<DeadlineKind, string> = {
  fixed: "Fixed date",
  rolling: "Rolling",
  not_published: "Not published",
};

export const RECURRENCES = ["recurring", "one_time", "unknown"] as const;
export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  recurring: "Recurring program (runs each cycle)",
  one_time: "One-time posting",
  unknown: "Not stated",
};

export const AVAILABILITIES = ["accepting", "upcoming", "closed", "unknown"] as const;
export const AVAILABILITY_LABELS: Record<Availability, string> = {
  accepting: "Accepting applications",
  upcoming: "Not yet open",
  closed: "Closed",
  unknown: "Not verified",
};

export const PUBLICATION_LABELS: Record<PublicationStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  published: "Published",
  unpublished: "Unpublished",
  rejected: "Rejected",
  archived: "Archived",
};

export const CANDIDATE_STATUS_LABELS: Record<CandidateStatus, string> = {
  new: "New",
  in_review: "In review",
  needs_info: "Needs information",
  approved: "Approved",
  rejected: "Rejected",
  duplicate: "Duplicate",
};

export const CANDIDATE_ORIGIN_LABELS: Record<CandidateOrigin, string> = {
  discovery: "Found by registry discovery",
  student_suggestion: "Suggested by a student",
  admin_entry: "Entered by a reviewer",
  reverification: "Raised by re-verification",
};

export const FETCH_STATUS_LABELS: Record<FetchStatus, string> = {
  ok: "Page fetched",
  not_found: "Page not found",
  blocked_robots: "robots.txt disallows fetching",
  blocked: "Site blocked the request",
  error: "Fetch failed",
  skipped: "Not fetched (manual review only)",
};

export const VERIFICATION_RESULT_LABELS: Record<VerificationResult, string> = {
  confirmed: "Confirmed",
  changed: "Page changed",
  closed: "Closed",
  not_found: "Page not found",
  fetch_failed: "Fetch failed",
  blocked: "Blocked",
};

export const REVIEW_ACTION_LABELS: Record<ReviewAction, string> = {
  candidate_created: "Candidate created",
  marked_duplicate: "Marked duplicate",
  needs_info: "Needs information",
  rejected: "Rejected",
  approved: "Approved",
  edited: "Edited",
  verified: "Verified",
  published: "Published",
  unpublished: "Unpublished",
  reverified: "Re-verification recorded",
  marked_closed: "Marked closed",
  reopened: "Reopened",
  archived: "Archived",
  note: "Note",
  report_received: "Student report received",
  edit_proposed: "Edit proposed (awaiting administrator)",
  edit_approved: "Proposed edit approved",
  edit_rejected: "Proposed edit rejected",
  expired: "Closed automatically (deadline passed)",
};

/**
 * What an automated fetch found. Shown to reviewers as "Last automatic check", never as a
 * verification: only a person reading the page verifies a listing.
 */
export const AUTO_CHECK_RESULT_LABELS: Record<AutoCheckResult, string> = {
  confirmed: "Page reachable; recorded excerpt still present",
  changed: "Page reachable; recorded excerpt no longer found",
  not_found: "Page not found",
  fetch_failed: "Fetch failed",
  blocked: "Blocked (robots.txt or access denied)",
};

export const SAVED_STATUSES = [
  "interested",
  "applying",
  "applied",
  "interviewing",
  "offer",
  "accepted",
  "not_selected",
  "not_pursuing",
] as const satisfies readonly SavedOpportunityStatus[];
export type SavedStatus = (typeof SAVED_STATUSES)[number];
export const SAVED_STATUS_LABELS: Record<SavedStatus, string> = {
  interested: "Interested",
  applying: "Preparing an application",
  applied: "Applied",
  interviewing: "Interviewing",
  offer: "Offer received",
  accepted: "Accepted",
  not_selected: "Not selected",
  not_pursuing: "Not pursuing",
};
/** Statuses after which the listing's own deadline no longer matters to the student. */
export const SAVED_DONE_STATUSES: readonly SavedStatus[] = [
  "applied",
  "interviewing",
  "offer",
  "accepted",
  "not_selected",
  "not_pursuing",
];

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  employer_page: "Employer's own page",
  court: "Court",
  government: "Government",
  legislature: "Legislature",
  university: "University",
  nonprofit: "Nonprofit",
  bar_association: "Bar association",
  aggregator: "Aggregator",
  other: "Other",
};

export const AUTOMATED_ACCESS = ["allowed", "disallowed", "unknown"] as const;
export type AutomatedAccess = (typeof AUTOMATED_ACCESS)[number];
export const AUTOMATED_ACCESS_LABELS: Record<AutomatedAccess, string> = {
  allowed: "Allowed (robots.txt checked)",
  disallowed: "Not allowed — manual review only",
  unknown: "Unknown — manual review only",
};

/** Source authority scale (1 = most authoritative). Shown beside every listing's source. */
export const AUTHORITY_LABELS: Record<number, string> = {
  1: "The organization's own official program page",
  2: "The organization's official job board or application system",
  3: "Another official page of the same organization",
  4: "A government or court directory that lists the program",
  5: "A university career office or law school page about the program",
  6: "A professional association or bar association listing",
  7: "A reputable third-party job board",
  8: "A clearly labeled secondary source",
};

export function authorityLabel(level: number | null | undefined): string {
  if (!level) return "Not recorded";
  return AUTHORITY_LABELS[level] ?? `Level ${level}`;
}

/** Look up a label, falling back to a readable form of the key (never an empty string). */
export function labelOf<K extends string>(map: Record<K, string>, key: string | null | undefined) {
  if (!key) return "Not published";
  return (map as Record<string, string>)[key] ?? key.replaceAll("_", " ");
}
