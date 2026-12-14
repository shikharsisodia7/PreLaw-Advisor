import type { Metadata } from "next";
import { PageMasthead } from "@/components/editorial/layout";
import { ABOUT_LINKS, DocLayout, DocSection, SectionNav } from "@/components/editorial/doc";

export const metadata: Metadata = { title: "Privacy" };

const TOC = [
  { id: "what-we-store", label: "What we store" },
  { id: "who-can-see-it", label: "Who can see it" },
  { id: "analytics", label: "Analytics" },
  { id: "ai-advisor", label: "The AI advisor" },
  { id: "deleting", label: "Deleting your data" },
];

export default function PrivacyPage() {
  return (
    <div>
      <PageMasthead
        tone="slate"
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/about", label: "About" },
          { label: "Privacy" },
        ]}
        eyebrow="About"
        title="Privacy"
      />
      <DocLayout
        toc={TOC}
        nav={
          <SectionNav title="About" label="About pages" links={ABOUT_LINKS} current="/privacy" />
        }
      >
        <DocSection id="what-we-store" title="What we store">
          <p>
            Your account (name, email, password hash) and the planning information you choose to
            enter: profile and test scores, saved schools, applications, checklists, essays and
            their versions, recommenders, deadlines, decisions, scholarship offers, notes and
            uploaded documents.
          </p>
        </DocSection>
        <DocSection id="who-can-see-it" title="Who can see it">
          <p>
            Only you. Private data is isolated per account both in application code and by database
            row-level security. Documents are kept in private storage and can only be downloaded
            through short-lived links issued to you after sign-in.
          </p>
        </DocSection>
        <DocSection id="analytics" title="Analytics">
          <p>
            PreLaw Advisor does not use third-party analytics or advertising trackers. Your essays,
            documents, scores and application records are never sent to analytics services.
          </p>
          <p>
            To check that pages load quickly for real visitors, the site uses Vercel Speed Insights,
            from the company that hosts it. For each page view it records load and response times
            with the page&rsquo;s address, browser, device type, operating system, network speed and
            country. The measurements are anonymous: they are not tied to you, your account or your
            IP address, and cannot be joined into a record of the pages you visited.
          </p>
        </DocSection>
        <DocSection id="ai-advisor" title="The AI advisor">
          <p>
            If the optional advisor is enabled, your question and the records shown with the answer
            are sent to the AI provider to generate an explanation. Your scores are included only if
            you tick &ldquo;Include my test scores and GPA&rdquo;. The advisor never receives your
            essays or documents.
          </p>
        </DocSection>
        <DocSection id="deleting" title="Deleting your data">
          <p>
            You can permanently delete your account and everything in it from Account settings at
            any time.
          </p>
        </DocSection>
      </DocLayout>
    </div>
  );
}
