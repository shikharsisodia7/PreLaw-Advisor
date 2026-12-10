import Link from "next/link";
import type { Metadata } from "next";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import { requireReviewerPage } from "@/lib/opportunities/auth";
import { dateOfTimestamp, displayDeadline } from "@/lib/opportunities/availability";
import {
  AUTO_CHECK_RESULT_LABELS,
  AVAILABILITY_LABELS,
  CANDIDATE_ORIGIN_LABELS,
  CANDIDATE_STATUS_LABELS,
  FETCH_STATUS_LABELS,
  PUBLICATION_LABELS,
  labelOf,
} from "@/lib/opportunities/labels";
import { addLead } from "@/server/actions/opportunities";
import { backWith, str } from "@/server/forms";
import { getReviewQueues, listSources } from "@/server/opportunities";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { AdminHeader } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Experience Finder review" };

const PATH = "/admin/opportunities";

async function onAddLead(fd: FormData) {
  "use server";
  const res = await addLead({
    url: str(fd, "url"),
    organization: str(fd, "organization"),
    title: str(fd, "title"),
    notes: str(fd, "notes"),
    sourceId: str(fd, "sourceId"),
  });
  if (res.ok) backWith(`${PATH}/candidates/${res.data.id}`, res, "Lead added to the queue.");
  backWith(PATH, res);
}

type CandidateRow = Awaited<ReturnType<typeof getReviewQueues>>["fresh"][number];
type ListingRow = Awaited<ReturnType<typeof getReviewQueues>>["all"][number];

function CandidateTable({
  rows,
  caption,
  empty,
}: Readonly<{
  rows: CandidateRow[];
  caption: string;
  empty: string;
}>) {
  if (!rows.length) return <p className="text-fg-muted text-sm">{empty}</p>;
  return (
    <DataTable caption={caption} captionHidden>
      <thead>
        <tr>
          <Th>Lead</Th>
          <Th>Origin</Th>
          <Th>Status</Th>
          <Th>Page fetch</Th>
          <Th>Received</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => (
          <tr key={c.id}>
            <Td>
              <Link className="link font-semibold" href={`${PATH}/candidates/${c.id}`}>
                {c.title ?? c.url}
              </Link>
              <span className="text-fg-muted block text-xs">
                {c.organization ?? "Organization not given"}
                {c.sourceName ? ` · ${c.sourceName}` : ""}
              </span>
              {c.duplicateOfOpportunityId || c.duplicateOfCandidateId ? (
                <Badge tone="warning" className="mt-1">
                  Possible duplicate
                </Badge>
              ) : null}
            </Td>
            <Td>{labelOf(CANDIDATE_ORIGIN_LABELS, c.origin)}</Td>
            <Td>{labelOf(CANDIDATE_STATUS_LABELS, c.status)}</Td>
            <Td>{c.fetchStatus ? labelOf(FETCH_STATUS_LABELS, c.fetchStatus) : "Not checked"}</Td>
            <Td className="whitespace-nowrap">{formatDateOnly(dateOfTimestamp(c.createdAt))}</Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

function ListingTable({
  rows,
  caption,
  empty,
}: Readonly<{
  rows: ListingRow[];
  caption: string;
  empty: string;
}>) {
  if (!rows.length) return <p className="text-fg-muted text-sm">{empty}</p>;
  return (
    <DataTable caption={caption} captionHidden>
      <thead>
        <tr>
          <Th>Listing</Th>
          <Th>Publication</Th>
          <Th>Verification</Th>
          <Th>Availability</Th>
          <Th>Deadline</Th>
          <Th>Next check</Th>
          <Th>Last automatic check</Th>
          <Th>Failed checks</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.id}>
            <Td>
              <Link className="link font-semibold" href={`${PATH}/${l.id}`}>
                {l.title}
              </Link>
              <span className="text-fg-muted block text-xs">{l.organization}</span>
            </Td>
            <Td>{labelOf(PUBLICATION_LABELS, l.publicationStatus)}</Td>
            <Td>
              {l.verificationStatus === "verified"
                ? `Verified ${formatDateOnly(dateOfTimestamp(l.lastVerifiedAt), { short: true })}`
                : "Not verified"}
            </Td>
            <Td>{labelOf(AVAILABILITY_LABELS, l.availability)}</Td>
            <Td>{displayDeadline(l)}</Td>
            <Td className="whitespace-nowrap">
              {l.nextCheckDue ? formatDateOnly(l.nextCheckDue, { short: true }) : "—"}
            </Td>
            <Td>
              {l.lastAutoCheckAt && l.lastAutoCheckResult ? (
                <>
                  <span className="whitespace-nowrap">
                    {formatDateOnly(dateOfTimestamp(l.lastAutoCheckAt), { short: true })}
                  </span>
                  <span className="text-fg-muted block text-xs">
                    {labelOf(AUTO_CHECK_RESULT_LABELS, l.lastAutoCheckResult)}
                  </span>
                </>
              ) : (
                "None"
              )}
            </Td>
            <Td className="num text-right">{l.consecutiveCheckFailures}</Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

function Queue({
  id,
  title,
  description,
  count,
  children,
}: Readonly<{
  id: string;
  title: string;
  description: string;
  count: number;
  children: React.ReactNode;
}>) {
  return (
    <section aria-labelledby={`${id}-h`} className="space-y-3">
      <div className="border-border border-b pb-2.5">
        <h2 id={`${id}-h`} className="t-h3 flex flex-wrap items-center gap-2">
          {title}{" "}
          <Badge tone={count ? "warning" : "neutral"}>
            <span className="num">{count}</span>
            <span className="sr-only"> waiting</span>
          </Badge>
        </h2>
        <p className="t-meta mt-1">{description}</p>
      </div>
      {children}
    </section>
  );
}

export default async function OpportunitiesAdminPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { isAdmin } = await requireReviewerPage(PATH);
  const sp = await searchParams;
  const today = todayIn(DEFAULT_TIME_ZONE);
  const [q, sources] = await Promise.all([getReviewQueues(today), listSources()]);

  return (
    <div className="space-y-10">
      <AdminHeader
        section="Experience Finder"
        title="Experience Finder review"
        description={
          <>
            Candidates are leads only. A listing is created when a reviewer reads the official
            application page and records the details, and it becomes public only when an
            administrator publishes it.{" "}
            {isAdmin
              ? "You can publish and unpublish."
              : "You can review and verify; an administrator publishes."}
          </>
        }
        actions={
          <Link className="link text-sm" href="/admin/opportunity-sources">
            Source registry
          </Link>
        }
      />
      <FlashMessage sp={sp} />

      <Queue
        id="edits"
        title="Edits awaiting approval"
        description={
          isAdmin
            ? "Reviewers' edits to published listings. The public page is unchanged until you approve one."
            : "Reviewers' edits to published listings, waiting for an administrator. The public page is unchanged until then."
        }
        count={q.pendingEdits.length}
      >
        {q.pendingEdits.length ? (
          <DataTable caption="Edits awaiting approval" captionHidden>
            <thead>
              <tr>
                <Th>Listing</Th>
                <Th>Proposed by</Th>
                <Th>Proposed on</Th>
              </tr>
            </thead>
            <tbody>
              {q.pendingEdits.map((e) => (
                <tr key={e.revisionId}>
                  <Td>
                    <Link className="link font-semibold" href={`${PATH}/${e.id}#pending-h`}>
                      {e.title}
                    </Link>
                    <span className="text-fg-muted block text-xs">{e.organization}</span>
                  </Td>
                  <Td>{e.submitter ?? "Former reviewer"}</Td>
                  <Td className="whitespace-nowrap">
                    {formatDateOnly(dateOfTimestamp(e.submittedAt))}
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <p className="text-fg-muted text-sm">No edits waiting.</p>
        )}
      </Queue>
      <Queue
        id="new"
        title="New candidates"
        description="Leads from discovery, student suggestions and reviewers, oldest first."
        count={q.fresh.length}
      >
        <CandidateTable rows={q.fresh} caption="New candidates" empty="No new candidates." />
      </Queue>
      <Queue
        id="dups"
        title="Possible duplicates"
        description="Open candidates that match an existing listing or candidate by organization, title or URL."
        count={q.duplicates.length}
      >
        <CandidateTable
          rows={q.duplicates}
          caption="Possible duplicates"
          empty="No flagged duplicates."
        />
      </Queue>
      <Queue
        id="info"
        title="Needs information"
        description="Waiting on details before a listing can be created."
        count={q.needsInfo.length}
      >
        <CandidateTable
          rows={q.needsInfo}
          caption="Candidates needing information"
          empty="Nothing waiting on information."
        />
      </Queue>
      <Queue
        id="failing"
        title="Flagged by failed checks"
        description="Three or more problem checks in a row. Never closed automatically: open each one and decide."
        count={q.failing.length}
      >
        <ListingTable
          rows={q.failing}
          caption="Listings with repeated check failures"
          empty="No listings flagged."
        />
      </Queue>
      <Queue
        id="due"
        title="Published, due for re-verification"
        description="Next check date is today or earlier. Re-read the official page and record the result."
        count={q.dueRecheck.length}
      >
        <ListingTable
          rows={q.dueRecheck}
          caption="Listings due for re-verification"
          empty="No published listings are due."
        />
      </Queue>
      <Queue
        id="ready"
        title="Verified, not published"
        description={
          isAdmin
            ? "Ready for an administrator to publish."
            : "Waiting for an administrator to publish."
        }
        count={q.readyToPublish.length}
      >
        <ListingTable
          rows={q.readyToPublish}
          caption="Verified listings not yet published"
          empty="Nothing waiting to be published."
        />
      </Queue>
      <Queue
        id="all"
        title="All listings"
        description="Most recently updated first (up to 200)."
        count={q.all.length}
      >
        <ListingTable rows={q.all} caption="All listings" empty="No listings yet." />
      </Queue>

      <section aria-labelledby="lead-h" className="max-w-2xl space-y-3">
        <div className="border-border border-b pb-2.5">
          <h2 id="lead-h" className="t-h3">
            Add a lead
          </h2>
          <p className="t-meta mt-1">Adds a candidate to the queue. It is not a listing.</p>
        </div>
        <form action={onAddLead} className="space-y-4">
          <Field label="Official page URL" htmlFor="lead-url" required>
            <Input
              id="lead-url"
              name="url"
              type="url"
              required
              maxLength={1000}
              placeholder="https://"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Organization" htmlFor="lead-org">
              <Input id="lead-org" name="organization" maxLength={200} />
            </Field>
            <Field label="Program name" htmlFor="lead-title">
              <Input id="lead-title" name="title" maxLength={200} />
            </Field>
          </div>
          <Field label="Registry source (optional)" htmlFor="lead-source">
            <Select id="lead-source" name="sourceId" defaultValue="">
              <option value="">None</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.organization} — {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Notes" htmlFor="lead-notes">
            <Textarea id="lead-notes" name="notes" maxLength={2000} rows={2} />
          </Field>
          <SubmitButton size="sm">Add lead</SubmitButton>
        </form>
      </section>
    </div>
  );
}
