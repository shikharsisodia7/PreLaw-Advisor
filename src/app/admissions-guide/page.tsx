import type { Metadata } from "next";
import Link from "next/link";
import { currentCycle } from "@/lib/cycles";
import { ArrowLink, Band, CTASection, PageMasthead } from "@/components/editorial/layout";
import { DataFreshness } from "@/components/editorial/data";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Admissions guide",
  description:
    "How a law school application is put together: tests, transcripts, statements, letters of recommendation, deadlines and decision plans, in plain language.",
};

const PARTS: { id: string; title: string; body: string[] }[] = [
  {
    id: "test",
    title: "An admission test",
    body: [
      "Most applicants take the LSAT. Many schools also accept the GRE, and some accept other tests. Policies differ by school and can change from one cycle to the next, so check each school’s current policy.",
      "Schools publish the 25th percentile, median and 75th percentile scores of the class that enrolled. Those figures describe a past class. They are not a cutoff and they are not a forecast.",
    ],
  },
  {
    id: "record",
    title: "Your academic record",
    body: [
      "You send transcripts from every college you attended. Most schools receive them through LSAC’s Credential Assembly Service, which also calculates a standardized grade point average. That figure can differ from the one on your transcript.",
    ],
  },
  {
    id: "statement",
    title: "A personal statement",
    body: [
      "Nearly every school asks for one. Length limits and prompts differ, which is why one draft rarely fits every school without changes.",
      "Many schools also invite optional statements, for example about your background or why you are applying to that school. Optional means what it says, but read each prompt before deciding.",
    ],
  },
  {
    id: "letters",
    title: "Letters of recommendation",
    body: [
      "Schools state how many letters they require and how many they will accept. Letters from people who taught or supervised you closely are usually the most useful. Ask early: your recommenders have their own deadlines.",
    ],
  },
  {
    id: "resume",
    title: "A résumé and any addenda",
    body: [
      "A résumé shows what you did outside the classroom. An addendum is a short factual note explaining something in your record, such as a gap or a change in grades. Use one only when there is something to explain.",
    ],
  },
  {
    id: "fitness",
    title: "Character and fitness questions",
    body: [
      "Applications ask about academic discipline and legal matters. Answer fully and consistently. The bar will ask similar questions when you seek a licence, and it compares your answers with what you told your law school.",
    ],
  },
];

const TIMING: [string, string][] = [
  [
    "Rolling admission",
    "Many schools review applications as they arrive and make offers throughout the cycle. Some of these schools publish no fixed final deadline. Where that is the case, a school’s profile says so rather than showing a date.",
  ],
  [
    "Priority and final deadlines",
    "A priority deadline is the date by which to apply for full consideration, often including scholarships. A final deadline is the last date an application is accepted.",
  ],
  [
    "Early decision",
    "Some schools offer an early round. Many of these plans are binding: if you are admitted you commit to attend and withdraw your other applications. Read the terms before choosing one.",
  ],
  [
    "Fees and waivers",
    "Schools charge an application fee and most offer waivers, by request or based on need. Waiver information is on each school’s admissions page.",
  ],
];

export default function AdmissionsGuidePage() {
  const cycle = currentCycle();
  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Admissions guide" }]}
        eyebrow="Resources"
        title="How a law school application is put together"
        lead="The parts of an application are much the same everywhere. The details, the limits and the dates differ at every school, and they change each year."
      />

      <Band flush innerClassName="py-10 sm:py-14">
        <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav
            aria-label="On this page"
            className="hidden lg:sticky lg:top-28 lg:block lg:self-start"
          >
            <p className="t-eyebrow text-fg border-rule border-b pb-2">On this page</p>
            <ul className="mt-3 space-y-2 text-[0.9375rem]">
              {PARTS.map((p) => (
                <li key={p.id}>
                  <a href={`#${p.id}`} className="text-fg-muted hover:text-primary">
                    {p.title}
                  </a>
                </li>
              ))}
              <li>
                <a href="#timing" className="text-fg-muted hover:text-primary">
                  Timing and decision plans
                </a>
              </li>
              <li>
                <a href="#verify" className="text-fg-muted hover:text-primary">
                  Where to confirm
                </a>
              </li>
            </ul>
          </nav>

          <article className="max-w-[46rem] min-w-0 space-y-12">
            <section aria-labelledby="parts-h">
              <h2 id="parts-h" className="t-h2">
                What you submit
              </h2>
              <div className="rule-top mt-6">
                {PARTS.map((p) => (
                  <section
                    key={p.id}
                    id={p.id}
                    aria-labelledby={`${p.id}-h`}
                    className="border-border border-b py-6"
                  >
                    <h3 id={`${p.id}-h`} className="font-serif text-[1.375rem]">
                      {p.title}
                    </h3>
                    <div className="mt-2 space-y-3 text-[1.0625rem] leading-[1.7]">
                      {p.body.map((b) => (
                        <p key={b.slice(0, 40)}>{b}</p>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </section>

            <section id="timing" aria-labelledby="timing-h">
              <h2 id="timing-h" className="t-h2">
                Timing and decision plans
              </h2>
              <dl className="rule-top mt-6">
                {TIMING.map(([t, d]) => (
                  <div key={t} className="border-border border-b py-5">
                    <dt className="font-serif text-[1.25rem]">{t}</dt>
                    <dd className="mt-1.5 text-[1.0625rem] leading-[1.7]">{d}</dd>
                  </div>
                ))}
              </dl>
              <DataFreshness className="mt-6">
                PreLaw Advisor records requirements and deadlines for the {cycle.label} cycle from
                each school&rsquo;s own site. Each item is reviewed before it is published, and an
                item that has not been verified is labelled as such.
              </DataFreshness>
            </section>

            <section id="verify" aria-labelledby="verify-h">
              <h2 id="verify-h" className="t-h2">
                Where to confirm everything
              </h2>
              <div className="mt-5 space-y-4 text-[1.0625rem] leading-[1.7]">
                <p>
                  The school&rsquo;s own admissions page and your LSAC account are the final word on
                  what is required and when. Use PreLaw Advisor to organize your work and to find
                  those pages quickly, then confirm each requirement at the source before you
                  submit.
                </p>
                <p>
                  Your college&rsquo;s pre-law advisor can read a draft, talk through a school list
                  and explain anything here in more depth. That help is free to students and often
                  to alumni.
                </p>
                <p className="flex flex-wrap gap-x-8 gap-y-2">
                  <ArrowLink href="/schools">Find a school&rsquo;s requirements</ArrowLink>
                  <ArrowLink href="/methodology">How requirements are verified</ArrowLink>
                </p>
              </div>
            </section>

            <p className="t-meta border-border border-t pt-5">
              This guide is general information for planning. It is not legal advice and it does not
              predict admission. See also{" "}
              <Link href="/undergraduate-majors" className="link">
                undergraduate majors
              </Link>{" "}
              and{" "}
              <Link href="/degrees" className="link">
                degrees &amp; program types
              </Link>
              .
            </p>
          </article>
        </div>
      </Band>

      <CTASection
        title="Keep every requirement in one place."
        actions={
          <ButtonLink href="/planner" size="lg" variant="inverse">
            See the application planner
          </ButtonLink>
        }
      >
        The planner builds a checklist for each school from its verified requirements.
      </CTASection>
    </div>
  );
}
