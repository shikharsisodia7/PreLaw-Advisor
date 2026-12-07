import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Band, CTASection, PageMasthead } from "@/components/editorial/layout";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, Td, Th } from "@/components/ui/table";

export const metadata: Metadata = {
  title: "LSAT guide",
  description:
    "The LSAT's current format, the August 2027 change, Argumentative Writing, scoring, Score Preview, testing limits and test dates, summarized from LSAC's official pages with links.",
};

/*
 * Every statement on this page comes from an LSAC page read on 2026-12-05 and is linked to it.
 * Nothing is filled in from memory. When LSAC changes a policy, update the text and RETRIEVED.
 */
const RETRIEVED = "December 5, 2026";

const SRC = {
  types: "https://www.lsac.org/lsat/prepare/types-lsat-questions",
  practice2024:
    "https://www.lsac.org/blog/practice-tests-august-2024-and-beyond-now-available-lsacs-lawhub",
  change2027: "https://www.lsac.org/lsat-will-look-little-different-starting-august-2027",
  podcast: "https://www.lsac.org/podcast/keeping-data-november-2023",
  aug2024: "https://www.lsac.org/blog/august-2024-more-things-change-more-they-stay-same",
  writing: "https://www.lsac.org/lsat/about/lsat-argumentative-writing",
  scoring: "https://www.lsac.org/lsat/lsat-scoring",
  bands: "https://www.lsac.org/lsat/lsat-scoring/lsat-score-bands",
  cancel: "https://www.lsac.org/lsat/lsat-scoring/lsat-score-cancellations",
  preview: "https://www.lsac.org/lsat/lsat-scoring/lsat-score-preview",
  limits: "https://www.lsac.org/about/lsac-policies/limits-on-repeating-lsat",
  retake: "https://www.lsac.org/lsat/retaking-the-lsat",
  dates: "https://www.lsac.org/LSATdates",
  hub: "https://www.lsac.org/lsat",
  lawhub: "https://www.lsac.org/lawhub",
  cas: "https://www.lsac.org/applying-law-school/jd-application-process/credential-assembly-service-cas",
};

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="link" target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (opens LSAC&rsquo;s site in a new tab)</span>
    </a>
  );
}

function Sources({ links }: { links: [string, string][] }) {
  return (
    <p className="t-meta mt-4">
      Source{links.length > 1 ? "s" : ""}:{" "}
      {links.map(([label, href], i) => (
        <span key={href}>
          {i ? " · " : ""}
          <Ext href={href}>{label}</Ext>
        </span>
      ))}
    </p>
  );
}

const SECTIONS = [
  { id: "format", title: "The current format" },
  { id: "historical", title: "Analytical Reasoning (before August 2024)" },
  { id: "writing", title: "LSAT Argumentative Writing" },
  { id: "2027", title: "The change starting August 2027" },
  { id: "scoring", title: "Scores, percentiles and score bands" },
  { id: "preview", title: "Score Preview and cancellation" },
  { id: "limits", title: "Limits on retaking" },
  { id: "dates", title: "2026–2027 test dates" },
  { id: "links", title: "Official LSAC pages" },
];

const DATES: [string, string, string, string, string, string][] = [
  [
    "October 2026",
    "Oct 7–10, 2026",
    "Sep 29, 2026",
    "Aug 27, 2026",
    "Sep 22, 2026",
    "Oct 28, 2026",
  ],
  ["November 2026", "Nov 11–14, 2026", "Nov 3, 2026", "Oct 1, 2026", "Oct 27, 2026", "Dec 2, 2026"],
  ["January 2027", "Jan 13–16, 2027", "Jan 5, 2027", "Dec 1, 2026", "Dec 22, 2026", "Feb 3, 2027"],
  [
    "February 2027",
    "Feb 12–13, 2027",
    "Feb 4, 2027",
    "Dec 29, 2026",
    "Jan 26, 2027",
    "Mar 3, 2027",
  ],
  [
    "February 2027 (Puerto Rico)",
    "Feb 18–20, 2027",
    "Feb 10, 2027",
    "Jan 5, 2027",
    "Feb 2, 2027",
    "Mar 10, 2027",
  ],
  ["April 2027", "Apr 8–10, 2027", "Mar 31, 2027", "Feb 25, 2027", "Mar 23, 2027", "Apr 28, 2027"],
  ["June 2027", "Jun 9–12, 2027", "Jun 1, 2027", "Apr 29, 2027", "May 25, 2027", "Jun 30, 2027"],
];

const P = ({ children }: { children: ReactNode }) => (
  <p className="text-[1.0625rem] leading-[1.7]">{children}</p>
);

export default function LsatGuidePage() {
  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "LSAT guide" }]}
        eyebrow="Resources"
        title="The LSAT, from LSAC's own pages"
        lead="How the test is built today, what changes in August 2027, how scores and retakes work, and where to confirm each point. Every statement links to the LSAC page it comes from."
      />

      <Band flush innerClassName="py-10 sm:py-14">
        <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav
            aria-label="On this page"
            className="hidden lg:sticky lg:top-28 lg:block lg:self-start"
          >
            <p className="t-eyebrow text-fg border-rule border-b pb-2">On this page</p>
            <ul className="mt-3 space-y-2 text-[0.9375rem]">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-fg-muted hover:text-primary">
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <article className="max-w-[48rem] min-w-0 space-y-14">
            <p className="border-slate bg-slate-soft border-l-4 px-5 py-4 text-[0.9375rem]">
              PreLaw Advisor is independent and is not affiliated with LSAC. This page summarizes
              LSAC&rsquo;s published information as read on {RETRIEVED}. Policies, fees and dates
              change, so confirm anything important on LSAC&rsquo;s site.
            </p>

            <section id="format" aria-labelledby="format-h" className="space-y-4">
              <h2 id="format-h" className="t-h2">
                The current format
              </h2>
              <P>
                The LSAT is given in two parts. The first is four 35-minute sections of
                multiple-choice questions. The second is an unscored writing sample, LSAT
                Argumentative Writing.
              </P>
              <P>
                Since the August 2024 test, the multiple-choice part has two scored Logical
                Reasoning sections, one scored Reading Comprehension section and one unscored
                section. LSAC uses the unscored section to try out questions for future tests. It
                can be either Logical Reasoning or Reading Comprehension and can come at any point
                in the test. LSAC&rsquo;s cancellation page refers to a 10-minute intermission
                before the third section.
              </P>
              <P>
                The scored questions are 27 in Reading Comprehension and 50 in Logical Reasoning.
                The layout changes starting with the August 2027 test, described below.
              </P>
              <DataTable caption="Multiple-choice sections in the current format">
                <thead>
                  <tr>
                    <Th>Section</Th>
                    <Th>Time</Th>
                    <Th>Scored?</Th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <Td>Logical Reasoning</Td>
                    <Td>35 minutes</Td>
                    <Td>Scored</Td>
                  </tr>
                  <tr>
                    <Td>Logical Reasoning</Td>
                    <Td>35 minutes</Td>
                    <Td>Scored</Td>
                  </tr>
                  <tr>
                    <Td>Reading Comprehension</Td>
                    <Td>35 minutes</Td>
                    <Td>Scored</Td>
                  </tr>
                  <tr>
                    <Td>Logical Reasoning or Reading Comprehension</Td>
                    <Td>35 minutes</Td>
                    <Td>Unscored (any position)</Td>
                  </tr>
                </tbody>
              </DataTable>
              <P>
                LSAC also says that starting with the August 2026 LSAT it is moving toward in-center
                testing for almost all test takers, with limited exceptions for certain medical
                accommodations or extreme distance from a testing center.
              </P>
              <Sources
                links={[
                  ["Types of LSAT questions", SRC.types],
                  ["Practice tests for August 2024 and beyond", SRC.practice2024],
                  ["Score cancellations", SRC.cancel],
                  ["The LSAT (testing location)", SRC.hub],
                ]}
              />
            </section>

            <section id="historical" aria-labelledby="historical-h" className="space-y-4">
              <h2 id="historical-h" className="t-h2">
                Analytical Reasoning (before August 2024)
              </h2>
              <P>
                LSAC replaced the Analytical Reasoning section, often called &ldquo;logic
                games&rdquo;, with a second scored Logical Reasoning section at the start of the
                2024–2025 testing year. The earlier format was used through the June 2024 test, and
                LSAC describes the August 2024 test as the first without an Analytical Reasoning
                section.
              </P>
              <P>
                Older practice tests still contain Analytical Reasoning. In the LSAT Center you can
                record an Analytical Reasoning section only on an attempt marked as the earlier
                format, and an official attempt dated August 2024 or later is always the current
                format.
              </P>
              <Sources
                links={[
                  ["Practice tests for August 2024 and beyond", SRC.practice2024],
                  ["Keeping Data podcast, November 2023", SRC.podcast],
                  ["August 2024: the more things change", SRC.aug2024],
                ]}
              />
            </section>

            <section id="writing" aria-labelledby="writing-h" className="space-y-4">
              <h2 id="writing-h" className="t-h2">
                LSAT Argumentative Writing
              </h2>
              <P>
                Argumentative Writing remains an unscored part of the LSAT. It is taken separately,
                online, using secure proctoring software on your own computer, as early as eight
                days before your multiple-choice test.
              </P>
              <P>
                You are given a debatable issue with three or four perspectives on it, and you write
                an argumentative essay taking a position. You have 50 minutes in total: 15 for
                prewriting analysis and 35 for writing. LSAC shares the writing sample with the law
                schools you apply to.
              </P>
              <P>
                LSAC states that a first-time test taker must complete Argumentative Writing, and
                have it approved, before their score can be released.
              </P>
              <Sources
                links={[
                  ["Types of LSAT questions", SRC.types],
                  ["LSAT Argumentative Writing", SRC.writing],
                  ["LSAT scoring", SRC.scoring],
                ]}
              />
            </section>

            <section id="2027" aria-labelledby="2027-h" className="space-y-4">
              <h2 id="2027-h" className="t-h2">
                The change starting August 2027
              </h2>
              <P>
                Beginning with the August 2027 LSAT, the unscored questions will be built into each
                of the three scored sections instead of forming a separate section. Every test taker
                will start with Reading Comprehension, followed by two Logical Reasoning sections,
                with a 10-minute break after each of the first two sections.
              </P>
              <DataTable caption="Sections from the August 2027 test (LSAC)">
                <thead>
                  <tr>
                    <Th>Section</Th>
                    <Th>Time</Th>
                    <Th>Scored questions</Th>
                    <Th>Unscored questions</Th>
                    <Th>Total</Th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <Td>Reading Comprehension (six passages)</Td>
                    <Td>52 minutes</Td>
                    <Td>27</Td>
                    <Td>13</Td>
                    <Td>40</Td>
                  </tr>
                  <tr>
                    <Td>Break</Td>
                    <Td>10 minutes</Td>
                    <Td>—</Td>
                    <Td>—</Td>
                    <Td>—</Td>
                  </tr>
                  <tr>
                    <Td>Logical Reasoning</Td>
                    <Td>45 minutes</Td>
                    <Td>25</Td>
                    <Td>7</Td>
                    <Td>32</Td>
                  </tr>
                  <tr>
                    <Td>Break</Td>
                    <Td>10 minutes</Td>
                    <Td>—</Td>
                    <Td>—</Td>
                    <Td>—</Td>
                  </tr>
                  <tr>
                    <Td>Logical Reasoning</Td>
                    <Td>45 minutes</Td>
                    <Td>25</Td>
                    <Td>7</Td>
                    <Td>32</Td>
                  </tr>
                </tbody>
              </DataTable>
              <P>
                LSAC says the number of scored questions stays the same (27 Reading Comprehension
                and 50 Logical Reasoning), testing time is two minutes longer, and the whole
                experience is ten minutes longer, eight of them additional break time. LSAC plans to
                provide practice tests in the new format in February 2027, and the current version
                of LawHub test prep remains available through the June 2027 administration.
              </P>
              <Sources
                links={[
                  ["The LSAT will look a little different starting August 2027", SRC.change2027],
                ]}
              />
            </section>

            <section id="scoring" aria-labelledby="scoring-h" className="space-y-4">
              <h2 id="scoring-h" className="t-h2">
                Scores, percentiles and score bands
              </h2>
              <ul className="ml-5 list-disc space-y-2 text-[1.0625rem] leading-[1.7]">
                <li>The scale runs from 120 (lowest) to 180 (highest).</li>
                <li>
                  There is no deduction for incorrect answers, and every question is weighted the
                  same.
                </li>
                <li>
                  Your percentile rank is the percentage of test takers whose scores were lower than
                  yours over the previous three testing years. LSAC updates percentiles every year
                  by the end of July.
                </li>
                <li>
                  Scores are reported to law schools with a score band, because a single score is
                  not a perfect estimate of proficiency. The band is based on a statistic called the
                  standard error of measurement.
                </li>
                <li>
                  A score is reportable for up to five testing years after the testing year in which
                  it was earned. Testing years run from July 1 to June 30. LSAC states that scores
                  earned before July 2021 are not valid for law school admission.
                </li>
                <li>Your score report includes the results of all reportable tests, up to 12.</li>
                <li>
                  LSAC&rsquo;s retake page says admission committees receive all your reportable
                  scores.
                </li>
              </ul>
              <Sources
                links={[
                  ["LSAT scoring", SRC.scoring],
                  ["Score bands", SRC.bands],
                  ["Retaking the LSAT", SRC.retake],
                ]}
              />
            </section>

            <section id="preview" aria-labelledby="preview-h" className="space-y-4">
              <h2 id="preview-h" className="t-h2">
                Score Preview and cancellation
              </h2>
              <P>
                You may cancel your LSAT score within six calendar days after your test date. There
                are no refunds for canceled scores, and a valid cancellation request cannot be
                reversed.
              </P>
              <P>
                LSAC lists Score Preview at $46 if bought before the first day of testing and $87 if
                bought during a specified period after the test administration. Buyers have six
                calendar days to decide whether to cancel or keep their score. Test takers with an
                approved LSAT fee waiver can sign up for free. A score canceled through Score
                Preview still counts toward the testing limits below.
              </P>
              <Sources
                links={[
                  ["Score cancellations", SRC.cancel],
                  ["Score Preview", SRC.preview],
                ]}
              />
            </section>

            <section id="limits" aria-labelledby="limits-h" className="space-y-4">
              <h2 id="limits-h" className="t-h2">
                Limits on retaking
              </h2>
              <P>LSAC&rsquo;s current policy permits test takers to take the LSAT:</P>
              <ul className="ml-5 list-disc space-y-1 text-[1.0625rem] leading-[1.7]">
                <li>
                  five times within the current reportable score period (since July 2021), and
                </li>
                <li>seven times over a lifetime.</li>
              </ul>
              <P>
                Tests taken before September 2019 do not count toward these limits, nor do the May,
                June, July and August 2020 LSAT-Flex tests. Canceled scores, including those
                canceled with Score Preview, count; absences and withdrawals do not. A test taker
                who has scored 180 within the current reportable score period may not retake the
                test. Appeals go to LSAC at TTL@LSAC.org, no later than five business days before
                the registration deadline for the test you want.
              </P>
              <Sources links={[["Limits on repeating the LSAT", SRC.limits]]} />
            </section>

            <section id="dates" aria-labelledby="dates-h" className="space-y-4">
              <h2 id="dates-h" className="t-h2">
                2026–2027 test dates
              </h2>
              <P>
                LSAC lists all dates in Eastern Time, with receipt deadlines by 11:59 p.m. ET. These
                are the U.S. and Canada administrations LSAC listed on {RETRIEVED}.
              </P>
              <DataTable caption="LSAT administrations for the 2026–2027 testing year (LSAC)">
                <thead>
                  <tr>
                    <Th>Administration</Th>
                    <Th>Test dates</Th>
                    <Th>Writing opens</Th>
                    <Th>Registration deadline</Th>
                    <Th>Scheduling opens</Th>
                    <Th>Score release</Th>
                  </tr>
                </thead>
                <tbody>
                  {DATES.map((r) => (
                    <tr key={r[0]}>
                      {r.map((c, i) => (
                        <Td key={i} className={i === 0 ? "font-medium" : "whitespace-nowrap"}>
                          {c}
                        </Td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <Sources links={[["LSAT dates and deadlines", SRC.dates]]} />
            </section>

            <section id="links" aria-labelledby="links-h" className="space-y-4">
              <h2 id="links-h" className="t-h2">
                Official LSAC pages
              </h2>
              <ul className="divide-border border-border divide-y border-y">
                {(
                  [
                    ["Test dates and deadlines", SRC.dates, null],
                    ["LSAT scoring", SRC.scoring, null],
                    ["Score Preview", SRC.preview, null],
                    ["Score cancellations", SRC.cancel, null],
                    ["Limits on repeating the LSAT", SRC.limits, null],
                    ["Types of LSAT questions", SRC.types, null],
                    ["LSAT Argumentative Writing", SRC.writing, null],
                    [
                      "LawHub",
                      SRC.lawhub,
                      "LSAC lists a LawHub account as free, with LawHub Advantage at $124 a year.",
                    ],
                    [
                      "Credential Assembly Service (CAS)",
                      SRC.cas,
                      "LSAC lists the CAS subscription at $219 and Law School Reports at $45 each; a subscription stays active for five years. LSAC suggests signing up at least four to six weeks before your first application deadline.",
                    ],
                  ] as const
                ).map(([label, href, note]) => (
                  <li key={href} className="py-3">
                    <Ext href={href}>{label}</Ext>
                    {note ? <p className="text-fg-muted mt-0.5 text-sm">{note}</p> : null}
                  </li>
                ))}
              </ul>
            </section>

            <p className="t-meta border-border border-t pt-5">
              General information for planning, summarized from LSAC on {RETRIEVED}. It is not
              advice from LSAC and it does not predict any score or admission outcome. See also the{" "}
              <Link href="/admissions-guide" className="link">
                admissions guide
              </Link>
              .
            </p>
          </article>
        </div>
      </Band>

      <CTASection
        title="Track your practice and official attempts."
        actions={
          <ButtonLink href="/lsat" size="lg" variant="inverse">
            Open the LSAT Center
          </ButtonLink>
        }
      >
        Record scores and section results, keep a wrong-answer journal and plan study sessions. You
        will be asked to sign in.
      </CTASection>
    </div>
  );
}
