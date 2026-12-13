export type NavLink = { href: string; label: string; description: string };
export type NavGroup = {
  key: string;
  label: string;
  /** A shorter label for narrower desktop widths (the full label is still read aloud). */
  short?: string;
  links: NavLink[];
};

/** The law school directory: the first item of the primary navigation, a plain link. */
export const DIRECTORY_LINK = { href: "/schools", label: "Find law schools" } as const;

/**
 * Primary navigation, organized around the applicant's journey the way application portals do:
 * find schools, learn about the field, prepare, apply and pay. Every destination is also listed
 * in the footer, which works without JavaScript.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: "about",
    label: "About",
    links: [
      {
        href: "/about",
        label: "About PreLaw Advisor",
        description: "Who this is for, what it does and what it will not do.",
      },
      {
        href: "/methodology",
        label: "Data & methodology",
        description: "Where every figure comes from and how current it is.",
      },
      {
        href: "/for-advisors",
        label: "For pre-law advisors",
        description: "How advisors work with students who choose to share.",
      },
      {
        href: "/for-institutions",
        label: "For law schools & institutions",
        description: "Correct a record, read the data policy, or plan a pilot.",
      },
      {
        href: "/report",
        label: "Report an issue",
        description: "Tell us when something looks wrong.",
      },
    ],
  },
  {
    key: "explore",
    label: "Explore law",
    short: "Explore",
    links: [
      {
        href: "/areas-of-law",
        label: "Areas of law",
        description: "What lawyers in each field do, and where it is taught.",
      },
      {
        href: "/careers",
        label: "Legal careers",
        description: "Roles in and around law, with official pay and outlook.",
      },
      {
        href: "/careers/pathways",
        label: "J.D. and non-J.D. pathways",
        description: "Which roles need a law license, and which do not.",
      },
      {
        href: "/degrees",
        label: "Law degrees",
        description: "J.D. formats, joint degrees, LL.M., S.J.D. and more.",
      },
      {
        href: "/undergraduate-majors",
        label: "Undergraduate majors",
        description: "No major is required. Browse fields of study.",
      },
      {
        href: "/world",
        label: "International law schools",
        description: "Law faculties in over a hundred countries, with sources.",
      },
      {
        href: "/bar-admission",
        label: "Bar admission & MPRE",
        description: "Every U.S. jurisdiction's admitting authority and rules.",
      },
    ],
  },
  {
    key: "prepare",
    label: "Prepare for law school",
    short: "Prepare",
    links: [
      {
        href: "/lsat-guide",
        label: "LSAT & GRE guide",
        description: "Test formats, scoring and official policies.",
      },
      {
        href: "/lsat",
        label: "LSAT Center",
        description: "Log official and practice scores and plan your study.",
      },
      {
        href: "/experience",
        label: "Experience Finder",
        description: "Verified internships, research and volunteer roles.",
      },
      {
        href: "/resources",
        label: "Resource library",
        description: "Official guides from the ABA, LSAC, NCBE and more.",
      },
      {
        href: "/activities",
        label: "Activities & résumé",
        description: "Record your experience and print a résumé.",
      },
    ],
  },
  {
    key: "apply",
    label: "Apply to law school",
    short: "Apply",
    links: [
      {
        href: "/admissions-guide",
        label: "Admissions guide",
        description: "How a law school application is put together.",
      },
      {
        href: "/planner",
        label: "Application planner",
        description: "Checklists, essays, recommenders and deadlines.",
      },
      {
        href: "/compare",
        label: "Compare schools",
        description: "Up to four schools side by side. No winner is named.",
      },
      {
        href: "/applications",
        label: "My applications",
        description: "One record and checklist for every school you apply to.",
      },
      {
        href: "/deadlines",
        label: "Deadlines & calendar",
        description: "Every date in one calendar you can export.",
      },
    ],
  },
  {
    key: "pay",
    label: "Pay for law school",
    short: "Pay",
    links: [
      {
        href: "/scholarships",
        label: "Scholarship Finder",
        description: "Verified outside scholarships, with deadlines and sources.",
      },
      {
        href: "/costs-and-outcomes",
        label: "Costs & outcomes",
        description: "Tuition, grants, employment and bar passage.",
      },
      {
        href: "/finances",
        label: "Financial planning",
        description: "Cost and borrowing scenarios with your own assumptions.",
      },
      {
        href: "/costs",
        label: "Compare aid offers",
        description: "Set scholarship offers side by side.",
      },
    ],
  },
];

/** Audience menus in the utility bar, as application portals offer counselors and colleges. */
export const UTILITY_GROUPS: NavGroup[] = [
  {
    key: "advisors",
    label: "For pre-law advisors",
    links: [
      {
        href: "/for-advisors",
        label: "Working with students",
        description: "What advisors can see, and how students grant it.",
      },
      {
        href: "/advisor-portal",
        label: "Advisor portal",
        description: "Your roster, notes, appointments and reports.",
      },
      {
        href: "/resources?audience=advisors",
        label: "Resources for advisors",
        description: "Official guides and advising organizations.",
      },
    ],
  },
  {
    key: "institutions",
    label: "For law schools & institutions",
    links: [
      {
        href: "/for-institutions",
        label: "Institutions overview",
        description: "Data policy, corrections and pilot readiness.",
      },
      {
        href: "/report",
        label: "Correct a school record",
        description: "Send a correction with the official source.",
      },
      {
        href: "/methodology#missing",
        label: "Data coverage",
        description: "What is verified, missing or not published.",
      },
    ],
  },
];

export type WorkspaceLink = {
  href: string;
  label: string;
  exact?: boolean;
  /** A public explorer: it opens outside the workspace shell. */
  explorer?: boolean;
};
export type WorkspaceGroup = {
  key: string;
  label: string;
  /** The portal tab that opens the section. */
  href: string;
  /** One line under the section title in the sidebar. */
  description: string;
  links: WorkspaceLink[];
  /** Sections reached only from the account menu are not shown as tabs. */
  tab?: boolean;
};

/**
 * The signed-in portal, organized around a pre-law applicant's journey. Each section is a tab in
 * the portal tab bar; its pages are listed in the section sidebar, where pages the student fills
 * in carry a completion mark or a count.
 */
export const WORKSPACE_GROUPS: WorkspaceGroup[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    description: "What to do next, across every part of your application.",
    links: [
      { href: "/dashboard", label: "Overview" },
      { href: "/notifications", label: "Notifications" },
    ],
  },
  {
    key: "schools",
    label: "My Schools",
    href: "/saved",
    description: "The law schools you are researching and comparing.",
    links: [
      { href: "/saved", label: "Saved schools" },
      { href: "/schools", label: "Explore law schools", explorer: true },
      { href: "/compare", label: "Compare schools", explorer: true },
    ],
  },
  {
    key: "applications",
    label: "My Applications",
    href: "/applications",
    description: "One record and checklist for every school you apply to.",
    links: [
      { href: "/applications", label: "Application overview", exact: true },
      { href: "/essays", label: "Essays & statements" },
      { href: "/recommenders", label: "Recommenders" },
      { href: "/documents", label: "Documents" },
      { href: "/deadlines", label: "Deadlines & calendar" },
      { href: "/interviews", label: "Interview preparation" },
    ],
  },
  {
    key: "lsat",
    label: "LSAT Center",
    href: "/lsat",
    description: "Official and practice scores, kept apart, with your study plan.",
    links: [
      { href: "/lsat", label: "LSAT overview", exact: true },
      { href: "/lsat/scores", label: "Score history" },
      { href: "/lsat/analytics", label: "Score analytics" },
      { href: "/lsat/journal", label: "Wrong-answer journal" },
      { href: "/lsat/study", label: "Study planner" },
      { href: "/lsat/target", label: "Target score" },
      { href: "/lsat/schools", label: "Score vs. schools" },
      { href: "/lsat/gre", label: "GRE history" },
      { href: "/lsat/report", label: "Printable report" },
    ],
  },
  {
    key: "preparation",
    label: "Preparation",
    href: "/profile",
    description: "Your academic record, interests and legal experience.",
    links: [
      { href: "/profile", label: "Applicant profile" },
      { href: "/activities", label: "Activities & experience" },
      { href: "/saved-opportunities", label: "Saved opportunities" },
      { href: "/experience", label: "Experience Finder", explorer: true },
    ],
  },
  {
    key: "career",
    label: "Careers & Bar",
    href: "/bar-planning",
    description: "Where a law degree leads, and what each bar requires.",
    links: [
      { href: "/bar-planning", label: "Bar & MPRE planning" },
      { href: "/careers", label: "Legal careers", explorer: true },
    ],
  },
  {
    key: "finances",
    label: "Finances",
    href: "/finances",
    description: "Cost scenarios, aid offers and outside scholarships you are tracking.",
    links: [
      { href: "/finances", label: "Cost scenarios" },
      { href: "/costs", label: "Offers & cost calculator" },
      { href: "/saved-scholarships", label: "Saved scholarships" },
      { href: "/scholarships", label: "Scholarship Finder", explorer: true },
    ],
  },
  {
    key: "advising",
    label: "Advising",
    href: "/advising",
    description: "Advisors you choose, what you share with them, and the AI advisor.",
    links: [
      { href: "/advisor", label: "AI advisor" },
      { href: "/advising", label: "My advisors", exact: true },
      { href: "/advising/sharing", label: "Privacy & sharing" },
      { href: "/advising/appointments", label: "Appointments" },
      { href: "/advising/events", label: "Events" },
      { href: "/advising/resources", label: "Advising resources" },
      { href: "/saved-resources", label: "Saved resources" },
      { href: "/resources", label: "Resource Library", explorer: true },
    ],
  },
  {
    key: "account",
    label: "Account",
    href: "/settings",
    description: "Sign-in, email and data controls.",
    tab: false,
    links: [{ href: "/settings", label: "Account settings" }],
  },
];

/** Hubs listed in the mobile menu; the full list is in the section sidebar. */
export const WORKSPACE_LINKS: { href: string; label: string }[] = [
  ...WORKSPACE_GROUPS.filter((g) => g.tab !== false).map((g) => ({ href: g.href, label: g.label })),
  { href: "/settings", label: "Account settings" },
];

export type SidebarMark = "complete" | "started" | "empty";
/** Real, student-entered state shown beside sidebar links. */
export type SidebarState = {
  /** Open notifications (overdue items and reminders), for the portal tab bar. */
  alerts: number;
  marks: Record<string, SidebarMark>;
  counts: Record<string, number>;
  applications: {
    id: string;
    schoolName: string;
    done: number;
    applicable: number;
    label: string;
  }[];
};

/** Active-state rule shared by the sidebar and tests. */
export function isActiveLink(pathname: string, link: WorkspaceLink): boolean {
  if (link.exact) return pathname === link.href;
  return pathname === link.href || pathname.startsWith(`${link.href}/`);
}

/** The workspace section a path belongs to (the first section with a matching link). */
export function sectionFor(
  pathname: string,
  groups: WorkspaceGroup[] = WORKSPACE_GROUPS,
): WorkspaceGroup | null {
  // Section membership ignores `exact`: /applications/<id> belongs to My Applications even
  // though the overview link itself is only current on /applications.
  for (const g of groups)
    for (const l of g.links)
      if (!l.explorer && (pathname === l.href || pathname.startsWith(`${l.href}/`))) return g;
  return null;
}
