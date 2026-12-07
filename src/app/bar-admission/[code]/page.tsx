import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDateOnly } from "@/lib/deadlines";
import { KIND_LABELS, MPRE_LABELS, NCBE_URLS, ncbeJurisdictionUrl } from "@/lib/bar/catalog";
import { getJurisdiction } from "@/server/bar";
import { Band, PageMasthead } from "@/components/editorial/layout";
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
];

export default async function JurisdictionPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const j = await getJurisdiction(code);
  if (!j) notFound();
  const authority = j.authorityName ?? "the admitting authority";
  const href = safeExternalUrl(j.authorityUrl);
  const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

  return (
    <>
      <PageMasthead
        eyebrow={KIND_LABELS[j.kind]}
        title={`Bar admission in ${j.name}`}
        lead={`Admission to practice in ${j.name} is decided by ${authority}. Only the facts below were verified; everything else is for the authority to answer.`}
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/bar-admission", label: "Bar admission" },
          { label: j.name },
        ]}
      />
      <Band>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <section aria-labelledby="facts-h" className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="facts-h" className="t-h2">
                What NCBE lists
              </h2>
              {j.verificationStatus === "verified" ? (
                <Badge tone="success">Verified {formatDateOnly(j.retrievedOn)}</Badge>
              ) : (
                <Badge>Not verified</Badge>
              )}
            </div>
            <dl className="divide-border border-border divide-y border-y text-[0.9375rem]">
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
                </dd>
              </div>
            </dl>
            {j.notes ? <p className="text-[0.9375rem]">{j.notes}</p> : null}
            <p className="t-meta">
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
          </section>

          <section aria-labelledby="check-h" className="space-y-4">
            <h2 id="check-h" className="t-h3">
              Check with {authority}
            </h2>
            <p className="text-fg-muted text-sm">
              PreLaw Advisor has not verified these for {j.name}, and rules differ between
              jurisdictions, so one jurisdiction&rsquo;s rule never applies to another.
            </p>
            <ul className="list-disc space-y-2 pl-5 text-sm">
              {CHECK_TOPICS.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <div className="flex flex-col gap-2 text-sm">
              {href ? (
                <a href={href} className="link" {...ext}>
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
          </section>
        </div>
      </Band>
    </>
  );
}
