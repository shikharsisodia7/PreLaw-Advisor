/** Read Experience Finder forms into plain objects for the Zod schemas (no validation here). */

const s = (fd: FormData, k: string): string => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const all = (fd: FormData, k: string): string[] =>
  fd.getAll(k).filter((v): v is string => typeof v === "string" && v.length > 0);

export function listingFromForm(fd: FormData) {
  return {
    organization: s(fd, "organization"),
    title: s(fd, "title"),
    description: s(fd, "description"),
    category: s(fd, "category"),
    employerType: s(fd, "employerType"),
    city: s(fd, "city"),
    state: s(fd, "state"),
    country: s(fd, "country") || "US",
    workMode: s(fd, "workMode"),
    compensation: s(fd, "compensation"),
    compensationText: s(fd, "compensationText"),
    terms: all(fd, "terms"),
    commitment: s(fd, "commitment"),
    eligibilityText: s(fd, "eligibilityText"),
    classYears: all(fd, "classYears"),
    undergradEligible: s(fd, "undergradEligible"),
    majorRequirements: s(fd, "majorRequirements"),
    experienceRequirements: s(fd, "experienceRequirements"),
    deadlineKind: s(fd, "deadlineKind"),
    deadline: s(fd, "deadline"),
    deadlineText: s(fd, "deadlineText"),
    cycle: s(fd, "cycle"),
    recurrence: s(fd, "recurrence") || "unknown",
    applicationUrl: s(fd, "applicationUrl"),
    sourceUrl: s(fd, "sourceUrl"),
    sourceId: s(fd, "sourceId"),
    sourceAuthority: s(fd, "sourceAuthority"),
    evidenceExcerpt: s(fd, "evidenceExcerpt"),
    availability: s(fd, "availability"),
    practiceAreaIds: all(fd, "practiceAreaIds"),
  };
}

export function confirmFromForm(fd: FormData) {
  return {
    confirmRead: fd.get("confirmRead") === "on",
    readOn: s(fd, "readOn"),
  };
}

export function sourceFromForm(fd: FormData) {
  return {
    organization: s(fd, "organization"),
    name: s(fd, "name"),
    url: s(fd, "url"),
    sourceType: s(fd, "sourceType"),
    authorityLevel: s(fd, "authorityLevel"),
    automatedAccess: s(fd, "automatedAccess"),
    termsNote: s(fd, "termsNote"),
    verificationFrequencyDays: s(fd, "verificationFrequencyDays"),
    active: fd.get("active") === "on",
    notes: s(fd, "notes"),
  };
}
