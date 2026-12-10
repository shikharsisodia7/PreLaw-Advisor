import type { Metadata } from "next";
import { PageMasthead } from "@/components/editorial/layout";
import { ABOUT_LINKS, DocLayout, DocSection, SectionNav } from "@/components/editorial/doc";

export const metadata: Metadata = { title: "About" };

const TOC = [
  { id: "independence", label: "Independence" },
  { id: "not-legal-advice", label: "Not legal advice" },
];

export default function AboutPage() {
  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "About" }]}
        eyebrow="About"
        title="About PreLaw Advisor"
        lead="PreLaw Advisor helps prospective law students research schools with official data and manage every part of their applications in one private workspace, from the first search to the final deposit."
      />
      <DocLayout
        toc={TOC}
        nav={<SectionNav title="About" label="About pages" links={ABOUT_LINKS} current="/about" />}
      >
        <DocSection id="independence" title="Independence">
          <p>
            PreLaw Advisor is an independent educational planning tool and is not affiliated with,
            endorsed by, or sponsored by Santa Clara University, the American Bar Association, LSAC,
            or any law school. School and organization names are used only to identify the source of
            factual information.
          </p>
        </DocSection>
        <DocSection id="not-legal-advice" title="Not legal advice">
          <p>
            Everything here is educational and for planning. It is not legal advice, it does not
            predict admission, and it does not guarantee any outcome. Always confirm requirements
            and deadlines on each school&rsquo;s official website and in your LSAC account. PreLaw
            Advisor never submits anything to a law school on your behalf.
          </p>
        </DocSection>
      </DocLayout>
    </div>
  );
}
