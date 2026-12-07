/**
 * Personalized next steps for the dashboard. Pure and rule-based: each step is derived from
 * what the student has (or has not) entered, never from a prediction. At most `limit` steps,
 * in pathway order, so the list stays short.
 */
export type WorkspaceSummary = {
  hasProfile: boolean;
  practiceAreaInterests: number;
  officialLsatCount: number;
  practiceLsatCount: number;
  plannedLsatDate: string | null;
  hasLsatTarget: boolean;
  savedSchools: number;
  applications: number;
  essays: number;
  recommenders: number;
  savedOpportunities: number;
  upcomingDeadlines: number;
};

export type NextStep = { key: string; title: string; detail: string; href: string };

export function nextSteps(s: WorkspaceSummary, limit = 4): NextStep[] {
  const steps: NextStep[] = [];
  if (!s.hasProfile)
    steps.push({
      key: "profile",
      title: "Complete your applicant profile",
      detail:
        "Your GPA, school and goals let the planner compare against each school's published figures.",
      href: "/profile",
    });
  if (s.officialLsatCount === 0 && s.practiceLsatCount === 0 && !s.plannedLsatDate)
    steps.push({
      key: "lsat-start",
      title: "Start your LSAT record",
      detail:
        "Log a diagnostic or practice test, or a planned test date. Practice and official scores are kept apart.",
      href: "/lsat/scores",
    });
  else if (!s.hasLsatTarget)
    steps.push({
      key: "lsat-target",
      title: "Set an LSAT target",
      detail: "A target score and test date turn your study plan into weekly goals.",
      href: "/lsat/target",
    });
  if (s.practiceAreaInterests === 0)
    steps.push({
      key: "areas",
      title: "Choose areas of law you are curious about",
      detail: "Your interests show the verified programs your saved schools publish in them.",
      href: "/areas-of-law",
    });
  if (s.savedSchools === 0)
    steps.push({
      key: "schools",
      title: "Save schools to research",
      detail: "Saving a school tracks changes to its official data.",
      href: "/schools",
    });
  else if (s.applications === 0)
    steps.push({
      key: "applications",
      title: "Start an application",
      detail: "Each application gets a checklist built from the school's verified requirements.",
      href: "/saved",
    });
  if (s.applications > 0 && s.essays === 0)
    steps.push({
      key: "essays",
      title: "Draft your personal statement",
      detail: "Essays are private to you unless you share a specific one with an advisor.",
      href: "/essays",
    });
  if (s.applications > 0 && s.recommenders === 0)
    steps.push({
      key: "recommenders",
      title: "List your recommenders",
      detail: "Track who you have asked and when each letter is due.",
      href: "/recommenders",
    });
  if (s.savedOpportunities === 0)
    steps.push({
      key: "experience",
      title: "Look for legal experience",
      detail: "The Experience Finder lists only opportunities a reviewer has verified.",
      href: "/experience",
    });
  return steps.slice(0, limit);
}

/** Highest of a list of official LSAT scores, or null when none. Never mixes in practice tests. */
export function highestOfficial(scores: (number | null)[]): number | null {
  const v = scores.filter((x): x is number => typeof x === "number");
  return v.length ? Math.max(...v) : null;
}
