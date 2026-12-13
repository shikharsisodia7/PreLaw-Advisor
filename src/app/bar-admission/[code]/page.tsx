import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import {
  KIND_LABELS,
  MPRE_LABELS,
  NCBE_URLS,
  NEXTGEN_TIMING_LABELS,
  ncbeJurisdictionUrl,
  nextgenTiming,
} from "@/lib/bar/catalog";
import { RelatedResources } from "@/components/resources/related-resources";
import { getJurisdiction, getJurisdictionFacts } from "@/server/bar";
import { RequirementRows } from "@/components/planning/bar-requirements";
import { PageMasthead } from "@/components/editorial/layout";
import { KeyFacts } from "@/components/explore/explore";
import { Panel } from "@/components/ui/panel";
import { safeExternalUrl } from "@/components/data/source";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const j = await getJurisdiction(code);
  if (!j) notFound();
  return {
    title: `Bar admission in ${j.name}`,
    description: `The official bar admitting authority for ${j.name} and what NCBE publishes about its bar exam, MPRE, education, admission on motion, UBE score transfer, character and fitness, and NextGen timing.`,
  };
}

/** Topics this site does not state; each sends the reader to the authority. */
const CHECK_TOPICS = [
  "Application deadlines, late filing rules and fees",
  "Exam dates, the passing score and any jurisdiction-specific course or test",
  "What the character and fitness application asks, and its own deadlines",
  "How the rules apply to your own education, practice history or record",
  "Which exam applies on your test date while the jurisdiction moves to the NextGen bar exam",
  "Any change made after the dates shown on this page",
];

/** The first NextGen administration with its timing, or why none is shown. */
function nextgenSummary(
  first: string | null,
  status: string | null,
  timing: keyof typeof NEXTGEN_TIMING_LABELS | null,
): string {
  if (!first) return status === "not_adopted" ? "Not adopted (per NCBE map)" : "Not verified / TBA";
  if (!timing) return first;
  return `${first} (${NEXTGEN_TIMING_LABELS[timing].toLowerCase()})`;
}

export default async function JurisdictionPage({
  params,
}: Readonly<{ params: Promise<{ code: string }> }>) {
  const { code } = await params;
  const j = await getJurisdiction(code);
  if (!j) notFound();
  const facts = (await getJurisdictionFacts([j.code])).get(j.code);
  const today = todayIn(DEFAULT_TIME_ZONE);
  const authority = j.authorityName ?? "the admitting authority";
  const href = safeExternalUrl(j.authorityUrl);
  const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

  const mpreMin =
    j.mpreMinimumScore ?? (j.mpreRequired === "no" ? "Not applicable" : "Not verified");
  const timing = nextgenTiming(j.nextgenFirst, today);
  const nextgen = nextgenSummary(j.nextgenFirst, j.nextgenStatus, timing);

  return (
    <div className="bg-band pb-20">
      <PageMasthead
        eyebrow={KIND_LABELS[j.kind]}
        title={`Bar admission in ${j.name}`}
        lead={`Admission to practice in ${j.name} is decided by ${authority}. The facts below come from NCBE, each with its source and the date it was read; the authority's own rules govern.`}
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/bar-admission", label: "Bar admission" },
          { label: j.name },
        ]}
        aside={
          <KeyFacts
            title="What NCBE lists"
            items={[
              { label: "MPRE", value: MPRE_LABELS[j.mpreRequired] },
              {
                label: "MPRE minimum passing score",
                value: mpreMin,
                note: j.mpreMinimumScore ? "Scaled score, 50–150 scale" : undefined,
              },
              { label: "First NextGen UBE", value: nextgen },
              {
                label: "Last verified",
                value:
                  j.verificationStatus === "verified" && j.retrievedOn
                    ? formatDateOnly(j.retrievedOn)
                    : "Not verified",
              },
            ]}
            footer={
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                <Link
                  href={`/bar-admission?compare=${j.code}#directory`}
                  className="text-primary hover:text-primary-strong font-semibold underline underline-offset-4"
                >
                  Compare with other jurisdictions
                </Link>
              </span>
            }
          />
        }
      />
      <div className="page-x grid gap-6 pt-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <Panel
          id="facts"
          title={
            <span className="flex flex-wrap items-center gap-3">
              Details and source
              {j.verificationStatus === "verified" ? (
                <Badge tone="success">Verified {formatDateOnly(j.retrievedOn)}</Badge>
              ) : (
                <Badge>Not verified</Badge>
              )}
            </span>
          }
        >
          <dl className="divide-border divide-y text-[0.9375rem]">
            <div className="grid gap-1 py-3 sm:grid-cols-[14rem_1fr]">
              <dt className="text-fg-muted">Admitting authority</dt>
              <dd>
                {href ? (
                  <a href={href} className="link" {...ext}>
                    {authority}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  authority
                )}
              </dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[14rem_1fr]">
              <dt className="text-fg-muted">MPRE</dt>
              <dd>{MPRE_LABELS[j.mpreRequired]}</dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[14rem_1fr]">
              <dt className="text-fg-muted">MPRE minimum passing score</dt>
              <dd className="num">
                {j.mpreMinimumScore ?? (
                  <span className="text-fg-muted italic">
                    {j.mpreRequired === "no" ? "Not applicable" : "Not verified"}
                  </span>
                )}
                {j.mpreMinimumScore ? (
                  <span className="t-meta"> (scaled score, 50–150 scale)</span>
                ) : null}
              </dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[14rem_1fr]">
              <dt className="text-fg-muted">First NextGen UBE administration</dt>
              <dd>
                {j.nextgenFirst ??
                  (j.nextgenStatus === "not_adopted" ? (
                    "Not adopted (per NCBE map)"
                  ) : (
                    <span className="text-fg-muted italic">Not verified / TBA</span>
                  ))}
                {timing === "announced" ? (
                  <span className="t-meta block">
                    An announced future change: until then, the jurisdiction&rsquo;s current exam
                    applies.
                  </span>
                ) : null}
                {timing === "passed" || timing === "this_month" ? (
                  <span className="t-meta block">
                    {NEXTGEN_TIMING_LABELS[timing]}. Confirm with the admitting authority which exam
                    it gives now.
                  </span>
                ) : null}
              </dd>
            </div>
          </dl>
          {j.notes ? <p className="mt-4 text-[0.9375rem]">{j.notes}</p> : null}
          <p className="t-meta mt-4">
            Source:{" "}
            <a href={j.sourceUrl ?? ncbeJurisdictionUrl(j.code)} className="link" {...ext}>
              NCBE&rsquo;s {j.name} page
            </a>{" "}
            and{" "}
            <a href={NCBE_URLS.nextgenDecisions} className="link" {...ext}>
              NextGen UBE decisions table
            </a>
            , read {formatDateOnly(j.retrievedOn)}.
          </p>
        </Panel>

        <Panel
          id="check"
          title={`Check with ${authority}`}
          description={`PreLaw Advisor does not list these for ${j.name}, and rules differ between jurisdictions, so one jurisdiction’s rule never applies to another.`}
          className="lg:self-start"
        >
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {CHECK_TOPICS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <div className="border-border mt-5 flex flex-col gap-2 border-t pt-4 text-sm">
            {href ? (
              <a href={href} className="link font-semibold" {...ext}>
                Visit {authority}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : null}
            <a href={ncbeJurisdictionUrl(j.code)} className="link" {...ext}>
              NCBE summary and contact details for {j.name}
            </a>
            <Link href="/bar-planning" className="link">
              Track your MPRE scores and target jurisdictions
            </Link>
          </div>
        </Panel>
      </div>
      <div className="page-x space-y-6 pt-6">
        <Panel
          id="requirements"
          title="Current rules"
          description={`What NCBE's Comprehensive Guide to Bar Admission Requirements reports for ${j.name}. Summaries are in PreLaw Advisor's words; follow each source for the full text.`}
        >
          <RequirementRows data={facts} authority={authority} today={today} timing="current" />
        </Panel>
        <Panel
          id="announced"
          title="Announced changes"
          description="Changes NCBE lists with a future start date. They do not apply yet."
        >
          <RequirementRows data={facts} authority={authority} today={today} timing="announced" />
        </Panel>
        <p className="t-meta">
          General information summarized from official sources, not legal advice about your own
          eligibility. Only {authority} can decide whether you qualify.
        </p>
        <RelatedResources
          categories={["bar_admission", "character_fitness"]}
          title="Official bar admission resources"
        />
      </div>
    </div>
  );
}
