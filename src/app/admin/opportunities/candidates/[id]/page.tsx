import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DEFAULT_TIME_ZONE, todayIn } from "@/lib/deadlines";
import { requireReviewerPage } from "@/lib/opportunities/auth";
import { confirmFromForm, listingFromForm } from "@/lib/opportunities/form";
import {
  AUTOMATED_ACCESS_LABELS,
  CANDIDATE_ORIGIN_LABELS,
  CANDIDATE_STATUS_LABELS,
  FETCH_STATUS_LABELS,
  PUBLICATION_LABELS,
  authorityLabel,
  labelOf,
} from "@/lib/opportunities/labels";
import { createListingFromCandidate, decideCandidate } from "@/server/actions/opportunities";
import { backWith, str } from "@/server/forms";
import { getCandidateDetail, listActivePracticeAreas, listSources } from "@/server/opportunities";
import { safeExternalUrl } from "@/components/data/source";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { ReviewHistory } from "@/components/opportunities/history";
import { ConfirmReadFields, ListingFields } from "@/components/opportunities/listing-form";
import { AdminHeader } from "@/components/admin/admin-ui";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASON: Record<string, string> = {
  same_key: "Same organization, title and page",
  same_url: "Same URL",
  similar_title: "Same organization, similar title",
};

function Row({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <dt className="text-fg-muted text-sm">{label}</dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  );
}

const when = (d: Date | null) =>
  d ? d.toISOString().replace("T", " ").slice(0, 16) + " UTC" : "—";

function fetchLabel(status: string | null): string {
  return status ? labelOf(FETCH_STATUS_LABELS, status) : "Not checked automatically";
}

type CandidateDetail = NonNullable<Awaited<ReturnType<typeof getCandidateDetail>>>;

function RegistrySource({ detail }: Readonly<{ detail: CandidateDetail }>) {
  if (!detail.sourceName) return "None";
  return (
    <>
      {detail.sourceOrganization} — {detail.sourceName}
      <span className="text-fg-muted block text-xs">
        Authority {detail.sourceAuthority}: {authorityLabel(detail.sourceAuthority)} ·{" "}
        {labelOf(AUTOMATED_ACCESS_LABELS, detail.sourceAccess)}
      </span>
    </>
  );
}

export default async function CandidatePage({
  params,
  searchParams,
}: Readonly<{
  params: Params;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { id } = await params;
  await requireReviewerPage(`/admin/opportunities/candidates/${id}`);
  if (!UUID.test(id)) notFound();
  const sp = await searchParams;
  const [detail, sources, areas] = await Promise.all([
    getCandidateDetail(id),
    listSources(),
    listActivePracticeAreas(),
  ]);
  if (!detail) notFound();
  const { c } = detail;
  const self = `/admin/opportunities/candidates/${c.id}`;
  const candidateId = c.id;
  const open = c.status === "new" || c.status === "in_review" || c.status === "needs_info";
  const today = todayIn(DEFAULT_TIME_ZONE);
  const link = safeExternalUrl(c.url);
  const proposed = Object.entries(c.proposed ?? {}).filter(
    ([, v]) => v !== null && v !== undefined && v !== "",
  );

  async function onDecide(fd: FormData) {
    "use server";
    const res = await decideCandidate({
      candidateId,
      decision: str(fd, "decision"),
      note: str(fd, "note"),
      duplicateOfOpportunityId: str(fd, "duplicateOfOpportunityId"),
      duplicateOfCandidateId: str(fd, "duplicateOfCandidateId"),
    });
    backWith(self, res, "Saved.");
  }

  async function onCreate(fd: FormData) {
    "use server";
    const confirm = confirmFromForm(fd);
    const res = await createListingFromCandidate(
      candidateId,
      listingFromForm(fd),
      confirm.confirmRead ? confirm : null,
    );
    if (res.ok)
      backWith(
        `/admin/opportunities/${res.data.id}`,
        res,
        "Listing created as an unpublished draft.",
      );
    backWith(self, res);
  }

  return (
    <div className="space-y-10">
      <div>
        <AdminHeader
          section="Experience Finder · Candidate"
          title={c.title ?? "Untitled lead"}
          description="A lead only. A listing is created when a reviewer reads the official application page and records the details."
          back={{ href: "/admin/opportunities", label: "Review queues" }}
        />
        <FlashMessage sp={sp} />
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="cand-h" className="min-w-0 space-y-4">
          <h2 id="cand-h" className="t-h3 border-border border-b pb-2.5">
            Proposed details
          </h2>
          <p className="border-info/30 bg-info-soft rounded-md border px-3 py-2 text-sm">
            Proposed data below is unverified. Open the official page and check every field before
            creating a listing.
          </p>
          <dl className="divide-border border-border divide-y border-y">
            <Row label="Status">{labelOf(CANDIDATE_STATUS_LABELS, c.status)}</Row>
            <Row label="Origin">
              {labelOf(CANDIDATE_ORIGIN_LABELS, c.origin)}
              {detail.submitter ? ` (${detail.submitter})` : ""}
            </Row>
            <Row label="Organization">{c.organization ?? "Not given"}</Row>
            <Row label="URL">
              {link ? (
                <a
                  className="link break-all"
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                >
                  {c.url}
                </a>
              ) : (
                c.url
              )}
            </Row>
            <Row label="Page fetch">
              {fetchLabel(c.fetchStatus)}
              {c.httpStatus ? ` · HTTP ${c.httpStatus}` : ""}
              {c.checkedAt ? ` · ${when(c.checkedAt)}` : ""}
            </Row>
            <Row label="Registry source">
              <RegistrySource detail={detail} />
            </Row>
            {c.evidenceExcerpt ? <Row label="Context on page">{c.evidenceExcerpt}</Row> : null}
            {proposed.map(([k, v]) => (
              <Row key={k} label={`Proposed: ${k}`}>
                {typeof v === "string" ? v : JSON.stringify(v)}
              </Row>
            ))}
            {c.reviewerNote ? <Row label="Reviewer note">{c.reviewerNote}</Row> : null}
            <Row label="Received">{when(c.createdAt)}</Row>
            {c.opportunityId ? (
              <Row label="Linked listing">
                <Link className="link" href={`/admin/opportunities/${c.opportunityId}`}>
                  Open listing
                </Link>
              </Row>
            ) : null}
          </dl>
        </section>

        <section aria-labelledby="dup-h" className="min-w-0 space-y-3">
          <h2 id="dup-h" className="t-h3 border-border border-b pb-2.5">
            Possible duplicates
          </h2>
          {detail.dups.listings.length + detail.dups.candidates.length === 0 ? (
            <p className="text-fg-muted text-sm">No matching listings or open candidates.</p>
          ) : (
            <ul className="divide-border border-border divide-y border-y text-sm">
              {detail.dups.listings.map(({ item, reason }) => (
                <li key={item.id} className="py-2">
                  <Link className="link font-semibold" href={`/admin/opportunities/${item.id}`}>
                    Listing: {item.title}
                  </Link>
                  <span className="text-fg-muted block text-xs">
                    {item.organization} · {labelOf(PUBLICATION_LABELS, item.publicationStatus)} ·{" "}
                    {REASON[reason]}
                  </span>
                </li>
              ))}
              {detail.dups.candidates.map(({ item, reason }) => (
                <li key={item.id} className="py-2">
                  <Link
                    className="link font-semibold"
                    href={`/admin/opportunities/candidates/${item.id}`}
                  >
                    Candidate: {item.title ?? item.url}
                  </Link>
                  <span className="text-fg-muted block text-xs">
                    {item.organization ?? "Organization not given"} ·{" "}
                    {labelOf(CANDIDATE_STATUS_LABELS, item.status)} · {REASON[reason]}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h2 className="t-h3 pt-4">Decision</h2>
          <form action={onDecide} className="space-y-3">
            <Field label="Decision" htmlFor="decision">
              <Select id="decision" name="decision" defaultValue="in_review">
                <option value="in_review">{open ? "Start review" : "Reopen for review"}</option>
                {open ? (
                  <>
                    <option value="needs_info">Needs information</option>
                    <option value="rejected">Reject</option>
                    <option value="duplicate">Duplicate / merge into a listing</option>
                  </>
                ) : null}
              </Select>
            </Field>
            {open ? (
              <>
                <Field
                  label="Duplicate of listing"
                  htmlFor="duplicateOfOpportunityId"
                  hint="For a duplicate: the candidate is linked to this listing."
                >
                  <Select
                    id="duplicateOfOpportunityId"
                    name="duplicateOfOpportunityId"
                    defaultValue={c.duplicateOfOpportunityId ?? ""}
                  >
                    <option value="">None</option>
                    {detail.dups.listings.map(({ item }) => (
                      <option key={item.id} value={item.id}>
                        {item.organization} — {item.title}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="…or duplicate of candidate" htmlFor="duplicateOfCandidateId">
                  <Select
                    id="duplicateOfCandidateId"
                    name="duplicateOfCandidateId"
                    defaultValue={c.duplicateOfCandidateId ?? ""}
                  >
                    <option value="">None</option>
                    {detail.dups.candidates.map(({ item }) => (
                      <option key={item.id} value={item.id}>
                        {item.organization ?? "?"} — {item.title ?? item.url}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            ) : null}
            <Field label="Note" htmlFor="note" hint="Required to reject or ask for information.">
              <Textarea id="note" name="note" maxLength={2000} rows={2} />
            </Field>
            <SubmitButton size="sm" variant="secondary">
              Save decision
            </SubmitButton>
          </form>
        </section>
      </div>

      {open ? (
        <section aria-labelledby="create-h" className="space-y-4">
          <div className="border-border border-b pb-2.5">
            <h2 id="create-h" className="t-h3">
              Create a listing from this candidate
            </h2>
            <p className="t-meta mt-1">
              Fill every field from the official application page. The listing is saved as an
              unpublished draft; with the confirmation below it is marked verified. Only an
              administrator can publish.
            </p>
          </div>
          <form action={onCreate} className="max-w-4xl space-y-6">
            <ListingFields
              d={{
                organization: c.organization ?? detail.sourceOrganization,
                title: c.title,
                sourceUrl: c.url,
                sourceId: c.sourceId,
                sourceAuthority: detail.sourceAuthority,
                evidenceExcerpt: null,
              }}
              sources={sources}
              areas={areas}
            />
            <ConfirmReadFields today={today} />
            <SubmitButton>Create listing</SubmitButton>
          </form>
        </section>
      ) : null}

      <section aria-labelledby="hist-h" className="space-y-3">
        <h2 id="hist-h" className="t-h3">
          History
        </h2>
        <ReviewHistory rows={detail.history} />
      </section>
    </div>
  );
}
