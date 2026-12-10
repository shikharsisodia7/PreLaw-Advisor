export type NavLink = { href: string; label: string; description: string };
export type NavGroup = { key: string; label: string; links: NavLink[] };

/**
 * Public navigation. Four groups keep the top level uncrowded; every destination is also listed
 * in the footer, which works without JavaScript.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: "explore",
    label: "Explore",
    links: [
      {
        href: "/schools",
        label: "Law Schools",
        description: "Every ABA-approved J.D. program, with official figures.",
      },
      {
        href: "/compare",
        label: "Compare Schools",
        description: "Up to four schools side by side. No winner is named.",
      },
      {
        href: "/world",
        label: "World Law Schools",
        description: "Law schools in over a hundred countries, each with its source.",
      },
      {
        href: "/areas-of-law",
        label: "Areas of Law",
        description: "What lawyers in each field do, and where it is taught.",
      },
      {
        href: "/careers",
        label: "Legal Careers",
        description: "Roles in and around law, with or without a J.D.",
      },
      {
        href: "/undergraduate-majors",
        label: "Undergraduate Majors",
        description: "No major is required. Browse fields of study.",
      },
      {
        href: "/degrees",
        label: "Degrees & Program Types",
        description: "J.D. formats, joint degrees, LL.M. and more.",
      },
    ],
  },
  {
    key: "prepare",
    label: "Prepare",
    links: [
      {
        href: "/lsat-guide",
        label: "LSAT Guide",
        description: "The current test format, scoring and official policies.",
      },
      {
        href: "/experience",
        label: "Experience Finder",
        description: "Verified internships, research and volunteer roles.",
      },
      {
        href: "/admissions-guide",
        label: "Admissions Guide",
        description: "How a law school application is put together.",
      },
      {
        href: "/planner",
        label: "Application Planner",
        description: "Checklists, essays, recommenders and deadlines.",
      },
    ],
  },
  {
    key: "plan",
    label: "Plan",
    links: [
      {
        href: "/costs-and-outcomes",
        label: "Costs & Outcomes",
        description: "Tuition, grants, employment and bar passage.",
      },
      {
        href: "/bar-admission",
        label: "Bar Admission & MPRE",
        description: "Every U.S. jurisdiction's admitting authority, and the MPRE.",
      },
      {
        href: "/careers/pathways",
        label: "J.D. and Non-J.D. Pathways",
        description: "Which roles need a law license, and which do not.",
      },
    ],
  },
  {
    key: "resources",
    label: "About",
    links: [
      {
        href: "/methodology",
        label: "Data & Methodology",
        description: "Where every figure comes from and what it means.",
      },
      {
        href: "/about",
        label: "About PreLaw Advisor",
        description: "Who this is for and what it will not do.",
      },
      {
        href: "/report",
        label: "Report an Issue",
        description: "Tell us when something looks wrong.",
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
    description: "Cost scenarios with published figures and your own assumptions.",
    links: [
      { href: "/finances", label: "Cost scenarios" },
      { href: "/costs", label: "Offers & cost calculator" },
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
