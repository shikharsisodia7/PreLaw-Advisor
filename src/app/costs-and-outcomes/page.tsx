import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { ScholarshipResources } from "@/components/data/scholarship-resources";
import { ArrowLink, Band, PageMasthead, SectionIntro } from "@/components/editorial/layout";
import { DataFreshness, SourceBlock, StatStrip } from "@/components/editorial/data";

/** The ABA site that publishes every school's required disclosures. */
const ABA_DISCLOSURES_SITE = "https://www.abarequireddisclosures.org";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Costs & outcomes",
  description:
    "How to read law school tuition, cost of attendance, scholarships, employment outcomes and bar passage figures, and which class each one describes.",
};

type Years = { ay: string | null; emp: number | null; bar: number | null; y509: number | null };

async function years(): Promise<Years> {
  try {
    const r = await getDb().execute<Years>(sql`
      select
        (select max(academic_year) from tuition_costs where verification_status = 'verified') as ay,
        (select max(graduation_year) from employment_reports where verification_status = 'verified') as emp,
        (select max(report_year) from bar_passage_reports where kind = 'first_time' and verification_status = 'verified') as bar,
        (select max(report_year) from scholarship_statistics where verification_status = 'verified') as y509`);
    return r.rows[0] ?? { ay: null, emp: null, bar: null, y509: null };
  } catch {
    return { ay: null, emp: null, bar: null, y509: null };
  }
}

const TERMS: {
  group: string;
  id: string;
  intro: string;
  items: [string, string][];
  links: [string, string][];
}[] = [
  {
    group: "What it costs",
    id: "costs",
    intro:
      "Tuition is only part of the price. Schools publish a full cost of attendance, and the grants they award reduce it for many students.",
    items: [
      [
        "Tuition and fees",
        "What the school charges to enrol, reported separately for full-time and part-time students and, at public schools, for residents and nonresidents. Some schools bill by the credit instead of by the year.",
      ],
      [
        "Cost of attendance",
        "Tuition plus the school’s estimate of living expenses for a year. The living estimate depends on where you live, so schools report it for living on campus, off campus and at home.",
      ],
      [
        "Grants and scholarships",
        "Money that does not have to be repaid. Schools report how many students received a grant and the 25th percentile, median and 75th percentile amounts.",
      ],
      [
        "Conditional scholarships",
        "Scholarships that can be reduced or lost if a student does not keep a required grade average or class rank. Schools must report how many students entered with one and how many lost it.",
      ],
    ],
    links: [
      ["Schools by resident tuition, lowest first", "/schools?sort=tuition_asc"],
      ["Schools where most students receive grants", "/schools?grantsPctMin=75"],
    ],
  },
  {
    group: "What happens after graduation",
    id: "outcomes",
    intro:
      "Employment figures count where each graduate was working about ten months after graduation. The categories are defined by the ABA and mean specific things.",
    items: [
      [
        "Bar passage required",
        "Jobs that require the graduate to pass a bar examination and be licensed. This is the closest measure of graduates working as lawyers.",
      ],
      [
        "J.D. advantage",
        "Jobs where the law degree was a real advantage but a licence is not required, such as compliance, policy or contract management.",
      ],
      [
        "Full-time and long-term",
        "Each job is also counted by hours and duration. A long-term job is expected to last a year or more. Short-term and part-time positions are reported separately.",
      ],
      [
        "Law-school funded",
        "Positions paid for by the school itself. They are counted separately so that they are not confused with jobs in the open market.",
      ],
    ],
    links: [
      ["Schools by share of graduates in bar-required jobs", "/schools?sort=employment_desc"],
    ],
  },
  {
    group: "Passing the bar",
    id: "bar",
    intro: "Two different rates are published, and they describe different groups of graduates.",
    items: [
      [
        "First-time pass rate",
        "The share of a school’s graduates who passed on their first attempt in a calendar year, shown beside the average for the jurisdictions where they sat.",
      ],
      [
        "Ultimate pass rate",
        "The share of a graduating class that passed within two years of graduating, however many attempts it took. It is published two years later than the first-time rate for the same class.",
      ],
    ],
    links: [["Schools by first-time bar passage", "/schools?sort=bar_desc"]],
  },
];

export default async function CostsOutcomesPage() {
  const y = await years();
  return (
    <div>
      <PageMasthead
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Costs & outcomes" }]}
        eyebrow="Plan"
        title="Costs & outcomes"
        lead="Every ABA-approved school must publish what it charges and what happens to its graduates. These are the most useful figures for comparing schools, provided you know what each one counts."
      />

      <Band flush innerClassName="py-10 sm:py-12">
        <h2 className="sr-only">Latest years available</h2>
        <StatStrip
          columns={4}
          stats={[
            { label: "Tuition and costs", value: y.ay ?? "—", note: "Academic year" },
            {
              label: "Grants and scholarships",
              value: y.y509 ?? "—",
              note: y.y509 ? `Awarded in ${y.y509 - 1}–${String(y.y509).slice(2)}` : undefined,
            },
            {
              label: "Employment outcomes",
              value: y.emp ? `Class of ${y.emp}` : "—",
              note: "About ten months after graduation",
            },
            {
              label: "First-time bar passage",
              value: y.bar ? `${y.bar - 1} graduates` : "—",
              note: y.bar ? `Published in the ${y.bar} report` : undefined,
            },
          ]}
        />
        <DataFreshness className="mt-6 max-w-3xl">
          These datasets are published on different schedules and describe different classes. A
          school&rsquo;s profile labels each figure with the class or year it belongs to, and keeps
          earlier years available.
        </DataFreshness>
      </Band>

      {TERMS.map((t, i) => (
        <Band
          key={t.id}
          id={t.id}
          tone={i % 2 === 0 ? "fog" : "plain"}
          labelledBy={`${t.id}-h`}
          flush
          innerClassName="py-12 sm:py-16"
        >
          <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <div>
              <h2 id={`${t.id}-h`} className="t-h2">
                {t.group}
              </h2>
              <p className="text-fg-muted mt-4 text-[1.0625rem]">{t.intro}</p>
              <ul className="mt-6 space-y-3">
                {t.links.map(([label, href]) => (
                  <li key={href}>
                    <ArrowLink href={href}>{label}</ArrowLink>
                  </li>
                ))}
              </ul>
            </div>
            <dl className="rule-top">
              {t.items.map(([term, def]) => (
                <div key={term} className="border-border border-b py-5">
                  <dt className="font-serif text-[1.25rem]">{term}</dt>
                  <dd className="mt-1.5 text-[1.0625rem]">{def}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Band>
      ))}

      <Band flush innerClassName="py-12">
        <SectionIntro title="Reading these figures fairly">
          <p>
            A sorted list is not a ranking. Schools differ in size, location and the careers their
            students want, and a single figure describes one past class. PreLaw Advisor shows the
            published numbers and leaves the judgment to you.
          </p>
        </SectionIntro>
        <div className="mt-8 max-w-3xl">
          <SourceBlock
            sources={[
              {
                organization: "American Bar Association",
                title: "Standard 509 Information Reports",
                url: `${ABA_DISCLOSURES_SITE}/requiredDisclosure`,
              },
              {
                organization: "American Bar Association",
                title: "Employment Outcomes",
                url: `${ABA_DISCLOSURES_SITE}/employmentOutcomes`,
              },
              {
                organization: "American Bar Association",
                title: "Bar Passage Outcomes",
                url: `${ABA_DISCLOSURES_SITE}/barPassageOutcomes`,
              },
            ]}
          />
        </div>
      </Band>
      <Band flush innerClassName="py-12">
        <ScholarshipResources />
      </Band>
    </div>
  );
}
