import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import { requireReviewerPage } from "@/lib/opportunities/auth";
import { dateOfTimestamp } from "@/lib/opportunities/availability";
import {
  CHECK_METHOD_LABELS,
  CHECK_RESULT_LABELS,
  SPONSOR_TYPE_LABELS,
  amountLabel,
  geographyLabel,
  stagesLabel,
} from "@/lib/scholarships/labels";
import {
  STATUS_LABELS,
  STATUS_TONES,
  scholarshipStatus,
  statusExplanation,
} from "@/lib/scholarships/status";
import {
  confirmScholarship,
  restoreScholarship,
  withdrawScholarship,
} from "@/server/actions/scholarships";
import { backWith, str } from "@/server/forms";
import { getScholarshipAdminDetail } from "@/server/scholarships";
import { safeExternalUrl } from "@/components/data/source";
import { AdminHeader } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { ScholarshipDeadline } from "@/components/scholarships/scholarship-row";

export const dynamic = "force-dynamic";

const BASE = "/admin/scholarships";

type Detail = NonNullable<Awaited<ReturnType<typeof getScholarshipAdminDetail>>>;

async function onConfirm(fd: FormData) {
  "use server";
  const id = str(fd, "id");
  backWith(
    `${BASE}/${id}`,
    await confirmScholarship({ id, note: str(fd, "note") }),
    "Confirmed against the provider's page.",
  );
}

async function onWithdraw(fd: FormData) {
  "use server";
  const id = str(fd, "id");
  backWith(
    `${BASE}/${id}`,
    await withdrawScholarship({ id, note: str(fd, "note") }),
    "Withdrawn from the public list.",
  );
}

async function onRestore(fd: FormData) {
  "use server";
  const id = str(fd, "id");
  backWith(
    `${BASE}/${id}`,
    await restoreScholarship({ id, note: str(fd, "note") }),
    "Listed on the public site.",
  );
}

function Panel({
  id,
  title,
  description,
  children,
}: Readonly<{ id: string; title: string; description?: string; children: ReactNode }>) {
  return (
    <section
      aria-labelledby={`${id}-h`}
      className="border-border bg-surface space-y-3 rounded-md border p-5"
    >
      <h2 id={`${id}-h`} className="text-lg font-bold">
        {title}
      </h2>
      {description ? <p className="t-meta">{description}</p> : null}
      {children}
    </section>
  );
}

function NoteForm({
  id,
  action,
  field,
  label,
  children,
}: Readonly<{
  id: string;
  action: (fd: FormData) => Promise<void>;
  field: string;
  label: string;
  children: ReactNode;
}>) {
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field label={label} htmlFor={field} required>
        <Textarea id={field} name="note" required minLength={3} maxLength={1000} rows={2} />
      </Field>
      {children}
    </form>
  );
}

function Facts({ d }: Readonly<{ d: Detail }>) {
  const rows: [string, ReactNode][] = [
    [
      "Provider",
      `${d.provider} (${SPONSOR_TYPE_LABELS[d.sponsorType as keyof typeof SPONSOR_TYPE_LABELS] ?? d.sponsorType})`,
    ],
    ["Amount", amountLabel(d)],
    ["Deadline", <ScholarshipDeadline key="d" s={d} withCycle />],
    ["Opens", d.opensOn ? formatDateOnly(d.opensOn) : (d.opensText ?? "Not reported")],
    ["Recorded availability", d.availability],
    ["Who can apply", stagesLabel(d.audienceStages)],
    ["Where", geographyLabel(d)],
    ["Areas of law", d.areas.length ? d.areas.map((a) => a.name).join(", ") : "None linked"],
    ["Read with", d.fetchMethod ?? "Not recorded"],
    ["Read on", d.retrievedAt ? formatDateOnly(dateOfTimestamp(d.retrievedAt)) : "Not recorded"],
    [
      "Last verified",
      d.lastVerifiedAt
        ? `${formatDateOnly(dateOfTimestamp(d.lastVerifiedAt))} by ${d.reviewedBy ?? "unknown"}`
        : "Never",
    ],
    ["Deadline passed (expiry job)", d.expiredOn ? formatDateOnly(d.expiredOn) : "No"],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[12rem_1fr]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-fg-muted font-semibold">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Evidence({ d }: Readonly<{ d: Detail }>) {
  const ev = Object.entries(d.evidence ?? {}).filter(([, v]) => typeof v === "string" && v);
  if (!ev.length) return <p className="text-fg-muted text-sm">No excerpts stored.</p>;
  return (
    <dl className="space-y-3 text-sm">
      {ev.map(([k, v]) => (
        <div key={k}>
          <dt className="t-eyebrow text-fg-muted">{k}</dt>
          <dd>
            <blockquote className="border-border border-l-2 pl-3">{v as string}</blockquote>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Checks({ rows }: Readonly<{ rows: Detail["checks"] }>) {
  if (!rows.length) return <p className="text-fg-muted text-sm">No checks recorded yet.</p>;
  return (
    <DataTable caption="Checks, newest first" captionHidden>
      <thead>
        <tr>
          <Th>Date</Th>
          <Th>By</Th>
          <Th>Result</Th>
          <Th>Detail</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => (
          <tr key={c.id}>
            <Td>{formatDateOnly(dateOfTimestamp(c.checkedAt))}</Td>
            <Td>{c.actor ?? CHECK_METHOD_LABELS[c.method]}</Td>
            <Td>
              <Badge
                tone={c.result === "confirmed" || c.result === "restored" ? "success" : "warning"}
              >
                {CHECK_RESULT_LABELS[c.result]}
              </Badge>
            </Td>
            <Td>
              {c.httpStatus ? `HTTP ${c.httpStatus}. ` : ""}
              {c.missingEvidence?.length
                ? `Missing excerpts: ${c.missingEvidence.join(", ")}. `
                : ""}
              {c.note ?? ""}
            </Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

function Revisions({ rows }: Readonly<{ rows: Detail["revisions"] }>) {
  if (!rows.length) return <p className="text-fg-muted text-sm">No changes since it was loaded.</p>;
  return (
    <ul className="divide-border border-border divide-y border-y text-sm">
      {rows.map((r) => (
        <li key={r.id} className="py-2">
          <span className="font-semibold">{formatDateOnly(dateOfTimestamp(r.createdAt))}</span> ·{" "}
          {r.origin} · {r.actor ?? "system"}
          <span className="block">{r.note}</span>
          <span className="text-fg-muted block text-xs">
            Fields: {Object.keys(r.diff).join(", ") || "none"}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function ScholarshipAdminDetail({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { id } = await params;
  await requireReviewerPage(`${BASE}/${id}`);
  const sp = await searchParams;
  const today = todayIn(DEFAULT_TIME_ZONE);
  const d = await getScholarshipAdminDetail(id, today);
  if (!d) notFound();
  const listed = d.verificationStatus === "verified";
  const source = safeExternalUrl(d.sourceUrl);
  const apply = safeExternalUrl(d.applicationUrl);
  const derived = scholarshipStatus(
    { ...d, lastVerifiedOn: dateOfTimestamp(d.lastVerifiedAt) || null },
    today,
  );

  return (
    <div className="space-y-8">
      <FlashMessage sp={sp} />
      <header className="space-y-3">
        <AdminHeader
          section="Scholarship Finder · Record"
          title={d.name}
          description={d.provider}
          back={{ href: BASE, label: "Scholarship records" }}
        />
        <div className="-mt-3 flex flex-wrap gap-2">
          <Badge tone={listed ? "success" : "warning"}>{listed ? "Listed" : "Not listed"}</Badge>
          <Badge tone={STATUS_TONES[d.status]}>{STATUS_LABELS[d.status]}</Badge>
          {d.needsReview ? <Badge tone="danger">Flagged for review</Badge> : null}
        </div>
        {d.needsReviewReason ? (
          <p
            role="note"
            className="border-warning/40 bg-warning-soft rounded-md border px-3 py-2 text-sm"
          >
            {d.needsReviewReason}
          </p>
        ) : null}
        <p className="t-meta">{statusExplanation(d, derived)}</p>
        <p className="flex flex-wrap gap-x-5 text-sm">
          {source ? (
            <a className="link" href={source} target="_blank" rel="noopener noreferrer nofollow">
              Source page
            </a>
          ) : null}
          {apply && apply !== source ? (
            <a className="link" href={apply} target="_blank" rel="noopener noreferrer nofollow">
              Application page
            </a>
          ) : null}
          {listed ? (
            <Link className="link" href={`/scholarships/${d.slug}`}>
              Public page
            </Link>
          ) : null}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        {listed ? (
          <>
            <Panel
              id="confirm"
              title="Confirm against the provider's page"
              description="Use after reading the provider's page today. Clears the flag and failure count and sets “last verified” to today. To change any field, edit seed.ts and run the loader."
            >
              <NoteForm
                id={d.id}
                action={onConfirm}
                field="confirm-note"
                label="What did you check?"
              >
                <SubmitButton size="sm">Confirm</SubmitButton>
              </NoteForm>
            </Panel>
            <Panel
              id="withdraw"
              title="Withdraw from the public list"
              description="For a broken link or a page that no longer supports the record. Nothing is deleted; students who saved it see that it is no longer listed."
            >
              <NoteForm id={d.id} action={onWithdraw} field="withdraw-note" label="Reason">
                <ConfirmSubmit
                  message="Withdraw this scholarship from the public list?"
                  variant="danger"
                >
                  Withdraw
                </ConfirmSubmit>
              </NoteForm>
            </Panel>
          </>
        ) : (
          <Panel
            id="restore"
            title="Verify and list"
            description="Read the provider's page first. Listing marks the record verified today under your name."
          >
            <NoteForm id={d.id} action={onRestore} field="restore-note" label="What did you check?">
              <SubmitButton size="sm">Verify and list</SubmitButton>
            </NoteForm>
          </Panel>
        )}
      </div>

      <Panel id="facts" title="Record">
        <Facts d={d} />
        {d.eligibility ? (
          <p className="text-sm">
            <span className="font-semibold">Eligibility: </span>
            {d.eligibility}
          </p>
        ) : null}
        {d.reviewNote ? <p className="t-meta whitespace-pre-line">{d.reviewNote}</p> : null}
      </Panel>

      <Panel id="evidence" title="Stored excerpts">
        <Evidence d={d} />
      </Panel>

      <section aria-labelledby="checks-h" className="space-y-3">
        <h2 id="checks-h" className="t-h3">
          Checks
        </h2>
        <Checks rows={d.checks} />
      </section>
      <section aria-labelledby="rev-h" className="space-y-3">
        <h2 id="rev-h" className="t-h3">
          Change history
        </h2>
        <Revisions rows={d.revisions} />
      </section>
    </div>
  );
}
