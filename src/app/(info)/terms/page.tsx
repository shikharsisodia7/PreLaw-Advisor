import type { Metadata } from "next";
import { PageMasthead } from "@/components/editorial/layout";
import { ABOUT_LINKS, DocLayout, SectionNav, docText } from "@/components/editorial/doc";

export const metadata: Metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <div>
      <PageMasthead
        tone="slate"
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/about", label: "About" },
          { label: "Terms of use" },
        ]}
        eyebrow="About"
        title="Terms of use"
      />
      <DocLayout
        nav={<SectionNav title="About" label="About pages" links={ABOUT_LINKS} current="/terms" />}
      >
        <div className={docText}>
          <p>
            PreLaw Advisor provides educational planning information. It is not legal advice, does
            not predict or guarantee admission, and is not a substitute for the official
            instructions published by law schools and LSAC.
          </p>
          <p>
            Data is compiled from official public sources and checked carefully, but sources can
            change or contain errors. Verify requirements, deadlines, costs and policies with each
            school before relying on them.
          </p>
          <p>
            You are responsible for the content you store in your workspace. Do not upload material
            you do not have the right to store. PreLaw Advisor does not submit applications or
            communicate with schools on your behalf.
          </p>
          <p>
            PreLaw Advisor is an independent educational planning tool and is not affiliated with,
            endorsed by, or sponsored by Santa Clara University, the American Bar Association, LSAC,
            or any law school.
          </p>
        </div>
      </DocLayout>
    </div>
  );
}
