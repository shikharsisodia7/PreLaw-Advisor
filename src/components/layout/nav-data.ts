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

export type WorkspaceLink = { href: string; label: string; exact?: boolean };
export type WorkspaceGroup = { key: string; label: string; links: WorkspaceLink[] };

/** The signed-in workspace sidebar, grouped by stage of the pathway. */
export const WORKSPACE_GROUPS: WorkspaceGroup[] = [
  {
    key: "overview",
    label: "Overview",
    links: [{ href: "/dashboard", label: "Dashboard" }],
  },
  {
    key: "lsat",
    label: "LSAT Center",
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
    key: "applications",
    label: "Applications",
    links: [
      { href: "/saved", label: "Saved schools" },
      { href: "/applications", label: "My applications" },
      { href: "/essays", label: "Essays & statements" },
      { href: "/recommenders", label: "Recommenders" },
      { href: "/deadlines", label: "Deadlines" },
      { href: "/documents", label: "Documents" },
      { href: "/interviews", label: "Interview preparation" },
    ],
  },
  {
    key: "experience",
    label: "Experience",
    links: [
      { href: "/saved-opportunities", label: "Saved opportunities" },
      { href: "/experience", label: "Experience Finder" },
    ],
  },
  {
    key: "finances",
    label: "Financial planning",
    links: [
      { href: "/finances", label: "Cost scenarios" },
      { href: "/costs", label: "Offers & cost calculator" },
    ],
  },
  {
    key: "career",
    label: "Career development",
    links: [
      { href: "/careers", label: "Legal careers" },
      { href: "/bar-planning", label: "Bar & MPRE planning" },
    ],
  },
  {
    key: "advising",
    label: "Advising",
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
    links: [
      { href: "/profile", label: "Applicant profile" },
      { href: "/settings", label: "Account settings" },
    ],
  },
];

/** Hubs listed in the mobile menu; the full list is in the workspace sidebar. */
export const WORKSPACE_LINKS: { href: string; label: string }[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/lsat", label: "LSAT Center" },
  { href: "/applications", label: "Applications" },
  { href: "/saved-opportunities", label: "Experience" },
  { href: "/finances", label: "Financial planning" },
  { href: "/advising", label: "Advising" },
  { href: "/advisor", label: "AI advisor" },
  { href: "/profile", label: "Applicant profile" },
  { href: "/settings", label: "Account settings" },
];

/** Active-state rule shared by the sidebar and tests. */
export function isActiveLink(pathname: string, link: WorkspaceLink): boolean {
  if (link.exact) return pathname === link.href;
  return pathname === link.href || pathname.startsWith(`${link.href}/`);
}
