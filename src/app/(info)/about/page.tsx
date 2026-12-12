import type { Metadata } from "next";
import { PageMasthead } from "@/components/editorial/layout";
import { ABOUT_LINKS, DocLayout, DocSection, SectionNav } from "@/components/editorial/doc";
import { PHOTO_CREDITS, PHOTO_LICENSE } from "@/assets/photos/credits";

export const metadata: Metadata = { title: "About" };

const TOC = [
  { id: "independence", label: "Independence" },
  { id: "not-legal-advice", label: "Not legal advice" },
  { id: "photographs", label: "Photographs" },
];

export default function AboutPage() {
  return (
    <div>
      <PageMasthead
        tone="slate"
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
        <DocSection id="photographs" title="Photographs">
          <p>
            The photographs on this site are published on Unsplash under the{" "}
            <a href={PHOTO_LICENSE.url} className="link" rel="noopener noreferrer" target="_blank">
              {PHOTO_LICENSE.name}
            </a>
            , which allows free use without permission. None shows Santa Clara University or any law
            school, and none implies an endorsement. We credit each photographer:
          </p>
          <ul className="border-border divide-border mt-2 divide-y border-y text-[0.9375rem]">
            {PHOTO_CREDITS.map((c) => (
              <li key={c.file} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
                <span>{c.subject}</span>
                <a href={c.source} className="link" rel="noopener noreferrer" target="_blank">
                  {c.photographer} on Unsplash
                </a>
              </li>
            ))}
          </ul>
        </DocSection>
      </DocLayout>
    </div>
  );
}
