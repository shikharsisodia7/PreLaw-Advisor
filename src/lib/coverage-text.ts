/**
 * Plain-language explanations for values that are absent. Absence is explained from the
 * recorded coverage state (`school_coverage_states`), never filled: a blocked or unread page is
 * not evidence that something does not exist, and rolling admission is a state, not a date.
 */

/** Short label for a deadline coverage state, for tables where a sentence does not fit. */
export function deadlineAbsenceLabel(state: string | null | undefined): string {
  switch (state) {
    case "verified_rolling_no_fixed_deadline":
      return "Rolling admission, no fixed deadline";
    case "verified_not_published":
      return "No deadline published by the school";
    case "verified_not_applicable":
      return "Not admitting a new class";
    case "pending_review":
      return "Awaiting review";
    case "retrieval_blocked":
      return "School site could not be read";
    case "parse_failed":
      return "Could not be read from the school site";
    default:
      return "Not yet verified";
  }
}

/** Full sentence for when no verified deadline is shown for a cycle. */
export function deadlineAbsenceText(state: string | null | undefined, cycleLabel: string): string {
  switch (state) {
    case "verified_rolling_no_fixed_deadline":
      return `Rolling admission: the school's own pages for ${cycleLabel} describe rolling review and publish no fixed deadline. Applying earlier is generally safer; confirm on the school's site.`;
    case "verified_not_published":
      return `The school's own pages do not publish a ${cycleLabel} application deadline.`;
    case "verified_not_applicable":
      return `No ${cycleLabel} application deadline applies (for example, the school is not admitting a new class).`;
    case "pending_review":
      return `A ${cycleLabel} deadline was read from the school's site and is waiting for a reviewer. It is not shown until verified.`;
    case "retrieval_blocked":
      return `PreLaw Advisor could not read the school's admissions pages automatically, so no ${cycleLabel} deadline is shown. Check the school's website.`;
    case "parse_failed":
      return `The school's admissions pages were read, but no ${cycleLabel} deadline could be confirmed. Check the school's website.`;
    default:
      return `No verified ${cycleLabel} deadline yet. Check the school's website.`;
  }
}

/**
 * What an ABA status other than full approval means for an applicant, or null for full
 * approval. Statuses come from the ABA Council's published lists.
 */
export function accreditationExplanation(status: string): string | null {
  switch (status) {
    case "aba_provisional":
      return "Provisional approval is the ABA Council's first stage of approval for a J.D. program. The school must keep showing progress toward full compliance with the ABA Standards to become fully approved. Check the bar admission rules of the state where you plan to practice.";
    case "aba_probation":
      return "The ABA Council has placed this school on probation for not complying with one or more ABA Standards. The school remains ABA-approved while it is on probation.";
    case "aba_teach_out":
      return "The ABA Council lists this school with a teach-out plan: it is closing its J.D. program or has stopped admitting new students while enrolled students finish. Confirm with the school before applying.";
    default:
      return null;
  }
}
