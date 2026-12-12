import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { PageMasthead } from "@/components/editorial/layout";
import { ABOUT_LINKS, DocLayout, DocSection, SectionNav } from "@/components/editorial/doc";

export const metadata: Metadata = {
  title: "For pre-law advisors",
  description:
    "How pre-law advisors work with students on PreLaw Advisor: what a student can share, what an advisor can see, and how access is granted and withdrawn.",
};

const TOC = [
  { id: "how", label: "How it works" },
  { id: "see", label: "What you can see" },
  { id: "portal", label: "The advisor portal" },
  { id: "access", label: "Getting advisor access" },
  { id: "limits", label: "What it does not do" },
];

const SCOPES: [string, string][] = [
  ["Profile", "Test scores, GPA, undergraduate study and areas of interest the student entered."],
  ["LSAT", "Official and practice scores the student logged, kept apart."],
  ["Saved schools", "The student's school list and the status of each school."],
  ["Applications", "Each application's status and checklist progress."],
  ["Deadlines", "The student's own deadlines and the verified school deadlines they track."],
  ["Progress", "A summary of how far each part of the application has come."],
  ["One essay or one document", "A single item the student chooses, nothing else."],
];

export default function ForAdvisorsPage() {
  return (
    <div>
      <PageMasthead
        tone="slate"
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "For pre-law advisors" }]}
        eyebrow="For pre-law advisors"
        title="Advise the students who choose to share with you"
        lead="Students connect with you and decide, one item at a time, what you can see. You keep notes, schedule appointments and print readiness summaries for what they have shared, and nothing more."
        actions={
          <>
            <ButtonLink href="/advisor-portal">Open the advisor portal</ButtonLink>
            <ButtonLink href="/report" variant="secondary">
              Ask about advisor access
            </ButtonLink>
          </>
        }
      />
      <DocLayout
        toc={TOC}
        nav={
          <SectionNav
            title="About"
            label="About pages"
            links={ABOUT_LINKS}
            current="/for-advisors"
          />
        }
      >
        <DocSection id="how" title="How it works">
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              A student connects with you by your invite code, from the advisor directory if you
              choose to be listed, or by accepting an invitation you send to their email address.
            </li>
            <li>Connecting shares nothing. A new connection can see nothing at all.</li>
            <li>
              The student grants access one area or one item at a time, and can withdraw any grant
              whenever they like. Withdrawal takes effect immediately, and ending the connection
              withdraws every grant.
            </li>
            <li>Every grant and withdrawal is written to a log that cannot be edited.</li>
          </ol>
        </DocSection>
        <DocSection id="see" title="What you can see">
          <p>Each area a student can share, in the words the student sees when sharing it:</p>
          <dl className="border-border mt-2 divide-y border-y">
            {SCOPES.map(([k, v]) => (
              <div key={k} className="grid gap-1 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
                <dt className="font-bold">{k}</dt>
                <dd className="text-fg-muted">{v}</dd>
              </div>
            ))}
          </dl>
          <p>
            The database itself enforces this: advisors can read only shared rows and cannot change
            any student record.
          </p>
        </DocSection>
        <DocSection id="portal" title="The advisor portal">
          <ul className="list-disc space-y-2 pl-5">
            <li>A roster of connected students with what each has shared.</li>
            <li>Private notes, appointments with time zones, events with registration.</li>
            <li>Resources you publish for your students.</li>
            <li>
              Cohort and institution reports that hide any group smaller than five students, so no
              individual can be singled out.
            </li>
          </ul>
        </DocSection>
        <DocSection id="access" title="Getting advisor access">
          <p>
            Advisor roles are created by a platform administrator, not by self sign-up. Create an
            ordinary account first, then{" "}
            <Link href="/report" className="link">
              send a request
            </Link>{" "}
            naming your institution and role. Peer advisors, faculty advisors and faculty
            administrators have the same portal; administrators also see the institution report.
          </p>
        </DocSection>
        <DocSection id="limits" title="What it does not do">
          <p>
            PreLaw Advisor does not rank schools, predict admission or submit applications. It is an
            independent educational planning tool and is not affiliated with, endorsed by, or
            sponsored by any university, the ABA, LSAC or any law school.
          </p>
        </DocSection>
      </DocLayout>
    </div>
  );
}
