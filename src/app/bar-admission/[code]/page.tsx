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
import { getJurisdiction } from "@/server/bar";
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
    description: `The official bar admitting authority for ${j.name} and what NCBE publishes about its MPRE requirement and NextGen bar exam timing.`,
  };
}

/** Topics this site does not state; each sends the reader to the authority. */
const CHECK_TOPICS = [
  "Character and fitness review: what is asked, and when to apply",
  "Legal education requirements (for example, whether a J.D. from an ABA-approved school is required, and any alternatives)",
  "Application deadlines, late filing rules and fees",
  "Which bar exam is given on which date, its components and the passing score",
  "Whether and for how long an MPRE score is accepted after you take it",
  "Score transfer, admission on motion and any jurisdiction-specific course or exam",
  "Eligibility for applicants whose law degree is from outside the United States (foreign-trained lawyers)",
  "Which exam applies on your test date while the jurisdiction moves to the NextGen bar exam",
];

export default async function JurisdictionPage({
  params,
}: Readonly<{ params: Promise<{ code: string }> }>) {
  const { code } = await params;
  const j = await getJurisdiction(code);
  if (!j) notFound();
  const authority = j.authorityName ?? "the admitting authority";
  const href = safeExternalUrl(j.authorityUrl);
  const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

  const mpreMin =
    j.mpreMinimumScore ?? (j.mpreRequired === "no" ? "Not applicable" : "Not verified");
  const timing = nextgenTiming(j.nextgenFirst, todayIn(DEFAULT_TIME_ZONE));
  const nextgen = j.nextgenFirst
    ? `${j.nextgenFirst}${timing ? ` (${NEXTGEN_TIMING_LABELS[timing].toLowerCase()})` : ""}`
    : j.nextgenStatus === "not_adopted"
      ? "Not adopted (per NCBE map)"
      : "Not verified / TBA";

  return (
    <div className="bg-band pb-20">
      <PageMasthead
        eyebrow={KIND_LABELS[j.kind]}
        title={`Bar admission in ${j.name}`}
        lead={`Admission to practice in ${j.name} is decided by ${authority}. Only the facts below were verified; everything else is for the authority to answer.`}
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
          description={`PreLaw Advisor has not verified these for ${j.name}, and rules differ between jurisdictions, so one jurisdiction’s rule never applies to another.`}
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
      <div className="page-x space-y-4 pt-6">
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
