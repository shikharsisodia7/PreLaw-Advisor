export type NavLink = { href: string; label: string; description: string };
export type NavGroup = { key: string; label: string; links: NavLink[] };

/** Primary navigation. Three groups keep the top level uncrowded. */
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
    key: "plan",
    label: "Plan",
    links: [
      {
        href: "/compare",
        label: "Compare Schools",
        description: "Up to four schools side by side. No winner is named.",
      },
      {
        href: "/planner",
        label: "Application Planner",
        description: "Checklists, essays, recommenders and deadlines.",
      },
      {
        href: "/costs-and-outcomes",
        label: "Costs & Outcomes",
        description: "Tuition, grants, employment and bar passage.",
      },
    ],
  },
  {
    key: "resources",
    label: "Resources",
    links: [
      {
        href: "/admissions-guide",
        label: "Admissions Guide",
        description: "How a law school application is put together.",
      },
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
    ],
  },
];

export const WORKSPACE_LINKS: { href: string; label: string }[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/saved", label: "Saved schools" },
  { href: "/applications", label: "Applications" },
  { href: "/essays", label: "Essays" },
  { href: "/recommenders", label: "Recommenders" },
  { href: "/deadlines", label: "Deadlines" },
  { href: "/documents", label: "Documents" },
  { href: "/costs", label: "Costs & offers" },
  { href: "/advisor", label: "Advisor" },
  { href: "/profile", label: "Applicant profile" },
  { href: "/settings", label: "Account settings" },
];
