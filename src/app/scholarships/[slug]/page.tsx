import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import { getSessionUser } from "@/lib/session";
import { dateOfTimestamp } from "@/lib/opportunities/availability";
import {
  GEOGRAPHY_SCOPE_LABELS,
  RECURRENCE_LABELS,
  SAVED_SCHOLARSHIP_STATUS_LABELS,
  SPONSOR_TYPE_LABELS,
  STAGE_LABELS,
  amountLabel,
  geographyLabel,
  renewableLabel,
} from "@/lib/scholarships/labels";
import {
  STATUS_LABELS,
  scholarshipStatus,
  statusExplanation,
  type ScholarshipStatus,
} from "@/lib/scholarships/status";
import { saveScholarship } from "@/server/actions/scholarships";
import { backWith } from "@/server/forms";
import { getPublicScholarship, savedScholarshipFor } from "@/server/scholarships";
import { safeExternalUrl } from "@/components/data/source";
import { PageMasthead } from "@/components/editorial/layout";
import { KeyFacts } from "@/components/explore/explore";
import { Panel } from "@/components/ui/panel";
import { FlashMessage } from "@/components/ui/flash";
import { SubmitButton } from "@/components/ui/submit";
import { ScholarshipDeadline, StatusBadge } from "@/components/scholarships/scholarship-row";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const s = await getPublicScholarship(slug, todayIn(DEFAULT_TIME_ZONE));
  if (!s) notFound();
  return {
    title: `${s.name} — ${s.provider}`,
    description: `${STATUS_LABELS[s.status]}. ${amountLabel(s)}. Checked on ${s.provider}'s own page.`,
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

const notReported = <span className="text-fg-muted">Not reported</span>;

/** The date a reviewer last verified the record, or that no one has. */
const verifiedLabel = (on: string | null) => (on ? formatDateOnly(on) : "Not verified");

type PublicScholarship = NonNullable<Awaited<ReturnType<typeof getPublicScholarship>>>;

/** Who may apply: stated eligibility, stages, academic requirements and geography. */
function EligibilityPanel({ s }: Readonly<{ s: PublicScholarship }>) {
  return (
    <Panel id="eligibility" title="Eligibility">
      <dl className="divide-border divide-y">
        <Row label="Who can apply">
          {s.eligibility ? (
            <span className="whitespace-pre-wrap">{s.eligibility}</span>
          ) : (
            notReported
          )}
        </Row>
        <Row label="Stage">
          {s.audienceStages.length
            ? s.audienceStages.map((st) => STAGE_LABELS[st]).join("; ")
            : notReported}
        </Row>
        <Row label="Academic requirements">{s.academicRequirements ?? notReported}</Row>
        <Row label="Geography">
          {GEOGRAPHY_SCOPE_LABELS[s.geographyScope]}
          {s.geographyStates.length ? ` — ${geographyLabel(s).split(": ")[1]}` : ""}
          {s.geographyNote ? (
            <span className="text-fg-muted block text-sm">{s.geographyNote}</span>
          ) : null}
        </Row>
      </dl>
    </Panel>
  );
}

function ExternalHref({ url }: Readonly<{ url: string | null }>) {
  const href = safeExternalUrl(url);
  if (!href) return notReported;
  return (
    <a className="link break-all" href={href} target="_blank" rel="noopener noreferrer">
      {href}
      <span className="sr-only"> (opens the provider&rsquo;s site in a new tab)</span>
    </a>
  );
}

const EVIDENCE_LABELS: Record<string, string> = {
  eligibility: "Eligibility",
  amount: "Amount",
  deadline: "Deadline",
  opening: "Application opening",
  other: "Other",
};

export default async function ScholarshipPage({
  params,
  searchParams,
}: Readonly<{ params: Params; searchParams: Promise<Record<string, string | undefined>> }>) {
  const { slug } = await params;
  const sp = await searchParams;
  const today = todayIn(DEFAULT_TIME_ZONE);
  const s = await getPublicScholarship(slug, today);
  if (!s) notFound();
  const user = await getSessionUser();
  const saved = user ? await savedScholarshipFor(user.id, s.id) : null;
  const scholarshipId = s.id;
  const path = `/scholarships/${s.slug}`;

  async function onSave() {
    "use server";
    backWith(path, await saveScholarship(scholarshipId), "Saved to your scholarships.");
  }

  const verifiedOn = dateOfTimestamp(s.lastVerifiedAt);
  const retrievedOn = dateOfTimestamp(s.retrievedAt);
  const status = scholarshipStatus({ ...s, lastVerifiedOn: verifiedOn }, today);
  const applyHref = safeExternalUrl(s.applicationUrl) ?? safeExternalUrl(s.sourceUrl);
  const evidence = Object.entries(s.evidence).filter(([, v]) => typeof v === "string" && v);

  return (
    <div className="bg-band pb-24">
      <PageMasthead
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/scholarships", label: "Scholarship Finder" },
          { label: s.name },
        ]}
        eyebrow={SPONSOR_TYPE_LABELS[s.sponsorType]}
        title={s.name}
        lead={s.provider}
        aside={
          <KeyFacts
            title="At a glance"
            items={[
              { label: "Amount", value: amountLabel(s) },
              { label: "Deadline", value: <ScholarshipDeadline s={s} /> },
              { label: "Status", value: STATUS_LABELS[s.status] },
              { label: "Where", value: geographyLabel(s) },
              {
                label: "Last verified",
                value: verifiedLabel(verifiedOn),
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
                  {"Go to the provider’s page"}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : null
            }
          />
        }
      />
      <div className="page-x grid gap-6 pt-8 pb-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <FlashMessage sp={sp} />
          {s.status === "closed" || s.status === "discontinued" ? (
            <ClosedBanner status={s.status} text={statusExplanation(s, status)} />
          ) : null}

          <Panel id="award" title="Award">
            <dl className="divide-border divide-y">
              <Row label="Amount">{amountLabel(s)}</Row>
              {s.amountText && (s.amountMinUsd !== null || s.amountMaxUsd !== null) ? (
                <Row label="As the provider states it">{s.amountText}</Row>
              ) : null}
              <Row label="Renewable">{renewableLabel(s.renewable)}</Row>
              <Row label="Offered">
                {s.recurrence ? RECURRENCE_LABELS[s.recurrence] : notReported}
              </Row>
              {s.areas.length ? (
                <Row label="Areas of law">
                  {s.areas.map((a, i) => (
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

          <EligibilityPanel s={s} />

          <Panel id="dates" title="Dates">
            <dl className="divide-border divide-y">
              <Row label="Applications open">
                {s.opensOn ? formatDateOnly(s.opensOn) : (s.opensText ?? notReported)}
              </Row>
              <Row label="Deadline">
                <ScholarshipDeadline s={s} />
              </Row>
              {s.deadlineText ? <Row label="Deadline as printed">{s.deadlineText}</Row> : null}
              <Row label="Cycle">{s.deadlineCycle ?? notReported}</Row>
              <Row label="Status">
                <StatusBadge status={s.status} />
                <span className="text-fg-muted mt-1 block text-sm">
                  {statusExplanation(s, status)}
                </span>
              </Row>
            </dl>
          </Panel>

          <Panel id="source" title="Source and verification">
            <dl className="divide-border divide-y">
              <Row label="Provider&rsquo;s page">
                <ExternalHref url={s.sourceUrl} />
              </Row>
              {s.applicationUrl && s.applicationUrl !== s.sourceUrl ? (
                <Row label="Application">
                  <ExternalHref url={s.applicationUrl} />
                </Row>
              ) : null}
              <Row label="Read on">{retrievedOn ? formatDateOnly(retrievedOn) : notReported}</Row>
              <Row label="Last verified">{verifiedLabel(verifiedOn)}</Row>
              <Row label="Verified by">{s.reviewedBy ?? notReported}</Row>
            </dl>
            {evidence.length ? (
              <div className="mt-4">
                <h3 className="t-eyebrow text-fg-muted">Words on the provider&rsquo;s page</h3>
                <ul className="mt-2 space-y-3">
                  {evidence.map(([k, v]) => (
                    <li key={k}>
                      <p className="text-fg-muted text-xs font-semibold">
                        {EVIDENCE_LABELS[k] ?? k}
                      </p>
                      <blockquote className="border-border-strong mt-1 border-l-2 pl-3 text-sm">
                        {v}
                      </blockquote>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="t-meta mt-4">
              PreLaw Advisor is independent and is not affiliated with {s.provider}. Details can
              change after verification; the provider&rsquo;s own page is authoritative.
            </p>
          </Panel>
        </div>

        <aside
          className="space-y-6 lg:sticky lg:top-[calc(var(--header-h,5.5rem)+1rem)] lg:self-start"
          aria-label="Status and actions"
        >
          <div className="border-border bg-surface rounded-lg border p-5">
            <h2 className="t-eyebrow text-fg-muted">Status</h2>
            <div className="mt-2">
              <StatusBadge status={s.status} />
            </div>
            <p className="text-fg-muted mt-2 text-sm">{statusExplanation(s, status)}</p>
          </div>
          <div className="border-border bg-surface rounded-lg border p-5">
            <h2 className="t-eyebrow text-fg-muted">Your list</h2>
            <YourList signedIn={!!user} saved={saved} path={path} onSave={onSave} />
          </div>
          <p className="text-sm">
            <Link
              className="link"
              href={`/report?page=${encodeURIComponent(path)}&category=broken_source_link`}
            >
              Report a problem with this scholarship
            </Link>
          </p>
        </aside>
      </div>
    </div>
  );
}

function ClosedBanner({
  status,
  text,
}: Readonly<{ status: Extract<ScholarshipStatus, "closed" | "discontinued">; text: string }>) {
  return (
    <section
      aria-labelledby="closed-h"
      className="border-warning/40 bg-warning-soft rounded-md border-l-4 px-4 py-3"
    >
      <h2 id="closed-h" className="text-base font-bold">
        {STATUS_LABELS[status]}
      </h2>
      <p className="mt-1 text-sm">{text}</p>
      <p className="mt-1 text-sm">
        <Link className="link" href="/scholarships?status=open">
          Browse scholarships that are not closed
        </Link>
      </p>
    </section>
  );
}

function YourList({
  signedIn,
  saved,
  path,
  onSave,
}: Readonly<{
  signedIn: boolean;
  saved: { status: keyof typeof SAVED_SCHOLARSHIP_STATUS_LABELS } | null;
  path: string;
  onSave: () => Promise<void>;
}>) {
  if (!signedIn)
    return (
      <p className="mt-2 text-sm">
        <Link className="link" href={`/sign-in?next=${encodeURIComponent(path)}`}>
          Sign in
        </Link>{" "}
        to save this scholarship and track your application.
      </p>
    );
  if (saved)
    return (
      <p className="mt-2 text-sm">
        Saved · {SAVED_SCHOLARSHIP_STATUS_LABELS[saved.status]}.{" "}
        <Link className="link" href="/saved-scholarships">
          Manage saved scholarships
        </Link>
      </p>
    );
  return (
    <form action={onSave} className="mt-3">
      <SubmitButton size="sm" variant="secondary" pendingText="Saving…">
        Save scholarship
      </SubmitButton>
      <p className="t-meta mt-2">Private to you. Track your status and your own deadline.</p>
    </form>
  );
}
