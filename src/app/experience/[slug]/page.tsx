import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import { getSessionUser } from "@/lib/session";
import { closureNotice, dateOfTimestamp, listingClosure } from "@/lib/opportunities/availability";
import {
  CATEGORY_LABELS,
  CLASS_YEAR_LABELS,
  COMMITMENT_LABELS,
  COMPENSATION_LABELS,
  EMPLOYER_TYPE_LABELS,
  RECURRENCE_LABELS,
  SAVED_STATUS_LABELS,
  TERM_LABELS,
  UNDERGRAD_LABELS,
  WORK_MODE_LABELS,
  authorityLabel,
  labelOf,
} from "@/lib/opportunities/labels";
import { saveOpportunity } from "@/server/actions/opportunities";
import { backWith } from "@/server/forms";
import { getPublishedOpportunity, savedEntryFor } from "@/server/opportunities";
import { safeExternalUrl } from "@/components/data/source";
import { PageMasthead } from "@/components/editorial/layout";
import { Panel } from "@/components/ui/panel";
import { KeyFacts } from "@/components/explore/explore";
import { FlashMessage } from "@/components/ui/flash";
import { SubmitButton } from "@/components/ui/submit";
import { AvailabilityDetail, DeadlineText } from "@/components/opportunities/availability";
import { compensationOf, placeOf } from "@/components/opportunities/listing-row";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const o = await getPublishedOpportunity(slug);
  if (!o) notFound();
  const closure = listingClosure(o, todayIn(DEFAULT_TIME_ZONE));
  const recurring = o.recurrence === "recurring";
  return {
    title: `${closure && !recurring ? "Closed: " : ""}${o.title} — ${o.organization}`,
    description: `${labelOf(CATEGORY_LABELS, o.category)} at ${o.organization}. ${
      closure
        ? `${closureNotice(closure, { recurring }).title}.`
        : "Verified against the official page."
    }`,
  };
}

function Row({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[13rem_minmax(0,1fr)]">
      <dt className="text-fg-muted text-sm">{label}</dt>
      <dd className="text-[0.9375rem]">{children}</dd>
    </div>
  );
}

const notPublished = <span className="text-fg-muted">Not published</span>;

function ExternalLink({ url }: Readonly<{ url: string | null }>) {
  const href = safeExternalUrl(url);
  if (!href) return notPublished;
  return (
    <a className="link break-all" href={href} target="_blank" rel="noopener noreferrer">
      {href}
      <span className="sr-only"> (opens the organization&rsquo;s site in a new tab)</span>
    </a>
  );
}

export default async function OpportunityPage({
  params,
  searchParams,
}: Readonly<{
  params: Params;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { slug } = await params;
  const sp = await searchParams;
  const o = await getPublishedOpportunity(slug);
  if (!o) notFound();
  const today = todayIn(DEFAULT_TIME_ZONE);
  const user = await getSessionUser();
  const saved = user ? await savedEntryFor(user.id, o.id) : null;
  const opportunityId = o.id;
  const path = `/experience/${o.slug}`;

  async function onSave() {
    "use server";
    backWith(path, await saveOpportunity(opportunityId), "Saved to your opportunities.");
  }

  const verifiedOn = dateOfTimestamp(o.lastVerifiedAt);
  const retrievedOn = dateOfTimestamp(o.retrievedAt);
  const applyHref = safeExternalUrl(o.applicationUrl) ?? safeExternalUrl(o.sourceUrl);
  // Closed or expired listings stay reachable (saved links keep working) and say so first.
  const closure = listingClosure(o, today);
  const notice = closure
    ? closureNotice(closure, { recurring: o.recurrence === "recurring" })
    : null;

  return (
    <div className="bg-band pb-24">
      <PageMasthead
        tone="sand"
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/experience", label: "Experience Finder" },
          { label: o.title },
        ]}
        eyebrow={labelOf(CATEGORY_LABELS, o.category)}
        title={o.title}
        lead={o.organization}
        aside={
          <KeyFacts
            title="At a glance"
            items={[
              { label: "Organization", value: o.organization },
              { label: "Location", value: placeOf(o) },
              { label: "Compensation", value: compensationOf(o) },
              { label: "Deadline", value: <DeadlineText listing={{ ...o, deadlineText: null }} /> },
              {
                label: "Last verified",
                value: verifiedOn ? formatDateOnly(verifiedOn) : "Not verified",
              },
            ]}
            footer={
              applyHref ? (
                <a
                  href={applyHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-primary text-on-primary hover:bg-primary-strong inline-flex h-10 items-center rounded-full px-5 text-sm font-bold"
                >
                  {"Go to the official page"}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                <span className="text-fg-muted">No official application link is published.</span>
              )
            }
          />
        }
      />
      <div className="bg-band">
        <div className="page-x grid gap-6 pt-8 pb-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <FlashMessage sp={sp} />
            {notice ? <ClosureBanner notice={notice} /> : null}
            <Panel id="about" title="About this opportunity">
              <p className="max-w-3xl leading-relaxed whitespace-pre-wrap">{o.description}</p>
            </Panel>

            <Panel id="details" title="Details">
              <dl className="divide-border divide-y">
                <Row label="Organization">{o.organization}</Row>
                <Row label="Employer type">{labelOf(EMPLOYER_TYPE_LABELS, o.employerType)}</Row>
                <Row label="Location">{placeOf(o)}</Row>
                <Row label="Format">{labelOf(WORK_MODE_LABELS, o.workMode)}</Row>
                <Row label="Hours">{labelOf(COMMITMENT_LABELS, o.commitment)}</Row>
                <Row label="Terms">
                  {o.terms.length
                    ? o.terms.map((t) => labelOf(TERM_LABELS, t)).join(", ")
                    : notPublished}
                </Row>
                <Row label="Compensation">
                  <CompensationDetail
                    compensation={o.compensation}
                    compensationText={o.compensationText}
                  />
                </Row>
                <Row label="Deadline">
                  <DeadlineText listing={o} />
                </Row>
                <Row label="Application cycle">{o.cycle ?? notPublished}</Row>
                <Row label="Program schedule">{labelOf(RECURRENCE_LABELS, o.recurrence)}</Row>
                {o.areas.length ? (
                  <Row label="Areas of law">
                    {o.areas.map((a, i) => (
                      <span key={a.id}>
                        {i > 0 ? ", " : ""}
                        <Link className="link" href={`/areas-of-law/${a.slug}`}>
                          {a.name}
                        </Link>
                      </span>
                    ))}
                  </Row>
                ) : null}
              </dl>
            </Panel>

            <Panel id="elig" title="Eligibility">
              <dl className="divide-border divide-y">
                <Row label="Undergraduates">{labelOf(UNDERGRAD_LABELS, o.undergradEligible)}</Row>
                <Row label="Class years named">
                  {o.classYears.length
                    ? o.classYears.map((y) => labelOf(CLASS_YEAR_LABELS, y)).join(", ")
                    : notPublished}
                </Row>
                <Row label="Eligibility">
                  {o.eligibilityText ? (
                    <span className="whitespace-pre-wrap">{o.eligibilityText}</span>
                  ) : (
                    notPublished
                  )}
                </Row>
                <Row label="Major requirements">
                  {o.majorRequirements ?? <span className="text-fg-muted">None listed</span>}
                </Row>
                <Row label="Experience requirements">
                  {o.experienceRequirements ?? <span className="text-fg-muted">None listed</span>}
                </Row>
              </dl>
            </Panel>

            <Panel id="source" title="Source and verification">
              <dl className="divide-border divide-y">
                <Row label="Official application page">
                  <ExternalLink url={o.applicationUrl} />
                </Row>
                <Row label="Source page">
                  <ExternalLink url={o.sourceUrl} />
                </Row>
                <Row label="Source authority">
                  {o.sourceAuthority}: {authorityLabel(o.sourceAuthority)}
                </Row>
                <Row label="Retrieved">
                  {retrievedOn ? formatDateOnly(retrievedOn) : notPublished}
                </Row>
                <Row label="Last verified">
                  {verifiedOn ? formatDateOnly(verifiedOn) : "Not verified"}
                </Row>
              </dl>
              <p className="t-meta mt-3">
                PreLaw Advisor is independent and is not affiliated with {o.organization}. Details
                can change after verification; the organization&rsquo;s own page is authoritative.
              </p>
            </Panel>
          </div>

          <aside
            className="space-y-6 lg:sticky lg:top-[calc(var(--header-h,5.5rem)+1rem)] lg:self-start"
            aria-label="Status and actions"
          >
            <div className="border-border bg-surface rounded-lg border p-5">
              <h2 className="t-eyebrow text-fg-muted">Availability</h2>
              <div className="mt-2">
                <AvailabilityDetail listing={o} today={today} windowDays={o.windowDays} />
              </div>
              {applyHref ? (
                <a
                  href={applyHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pill-dark mt-4 inline-flex h-10 items-center rounded-full px-5 text-sm font-bold"
                >
                  {"Go to the official page"}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : null}
            </div>
            <div className="border-border bg-surface rounded-lg border p-5">
              <h2 className="t-eyebrow text-fg-muted">Your list</h2>
              <YourList signedIn={!!user} saved={saved} path={path} onSave={onSave} />
            </div>
            <p className="text-sm">
              <Link className="link" href={`/experience/${o.slug}/report`}>
                Report a problem with this listing
              </Link>
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}

function ClosureBanner({ notice }: Readonly<{ notice: { title: string; detail: string } }>) {
  return (
    <section
      aria-labelledby="closed-h"
      className="border-warning/40 bg-warning-soft rounded-md border-l-4 px-4 py-3"
    >
      <h2 id="closed-h" className="text-base font-bold">
        {notice.title}
      </h2>
      <p className="mt-1 text-sm">{notice.detail}</p>
      <p className="mt-1 text-sm">
        <Link className="link" href="/experience">
          Browse open listings
        </Link>
      </p>
    </section>
  );
}

function CompensationDetail({
  compensation,
  compensationText,
}: Readonly<{ compensation: string; compensationText: string | null }>) {
  if (compensation === "not_published") return notPublished;
  return (
    <>
      {labelOf(COMPENSATION_LABELS, compensation)}
      {compensationText ? (
        <span className="text-fg-muted block text-sm">{compensationText}</span>
      ) : null}
    </>
  );
}

function YourList({
  signedIn,
  saved,
  path,
  onSave,
}: Readonly<{
  signedIn: boolean;
  saved: { status: string } | null | undefined;
  path: string;
  onSave: () => Promise<void>;
}>) {
  if (!signedIn)
    return (
      <p className="mt-2 text-sm">
        <Link className="link" href={`/sign-in?next=${encodeURIComponent(path)}`}>
          Sign in
        </Link>{" "}
        to save this opportunity and track your application.
      </p>
    );
  if (saved)
    return (
      <p className="mt-2 text-sm">
        Saved · {labelOf(SAVED_STATUS_LABELS, saved.status)}.{" "}
        <Link className="link" href="/saved-opportunities">
          Manage saved opportunities
        </Link>
      </p>
    );
  return (
    <form action={onSave} className="mt-3">
      <SubmitButton size="sm" variant="secondary" pendingText="Saving…">
        Save opportunity
      </SubmitButton>
      <p className="t-meta mt-2">Private to you.</p>
    </form>
  );
}
