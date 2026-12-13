import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_TIME_ZONE, formatDateOnly } from "@/lib/deadlines";
import { formatDayInZone } from "@/lib/advising/time";
import { requireAdminPage } from "@/lib/session";
import { safeExternalUrl } from "@/components/data/source";
import { LINK_STATUSES, LINK_STATUS_LABELS, type LinkStatus } from "@/lib/resources/link-status";
import { reinstateResource, retireResource } from "@/server/actions/resources";
import { backWith, str } from "@/server/forms";
import {
  listResourcesAdmin,
  resourceLinkSummary,
  type AdminResourceFilter,
} from "@/server/resources";
import { AdminHeader, FilterBar, FilterField, ResultCount } from "@/components/admin/admin-ui";
import { Badge, type Tone } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";

export const metadata: Metadata = { title: "Resource Library" };
export const dynamic = "force-dynamic";

const PATH = "/admin/resources";

async function onRetire(fd: FormData) {
  "use server";
  const res = await retireResource({ id: str(fd, "id"), reason: str(fd, "reason") });
  backWith(PATH, res, "Resource retired. It is hidden from the library; its history is kept.");
}

async function onReinstate(fd: FormData) {
  "use server";
  backWith(PATH, await reinstateResource(str(fd, "id")), "Resource reinstated.");
}

const LINK_TONE: Record<LinkStatus, Tone> = {
  not_checked: "neutral",
  ok: "success",
  moved: "warning",
  broken: "danger",
  blocked: "info",
  unreachable: "warning",
};

function parseFilter(sp: Record<string, string | undefined>): AdminResourceFilter {
  const status = sp.status === "retired" || sp.status === "all" ? sp.status : "active";
  const link =
    sp.link === "review" || (LINK_STATUSES as readonly string[]).includes(sp.link ?? "")
      ? (sp.link as AdminResourceFilter["link"])
      : null;
  return { status, link, q: sp.q?.trim().slice(0, 100) || null };
}

export default async function AdminResourcesPage({
  searchParams,
}: Readonly<{ searchParams: Promise<Record<string, string | undefined>> }>) {
  await requireAdminPage(PATH);
  const sp = await searchParams;
  const f = parseFilter(sp);
  const [rows, summary] = await Promise.all([listResourcesAdmin(f), resourceLinkSummary()]);
  const review = (summary["link:moved"] ?? 0) + (summary["link:broken"] ?? 0);

  return (
    <div className="space-y-6">
      <AdminHeader
        section="Resource Library"
        title="Resources and links"
        description="Every resource in the public library with its latest link check and verification. Moved and broken links are listed first. Nothing is removed automatically: retire a resource to hide it, and its record, bookmarks and check history are kept."
      />
      <FlashMessage sp={sp} />
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[
          ["Active", summary["status:active"] ?? 0],
          ["Retired", summary["status:retired"] ?? 0],
          ["Machine-verified", summary["verification:verified"] ?? 0],
          ["Need review (moved or broken)", review],
        ].map(([label, n]) => (
          <div key={label} className="border-border rounded-lg border px-4 py-3">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="t-h3 tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <p className="t-meta max-w-3xl">
        Re-check links with <code>npm run data:resources -- check</code>. Problems also appear as
        ingestion errors on that run. The catalog itself is loaded from the versioned seed with{" "}
        <code>npm run data:resources</code>; edit the seed to correct a description or address.
      </p>
      <FilterBar action={PATH} reset={PATH}>
        <FilterField label="Status">
          <Select name="status" defaultValue={f.status}>
            <option value="active">Active</option>
            <option value="retired">Retired</option>
            <option value="all">All</option>
          </Select>
        </FilterField>
        <FilterField label="Link">
          <Select name="link" defaultValue={f.link ?? ""}>
            <option value="">Any</option>
            <option value="review">Needs review</option>
            {LINK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LINK_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField label="Search">
          <Input name="q" defaultValue={f.q ?? ""} maxLength={100} />
        </FilterField>
      </FilterBar>
      <ResultCount>
        {rows.length} resource{rows.length === 1 ? "" : "s"}
      </ResultCount>
      {rows.length === 0 ? (
        <EmptyState title="No resources match">
          Change the filters, or load the seed with <code>npm run data:resources</code>.
        </EmptyState>
      ) : (
        <DataTable caption="Resources with link status and verification" captionHidden>
          <thead>
            <tr>
              <Th>Resource</Th>
              <Th>Link</Th>
              <Th>Verification</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const href = safeExternalUrl(r.sourceUrl);
              return (
                <tr key={r.id} className="border-border border-t align-top">
                  <Td className="max-w-md">
                    <p className="font-semibold">{r.title}</p>
                    <p className="text-fg-muted text-xs">{r.organization}</p>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="link text-xs break-all"
                      >
                        {r.sourceUrl}
                      </a>
                    ) : null}
                    <p className="t-meta mt-1">
                      {r.slug} · seed {r.seedVersion}
                    </p>
                  </Td>
                  <Td>
                    <Badge tone={LINK_TONE[r.linkStatus]}>{LINK_STATUS_LABELS[r.linkStatus]}</Badge>
                    <p className="t-meta mt-1">
                      {r.linkCheckedAt
                        ? `Checked ${formatDayInZone(r.linkCheckedAt, DEFAULT_TIME_ZONE)}`
                        : "Never checked"}
                    </p>
                    {r.linkCheckNote ? (
                      <p className="text-fg-muted mt-1 max-w-xs text-xs">{r.linkCheckNote}</p>
                    ) : null}
                  </Td>
                  <Td>
                    {r.verificationStatus === "verified" ? (
                      <Badge tone="success">Verified</Badge>
                    ) : (
                      <Badge tone="warning">Not machine-verified</Badge>
                    )}
                    <p className="t-meta mt-1">
                      {r.lastVerifiedOn
                        ? `Last verified ${formatDateOnly(r.lastVerifiedOn)}`
                        : "No verified date"}
                    </p>
                    <details className="mt-1 max-w-xs text-xs">
                      <summary className="text-fg-muted cursor-pointer">Evidence note</summary>
                      <p className="mt-1">{r.verificationNote}</p>
                    </details>
                  </Td>
                  <Td>
                    {r.status === "active" ? (
                      <Badge tone="success">Active</Badge>
                    ) : (
                      <>
                        <Badge>Retired</Badge>
                        {r.retiredAt ? (
                          <p className="t-meta mt-1">
                            {formatDayInZone(r.retiredAt, DEFAULT_TIME_ZONE)}
                          </p>
                        ) : null}
                        {r.retiredReason ? (
                          <p className="text-fg-muted mt-1 max-w-xs text-xs">{r.retiredReason}</p>
                        ) : null}
                      </>
                    )}
                  </Td>
                  <Td className="min-w-[14rem]">
                    {r.status === "active" ? (
                      <form action={onRetire} className="space-y-2">
                        <input type="hidden" name="id" value={r.id} />
                        <label className="sr-only" htmlFor={`reason-${r.id}`}>
                          Reason for retiring {r.title}
                        </label>
                        <Input
                          id={`reason-${r.id}`}
                          name="reason"
                          required
                          minLength={3}
                          maxLength={1000}
                          placeholder="Reason (required)"
                          className="h-9"
                        />
                        <ConfirmSubmit
                          message="Retire this resource? It will be hidden from the library; its record and history are kept."
                          variant="danger"
                        >
                          Retire<span className="sr-only"> {r.title}</span>
                        </ConfirmSubmit>
                      </form>
                    ) : (
                      <form action={onReinstate}>
                        <input type="hidden" name="id" value={r.id} />
                        <SubmitButton size="sm" variant="secondary" pendingText="Working…">
                          Reinstate<span className="sr-only"> {r.title}</span>
                        </SubmitButton>
                      </form>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      )}
      <p className="t-meta">
        <Link className="link" href="/resources">
          Open the public library
        </Link>
      </p>
    </div>
  );
}
