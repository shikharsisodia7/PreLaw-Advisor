import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import { requireReviewerPage } from "@/lib/opportunities/auth";
import { FAILURE_FLAG_THRESHOLD, dateOfTimestamp } from "@/lib/opportunities/availability";
import { confirmFromForm, listingFromForm } from "@/lib/opportunities/form";
import {
  AUTO_CHECK_RESULT_LABELS,
  AUTOMATED_ACCESS_LABELS,
  AVAILABILITIES,
  AVAILABILITY_LABELS,
  PUBLICATION_LABELS,
  authorityLabel,
  labelOf,
} from "@/lib/opportunities/labels";
import { ISSUE_CATEGORY_LABELS, ISSUE_STATUS_LABELS } from "@/lib/issue-reports";
import {
  approveListingRevision,
  publishListing,
  recordManualCheck,
  rejectListingRevision,
  setListingClosed,
  unpublishListing,
  updateListing,
  verifyListing,
} from "@/server/actions/opportunities";
import { backWith, str } from "@/server/forms";
import { getListingDetail, listActivePracticeAreas, listSources } from "@/server/opportunities";
import { safeExternalUrl } from "@/components/data/source";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Select, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { AvailabilityDetail } from "@/components/opportunities/availability";
import { DiffList, ReviewHistory, VerificationHistory } from "@/components/opportunities/history";
import {
  ConfirmReadFields,
  ListingFields,
  type ListingDefaults,
} from "@/components/opportunities/listing-form";
import { AdminHeader } from "@/components/admin/admin-ui";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

type ListingDetail = NonNullable<Awaited<ReturnType<typeof getListingDetail>>>;
type Listing = ListingDetail["o"];
type PendingRevision = NonNullable<ListingDetail["pendingRevision"]>;
type FormAction = (fd: FormData) => Promise<void>;

function lastAutoCheckText(o: Listing): string {
  const autoCheckedOn = dateOfTimestamp(o.lastAutoCheckAt);
  if (!autoCheckedOn || !o.lastAutoCheckResult) return "None recorded";
  const result = labelOf(AUTO_CHECK_RESULT_LABELS, o.lastAutoCheckResult);
  return `${formatDateOnly(autoCheckedOn)} — ${result} (not a verification)`;
}

function sourceText(detail: ListingDetail): string {
  if (!detail.sourceName) return "No registry source";
  const access = labelOf(AUTOMATED_ACCESS_LABELS, detail.sourceAccess);
  return `${detail.sourceOrganization} — ${detail.sourceName} (${access})`;
}

function editNote(editNeedsApproval: boolean, published: boolean): string {
  if (editNeedsApproval) {
    return " This listing is published, so your changes are sent to an administrator for approval. The public page does not change until an administrator approves them.";
  }
  return published ? " Your changes to this published listing go live when you save." : "";
}

function editResultMessage(pending: boolean): string {
  return pending
    ? "Edit sent for administrator approval. The published listing is unchanged until then."
    : "Listing updated.";
}

function ListingBadges({ o, published }: Readonly<{ o: Listing; published: boolean }>) {
  const verifiedOn = dateOfTimestamp(o.lastVerifiedAt);
  return (
    <div className="-mt-3 flex flex-wrap gap-2">
      <Badge tone={published ? "success" : "neutral"}>
        {labelOf(PUBLICATION_LABELS, o.publicationStatus)}
      </Badge>
      <Badge tone={o.verificationStatus === "verified" ? "success" : "warning"}>
        {o.verificationStatus === "verified"
          ? `Verified ${formatDateOnly(verifiedOn)}`
          : "Not verified"}
      </Badge>
      {o.consecutiveCheckFailures >= FAILURE_FLAG_THRESHOLD ? (
        <Badge tone="danger">
          {o.consecutiveCheckFailures} failed checks in a row — needs a person
        </Badge>
      ) : null}
    </div>
  );
}

function ClosePanel({ o, onClose }: Readonly<{ o: Listing; onClose: FormAction }>) {
  return (
    <Panel
      id="close"
      title={o.availability === "closed" ? "Reopen" : "Mark closed"}
      description={
        o.availability === "closed"
          ? "Reopening sets availability back to “Not verified” until someone verifies it."
          : "Closed listings stay published but are hidden from the directory by default; their page stays reachable with a “Closed” label. Only an administrator unpublishes."
      }
    >
      <form action={onClose} className="space-y-3">
        <input type="hidden" name="closed" value={o.availability === "closed" ? "0" : "1"} />
        <Field label="What did you check?" htmlFor="close-note" required>
          <Textarea id="close-note" name="note" required maxLength={2000} rows={2} />
        </Field>
        <SubmitButton size="sm" variant="secondary">
          {o.availability === "closed" ? "Reopen" : "Mark closed"}
        </SubmitButton>
      </form>
    </Panel>
  );
}

function ListingFacts({ detail }: Readonly<{ detail: ListingDetail }>) {
  const { o } = detail;
  return (
    <dl className="t-meta flex flex-wrap gap-x-6 gap-y-1">
      <div>
        <dt className="inline">Next check: </dt>
        <dd className="inline">
          {o.nextCheckDue ? formatDateOnly(o.nextCheckDue) : "Not scheduled"}
        </dd>
      </div>
      <div>
        <dt className="inline">Last automatic check: </dt>
        <dd className="inline">{lastAutoCheckText(o)}</dd>
      </div>
      <div>
        <dt className="inline">Source: </dt>
        <dd className="inline">{sourceText(detail)}</dd>
      </div>
      <div>
        <dt className="inline">Authority: </dt>
        <dd className="inline">
          {o.sourceAuthority} — {authorityLabel(o.sourceAuthority)}
        </dd>
      </div>
    </dl>
  );
}

function ListingLinks({ o, published }: Readonly<{ o: Listing; published: boolean }>) {
  return (
    <p className="flex flex-wrap gap-x-5 text-sm">
      {safeExternalUrl(o.applicationUrl) ? (
        <a
          className="link"
          href={safeExternalUrl(o.applicationUrl)!}
          target="_blank"
          rel="noopener noreferrer nofollow"
        >
          Official application page
        </a>
      ) : null}
      {safeExternalUrl(o.sourceUrl) ? (
        <a
          className="link"
          href={safeExternalUrl(o.sourceUrl)!}
          target="_blank"
          rel="noopener noreferrer nofollow"
        >
          Source page
        </a>
      ) : null}
      {published ? (
        <Link className="link" href={`/experience/${o.slug}`}>
          Public page
        </Link>
      ) : null}
    </p>
  );
}

function PendingEdit({
  pending,
  isAdmin,
  onApproveEdit,
  onRejectEdit,
}: Readonly<{
  pending: PendingRevision;
  isAdmin: boolean;
  onApproveEdit: FormAction;
  onRejectEdit: FormAction;
}>) {
  return (
    <section
      aria-labelledby="pending-h"
      className="border-warning/40 bg-warning-soft space-y-3 rounded-md border p-5"
    >
      <h2 id="pending-h" className="t-h3">
        Proposed edit awaiting administrator approval
      </h2>
      <p className="text-sm">
        Proposed by {pending.submitter ?? "a reviewer who no longer has an account"} on{" "}
        {formatDateOnly(dateOfTimestamp(pending.r.submittedAt))}. The public page still shows the
        current listing; nothing below changes it until an administrator approves.
      </p>
      <DiffList diff={pending.r.diff} open />
      {isAdmin ? (
        <div className="grid gap-4 pt-2 lg:grid-cols-2">
          <form action={onApproveEdit} className="space-y-3">
            <Field label="Note (optional)" htmlFor="approve-note">
              <Textarea id="approve-note" name="note" maxLength={2000} rows={2} />
            </Field>
            <SubmitButton size="sm">Approve and apply edit</SubmitButton>
          </form>
          <form action={onRejectEdit} className="space-y-3">
            <Field label="Reason for rejecting" htmlFor="reject-note" required>
              <Textarea id="reject-note" name="note" required maxLength={2000} rows={2} />
            </Field>
            <ConfirmSubmit
              message="Reject this proposed edit? The listing stays as it is."
              variant="danger"
            >
              Reject edit
            </ConfirmSubmit>
          </form>
        </div>
      ) : (
        <p className="t-meta">
          Only an administrator can approve or reject it. Saving the edit form again replaces this
          proposal.
        </p>
      )}
    </section>
  );
}

function PublicationControls({
  o,
  isAdmin,
  published,
  onPublish,
  onUnpublish,
}: Readonly<{
  o: Listing;
  isAdmin: boolean;
  published: boolean;
  onPublish: FormAction;
  onUnpublish: FormAction;
}>) {
  if (!isAdmin) {
    return (
      <p className="text-sm">
        Status: {labelOf(PUBLICATION_LABELS, o.publicationStatus)}. Ask an administrator to
        {published ? " unpublish" : " publish"} it.
      </p>
    );
  }
  if (published) {
    return (
      <form action={onUnpublish} className="space-y-3">
        <Field label="Reason for unpublishing" htmlFor="unpub-note" required>
          <Textarea id="unpub-note" name="note" required maxLength={2000} rows={2} />
        </Field>
        <ConfirmSubmit
          message="Unpublish this listing? It disappears from the public directory."
          variant="danger"
        >
          Unpublish
        </ConfirmSubmit>
      </form>
    );
  }
  return (
    <form action={onPublish} className="space-y-3">
      <Field label="Note (optional)" htmlFor="pub-note">
        <Textarea id="pub-note" name="note" maxLength={2000} rows={2} />
      </Field>
      <SubmitButton size="sm" disabled={o.verificationStatus !== "verified"}>
        Publish
      </SubmitButton>
      {o.verificationStatus !== "verified" ? (
        <p className="t-meta">Verify the listing first; unverified listings cannot be published.</p>
      ) : null}
    </form>
  );
}

function StudentReports({
  reports,
  isAdmin,
}: Readonly<{ reports: ListingDetail["reports"]; isAdmin: boolean }>) {
  if (!reports.length) {
    return <p className="text-fg-muted text-sm">No reports about this listing.</p>;
  }
  return (
    <ul className="divide-border border-border divide-y border-y text-sm">
      {reports.map((r) => (
        <li key={r.number} className="py-2">
          {isAdmin ? (
            <Link className="link font-semibold" href={`/admin/issues/${r.number}`}>
              #{r.number}
            </Link>
          ) : (
            <span className="font-semibold">#{r.number}</span>
          )}{" "}
          {ISSUE_CATEGORY_LABELS[r.category]} · {ISSUE_STATUS_LABELS[r.status]} ·{" "}
          {formatDateOnly(dateOfTimestamp(r.createdAt))}
        </li>
      ))}
    </ul>
  );
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Panel({
  id,
  title,
  children,
  description,
}: Readonly<{
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}>) {
  return (
    <section
      aria-labelledby={`${id}-h`}
      className="border-border bg-surface space-y-3 rounded-md border p-5"
    >
      <h3 id={`${id}-h`} className="text-lg font-bold">
        {title}
      </h3>
      {description ? <p className="t-meta">{description}</p> : null}
      {children}
    </section>
  );
}

export default async function ListingAdminPage({
  params,
  searchParams,
}: Readonly<{
  params: Params;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { id } = await params;
  const { isAdmin } = await requireReviewerPage(`/admin/opportunities/${id}`);
  if (!UUID.test(id)) notFound();
  const sp = await searchParams;
  const [detail, sources, areas] = await Promise.all([
    getListingDetail(id),
    listSources(),
    listActivePracticeAreas(),
  ]);
  if (!detail) notFound();
  const { o } = detail;
  const listingId = o.id;
  const self = `/admin/opportunities/${o.id}`;
  const today = todayIn(DEFAULT_TIME_ZONE);
  const published = o.publicationStatus === "published";
  const pending = detail.pendingRevision;
  const revisionId = pending?.r.id ?? null;
  // A reviewer's edit to a published listing waits for an administrator (editDecision).
  const editNeedsApproval = published && !isAdmin;

  async function onEdit(fd: FormData) {
    "use server";
    const res = await updateListing(listingId, listingFromForm(fd));
    backWith(self, res, editResultMessage(res.ok && res.data.pending));
  }
  async function onApproveEdit(fd: FormData) {
    "use server";
    if (!revisionId) return;
    backWith(
      self,
      await approveListingRevision(revisionId, str(fd, "note")),
      "Edit approved and applied.",
    );
  }
  async function onRejectEdit(fd: FormData) {
    "use server";
    if (!revisionId) return;
    backWith(self, await rejectListingRevision(revisionId, str(fd, "note")), "Edit rejected.");
  }
  async function onVerify(fd: FormData) {
    "use server";
    const res = await verifyListing(listingId, confirmFromForm(fd), {
      availability: str(fd, "availability"),
      evidenceExcerpt: str(fd, "evidenceExcerpt"),
      note: str(fd, "note"),
    });
    backWith(self, res, "Verification recorded.");
  }
  async function onCheck(fd: FormData) {
    "use server";
    const res = await recordManualCheck({
      opportunityId: listingId,
      result: str(fd, "result"),
      note: str(fd, "note"),
    });
    backWith(self, res, "Check recorded.");
  }
  async function onClose(fd: FormData) {
    "use server";
    const res = await setListingClosed(listingId, str(fd, "closed") === "1", str(fd, "note"));
    backWith(self, res, "Saved.");
  }
  async function onPublish(fd: FormData) {
    "use server";
    backWith(self, await publishListing(listingId, str(fd, "note")), "Published.");
  }
  async function onUnpublish(fd: FormData) {
    "use server";
    backWith(self, await unpublishListing(listingId, str(fd, "note")), "Unpublished.");
  }

  return (
    <div className="space-y-10">
      <FlashMessage sp={sp} />
      <header className="space-y-3">
        <AdminHeader
          section="Experience Finder · Listing"
          title={o.title}
          description={o.organization}
          back={{ href: "/admin/opportunities", label: "Review queues" }}
        />
        <ListingBadges o={o} published={published} />
        <ListingFacts detail={detail} />
        <ListingLinks o={o} published={published} />
        <div className="max-w-xl pt-2">
          <p className="t-eyebrow text-fg-muted">What students see</p>
          <AvailabilityDetail listing={o} today={today} windowDays={detail.windowDays} />
        </div>
      </header>

      {pending ? (
        <PendingEdit
          pending={pending}
          isAdmin={isAdmin}
          onApproveEdit={onApproveEdit}
          onRejectEdit={onRejectEdit}
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          id="publish"
          title="Publication"
          description={
            isAdmin
              ? "Only verified listings can be published. Publishing and unpublishing are recorded."
              : "Publishing and unpublishing need an administrator."
          }
        >
          <PublicationControls
            o={o}
            isAdmin={isAdmin}
            published={published}
            onPublish={onPublish}
            onUnpublish={onUnpublish}
          />
        </Panel>

        <Panel
          id="verify"
          title="Verify against the official page"
          description="Marks the listing verified with today's reading. This is the only way “Accepting applications” can be shown."
        >
          <form action={onVerify} className="space-y-3">
            <Field label="Availability you saw" htmlFor="v-availability">
              <Select id="v-availability" name="availability" defaultValue={o.availability}>
                {AVAILABILITIES.map((a) => (
                  <option key={a} value={a}>
                    {AVAILABILITY_LABELS[a]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Evidence excerpt (verbatim, optional)" htmlFor="v-excerpt">
              <Textarea
                id="v-excerpt"
                name="evidenceExcerpt"
                maxLength={2000}
                rows={2}
                defaultValue={o.evidenceExcerpt ?? ""}
              />
            </Field>
            <Field label="Note (optional)" htmlFor="v-note">
              <Textarea id="v-note" name="note" maxLength={2000} rows={2} />
            </Field>
            <ConfirmReadFields today={today} required />
            <SubmitButton size="sm">Record verification</SubmitButton>
          </form>
        </Panel>

        <Panel
          id="check"
          title="Record a manual re-check"
          description="Use after re-reading the page. “Not found” and “Changed” only flag the listing; they never close or unpublish it."
        >
          <form action={onCheck} className="space-y-3">
            <Field label="Result" htmlFor="c-result">
              <Select id="c-result" name="result" defaultValue="confirmed">
                <option value="confirmed">Confirmed — details still match</option>
                <option value="changed">Changed — details differ (edit the listing)</option>
                <option value="closed">Closed — the page says it is closed</option>
                <option value="not_found">Not found — the page is gone</option>
              </Select>
            </Field>
            <Field label="Note" htmlFor="c-note" hint="Required for Changed and Not found.">
              <Textarea id="c-note" name="note" maxLength={2000} rows={2} />
            </Field>
            <SubmitButton size="sm" variant="secondary">
              Record check
            </SubmitButton>
          </form>
        </Panel>

        <ClosePanel o={o} onClose={onClose} />
      </div>

      <section aria-labelledby="edit-h" className="space-y-4">
        <div className="border-border border-b pb-2.5">
          <h2 id="edit-h" className="t-h3">
            Edit listing
          </h2>
          <p className="t-meta mt-1">
            Every change is recorded with a field-by-field diff.
            {editNote(editNeedsApproval, published)}
          </p>
          {editNeedsApproval && pending ? (
            <p className="t-meta mt-1">
              The form shows the proposed edit awaiting approval, not the live listing.
            </p>
          ) : null}
        </div>
        <form action={onEdit} className="max-w-4xl space-y-6">
          <ListingFields
            d={
              editNeedsApproval && pending
                ? (pending.r.proposed as ListingDefaults)
                : { ...o, practiceAreaIds: detail.areaIds }
            }
            sources={sources}
            areas={areas}
          />
          <SubmitButton>
            {editNeedsApproval ? "Send edit for approval" : "Save changes"}
          </SubmitButton>
        </form>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="ver-h" className="space-y-3">
          <h2 id="ver-h" className="t-h3">
            Checks
          </h2>
          <VerificationHistory rows={detail.verifications} />
        </section>
        <section aria-labelledby="hist-h" className="space-y-3">
          <h2 id="hist-h" className="t-h3">
            Change history
          </h2>
          <ReviewHistory rows={detail.history} />
        </section>
      </div>

      <section aria-labelledby="rep-h" className="space-y-3">
        <h2 id="rep-h" className="t-h3">
          Student reports
        </h2>
        <StudentReports reports={detail.reports} isAdmin={isAdmin} />
      </section>
    </div>
  );
}
