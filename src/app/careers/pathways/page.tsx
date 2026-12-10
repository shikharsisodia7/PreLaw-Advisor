import type { Metadata } from "next";
import Link from "next/link";
import { listCareers } from "@/server/careers";
import { ATTORNEY_EDUCATION, ATTORNEY_LICENSING } from "@/lib/careers/builders";
import { EDUCATION_LABELS, REQUIRES_LICENSE_LABELS } from "@/lib/careers/labels";
import type { CareerListItem } from "@/lib/careers/search";
import { CAREER_SOURCES, CAREERS_RETRIEVED_ON } from "@/lib/careers/sources";
import { Band, PageMasthead, SplitFeature } from "@/components/editorial/layout";
import { SourceBlock } from "@/components/editorial/data";
import { EmptyState } from "@/components/ui/states";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "J.D. and non-J.D. pathways",
  description:
    "Which legal careers need a J.D. and a law license, which do not, and why an LL.M. or a master's in legal studies does not by itself qualify anyone to practise law.",
};

function CareerList({ items, caption }: Readonly<{ items: CareerListItem[]; caption: string }>) {
  if (!items.length)
    return (
      <EmptyState title="Nothing to list yet">
        The career catalog has not been published to this database.
      </EmptyState>
    );
  return (
    <ul aria-label={caption} className="grid gap-x-8 sm:grid-cols-2">
      {items.map((c) => (
        <li key={c.slug} className="border-border border-t py-3">
          <Link href={`/careers/${c.slug}`} className="link font-semibold">
            {c.title}
          </Link>
          <span className="t-meta block">
            Typical minimum: {EDUCATION_LABELS[c.educationMinimum]}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function PathwaysPage() {
  const all = await listCareers();
  const licensed = all.filter((c) => c.requiresLicense === "required");
  const sometimes = all.filter((c) => c.requiresLicense === "sometimes");
  const noJd = all.filter((c) => c.requiresJd === "not_required");
  const varies = all.filter((c) => c.requiresJd === "common");

  return (
    <div>
      <PageMasthead
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/careers", label: "Legal careers" },
          { label: "Pathways" },
        ]}
        eyebrow="Legal careers"
        title="J.D. and non-J.D. pathways"
        lead="Some legal careers are the practice of law and need a J.D. and a license. Many others work closely with the law and need neither. This page explains the difference."
      />

      <Band labelledBy="jd-h">
        <SplitFeature
          heading={
            <h2 id="jd-h" className="t-h2">
              The J.D. pathway
            </h2>
          }
        >
          <div className="space-y-5 text-[1.0625rem] leading-[1.7]">
            <p>{ATTORNEY_EDUCATION}</p>
            <p>{ATTORNEY_LICENSING}</p>
            <p className="text-fg-muted">
              A J.D. can be earned full time, part time, in the evening, in hybrid or online formats
              and on accelerated schedules, and alongside a second degree.{" "}
              <Link href="/degrees" className="link">
                Degrees and program types
              </Link>{" "}
              explains each format.
            </p>
          </div>
        </SplitFeature>
      </Band>

      <Band tone="fog" labelledBy="license-h">
        <h2 id="license-h" className="t-h2">
          Careers that require a law license
        </h2>
        <p className="text-fg-muted mt-4 max-w-3xl text-[1.0625rem]">
          These roles are the practice of law: advising clients on their legal rights or
          representing them. They need a J.D. and admission to a bar. {licensed.length} careers in
          this guide are in this group.
        </p>
        <div className="mt-6">
          <CareerList items={licensed} caption={REQUIRES_LICENSE_LABELS.required} />
        </div>
        {sometimes.length ? (
          <>
            <h3 className="t-h3 mt-10">A law license for some positions</h3>
            <p className="text-fg-muted mt-2 max-w-3xl">
              Depending on the court, office or employer, these roles may or may not require bar
              admission. Each profile says what the official sources state.
            </p>
            <div className="mt-4">
              <CareerList items={sometimes} caption={REQUIRES_LICENSE_LABELS.sometimes} />
            </div>
          </>
        ) : null}
      </Band>

      <Band labelledBy="nonjd-h">
        <h2 id="nonjd-h" className="t-h2">
          Careers that do not require a J.D.
        </h2>
        <p className="text-fg-muted mt-4 max-w-3xl text-[1.0625rem]">
          These roles work with lawyers, courts, regulators or legislatures without practising law.
          Some have their own credentials instead: patent agents register with the U.S. Patent and
          Trademark Office after passing its examination, many states require court reporters to be
          licensed or certified, and non-attorney accredited representatives may represent people in
          immigration matters only through organizations the Department of Justice recognizes.
        </p>
        <div className="mt-6">
          <CareerList items={noJd} caption="J.D. not required" />
        </div>
        {varies.length ? (
          <>
            <h3 className="t-h3 mt-10">A J.D. for some positions</h3>
            <p className="text-fg-muted mt-2 max-w-3xl">
              Some positions in these careers require a law degree and others do not.
            </p>
            <div className="mt-4">
              <CareerList items={varies} caption="J.D. required for some positions" />
            </div>
          </>
        ) : null}
      </Band>

      <Band tone="warm" labelledBy="degrees-h">
        <SplitFeature
          heading={
            <h2 id="degrees-h" className="t-h2">
              Degrees that do not by themselves qualify you to practise
            </h2>
          }
        >
          <div className="space-y-5 text-[1.0625rem] leading-[1.7]">
            <p>
              <strong className="font-semibold">LL.M.</strong> (Master of Laws) is advanced study
              for people who already hold a law degree. Earning one does not by itself make anyone
              eligible to practise law.
            </p>
            <p>
              <strong className="font-semibold">Master&rsquo;s degrees in legal studies</strong>,
              offered under names such as M.L.S., M.S.L., J.M. and M.J., are for professionals who
              work with the law and do not intend to practise. They do not qualify graduates to sit
              for the bar.
            </p>
            <p>
              <strong className="font-semibold">S.J.D. / J.S.D.</strong> is a research doctorate for
              people who already hold a law degree, mostly those preparing for academic work. It is
              not a license to practise.
            </p>
            <p>
              The ABA Council approves law schools and their J.D. programs only. Before a school
              offers another degree it must obtain the Council&rsquo;s acquiescence, which is not an
              approval or accreditation of that degree. Who may sit for a bar examination is decided
              by each jurisdiction&rsquo;s bar admission agency, including for people educated
              outside the United States.
            </p>
            <p className="text-fg-muted">
              A paralegal certificate, a compliance certification or a USPTO registration is a
              credential for its own role, not a law license.
            </p>
          </div>
        </SplitFeature>
      </Band>

      <Band flush innerClassName="py-12">
        <div className="max-w-3xl">
          <SourceBlock
            title="Official sources"
            sources={[
              CAREER_SOURCES.bls_lawyers,
              CAREER_SOURCES.ncbe_jurisdictions,
              CAREER_SOURCES.ncbe_mpre,
              CAREER_SOURCES.uspto_practitioner,
              CAREER_SOURCES.bls_court_reporters,
              CAREER_SOURCES.eoir_accreditation,
            ].map((s) => ({ ...s, retrieved: CAREERS_RETRIEVED_ON }))}
          >
            Requirement statements on this page come from these official pages. The description of
            degrees follows PreLaw Advisor&rsquo;s{" "}
            <Link href="/degrees" className="link">
              degrees guide
            </Link>
            .
          </SourceBlock>
        </div>
      </Band>
    </div>
  );
}
