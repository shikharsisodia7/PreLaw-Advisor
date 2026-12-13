import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { PageMasthead } from "@/components/editorial/layout";
import { ABOUT_LINKS, DocLayout, DocSection, SectionNav } from "@/components/editorial/doc";

export const metadata: Metadata = {
  title: "For law schools & institutions",
  description:
    "How PreLaw Advisor sources and corrects law school data, how it keeps student data private, and what an institutional pilot involves.",
};

const TOC = [
  { id: "data", label: "How school data is sourced" },
  { id: "corrections", label: "Correcting a record" },
  { id: "privacy", label: "Student privacy" },
  { id: "pilot", label: "Institutional pilots" },
  { id: "independence", label: "Independence" },
];

export default function ForInstitutionsPage() {
  return (
    <div>
      <PageMasthead
        tone="slate"
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "For law schools & institutions" }]}
        eyebrow="For law schools & institutions"
        title="Official records, kept current and correctable"
        lead="Every figure about a law school comes from an official source and names it. Here is how the data is gathered, how to correct it, and how student information is protected."
        actions={
          <>
            <ButtonLink href="/report">Correct a school record</ButtonLink>
            <ButtonLink href="/methodology" variant="secondary">
              Read the methodology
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
            current="/for-institutions"
          />
        }
      >
        <DocSection id="data" title="How school data is sourced">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Admissions, cost, scholarship, enrollment, attrition, employment and bar-passage
              figures come from the disclosures each school files under ABA Standard 509, keyed by
              report year. A new year never overwrites an earlier one.
            </li>
            <li>Approval status comes from the ABA&rsquo;s list of approved law schools.</li>
            <li>
              Deadlines, requirements, clinics, certificates, concentrations and joint degrees come
              from each school&rsquo;s own website and are published only after a reviewer has read
              the page they cite.
            </li>
            <li>
              Where a school has not published something, the site says so and explains why, rather
              than showing a zero or an estimate.
            </li>
          </ul>
        </DocSection>
        <DocSection id="corrections" title="Correcting a record">
          <p>
            Use{" "}
            <Link href="/report" className="link">
              Report an issue
            </Link>{" "}
            on any page, with a link to the official page that shows the correct value. A reviewer
            checks it against that source; the change is recorded with its history, and the earlier
            value is kept.
          </p>
        </DocSection>
        <DocSection id="privacy" title="Student privacy">
          <p>
            A student&rsquo;s workspace is private to that student and protected by row-level
            security in the database. Advisors see only what a student grants, item by item, and
            reports hide groups smaller than five. PreLaw Advisor never reads LSAC account data and
            never submits applications.{" "}
            <Link href="/privacy" className="link">
              Read the privacy notice
            </Link>
            .
          </p>
        </DocSection>
        <DocSection id="pilot" title="Institutional pilots">
          <p>
            A pilot can limit account creation to invited addresses or an institution&rsquo;s email
            domain while research pages stay public. Hosting, data maintenance and administrator
            responsibilities are documented for any institution that wants to evaluate the platform.
            No institution currently runs, hosts or endorses PreLaw Advisor.
          </p>
        </DocSection>
        <DocSection id="independence" title="Independence">
          <p>
            PreLaw Advisor is an independent educational planning tool and is not affiliated with,
            endorsed by, or sponsored by Santa Clara University, the American Bar Association, LSAC,
            or any law school. School names identify the source of factual information only.
          </p>
        </DocSection>
      </DocLayout>
    </div>
  );
}
