import type { Metadata } from "next";
import { currentCycle } from "@/lib/cycles";
import { getSessionUser } from "@/lib/session";
import { ButtonLink } from "@/components/ui/button";
import {
  ArrowLink,
  Band,
  CTASection,
  PageMasthead,
  SectionIntro,
} from "@/components/editorial/layout";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Application planner",
  description:
    "A private workspace for law school applications: school list, checklists built from verified requirements, essays, recommenders, deadlines, documents and offers.",
};

const PARTS = [
  {
    title: "Your school list",
    body: "Save schools as you research and record where each one stands, from “researching” through “deposited”. The history of each change is kept.",
    href: "/saved",
  },
  {
    title: "An application for each school",
    body: "Each application gets a checklist built from that school’s verified requirements for the cycle. Where a requirement has not been verified, the checklist says so and points you to the school’s own instructions.",
    href: "/applications",
  },
  {
    title: "Essays, with their history",
    body: "Write a statement once, keep every version, and attach it to the schools that will receive it. Word and page limits are shown beside the draft.",
    href: "/essays",
  },
  {
    title: "Recommenders",
    body: "Record who you asked, when you asked, and which letters are still outstanding for which school.",
    href: "/recommenders",
  },
  {
    title: "Deadlines",
    body: "Official dates from the schools sit beside your own reminders. Dates are kept as dates, never shifted by a time zone, and export to your calendar.",
    href: "/deadlines",
  },
  {
    title: "Documents",
    body: "Private storage for résumés, transcripts and letters. Files are visible only to you and downloaded through links that expire.",
    href: "/documents",
  },
  {
    title: "Costs and offers",
    body: "Compare the published cost of attendance with the scholarships you are offered, and record each decision as it arrives.",
    href: "/costs",
  },
];

export default async function PlannerPage() {
  const user = await getSessionUser();
  const cycle = currentCycle();
  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Application planner" }]}
        eyebrow="Plan"
        title="One place for the whole application cycle"
        lead={`Applying to law school means keeping track of many small things for many schools at once. The planner holds them together for the ${cycle.label} cycle and the ones after it.`}
        actions={
          <>
            <ButtonLink href={user ? "/dashboard" : "/sign-up"} size="lg">
              {user ? "Open my workspace" : "Create a free workspace"}
            </ButtonLink>
            {!user ? (
              <ButtonLink href="/sign-in" size="lg" variant="secondary">
                Sign in
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <Band labelledBy="parts-h">
        <SectionIntro id="parts-h" title="What the workspace keeps" />
        <ol className="mt-10">
          {PARTS.map((p, i) => (
            <li
              key={p.title}
              className="border-rule grid gap-x-10 gap-y-2 border-t py-7 first:border-t md:grid-cols-[4rem_minmax(0,5fr)_minmax(0,7fr)]"
            >
              <span className="num text-primary font-serif text-2xl leading-none">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="font-serif text-[1.5rem] leading-tight">{p.title}</h3>
              <div>
                <p className="text-fg-muted text-[1.0625rem]">{p.body}</p>
                {user ? (
                  <ArrowLink href={p.href} className="mt-3">
                    Open
                  </ArrowLink>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </Band>

      <Band tone="fog" labelledBy="limits-h" flush innerClassName="py-12 sm:py-16">
        <div className="grid gap-x-16 gap-y-8 lg:grid-cols-2">
          <div>
            <h2 id="limits-h" className="t-h2">
              What it will not do
            </h2>
            <ul className="rule-top mt-6">
              {[
                "It never submits anything to a law school or to LSAC. You apply through the official channels.",
                "It does not estimate your chances of admission at any school.",
                "It does not tell you where to apply or which school to choose.",
                "It does not show your information to schools, recruiters or advertisers.",
              ].map((t) => (
                <li key={t} className="border-border border-b py-3.5 text-[1.0625rem]">
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="t-h2">Your information</h2>
            <div className="mt-6 space-y-4 text-[1.0625rem] leading-[1.7]">
              <p>
                Everything in your workspace is private to your account. The database itself
                enforces this, row by row, so another account cannot read your applications even by
                guessing an address.
              </p>
              <p>
                You can delete your account from Settings at any time. Doing so removes your
                profile, applications, essays and stored documents.
              </p>
              <ArrowLink href="/privacy">Read the privacy notice</ArrowLink>
            </div>
          </div>
        </div>
      </Band>

      <CTASection
        title="Begin with one school."
        actions={
          <>
            <ButtonLink href="/schools" size="lg" variant="inverse">
              Explore law schools
            </ButtonLink>
            <ButtonLink
              href={user ? "/dashboard" : "/sign-up"}
              size="lg"
              className="border-on-primary text-on-primary rounded-md border bg-transparent hover:bg-black/10"
            >
              {user ? "Open my workspace" : "Create a free workspace"}
            </ButtonLink>
          </>
        }
      >
        Save it, add it to your applications, and the checklist is built for you.
      </CTASection>
    </div>
  );
}
