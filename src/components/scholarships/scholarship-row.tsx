import Link from "next/link";
import { Bookmark, BookmarkCheck, ExternalLink } from "lucide-react";
import { formatDateOnly } from "@/lib/deadlines";
import { dateOfTimestamp } from "@/lib/opportunities/availability";
import {
  SPONSOR_TYPE_LABELS,
  amountLabel,
  geographyLabel,
  stagesLabel,
} from "@/lib/scholarships/labels";
import { STATUS_LABELS, STATUS_TONES, type ScholarshipStatus } from "@/lib/scholarships/status";
import type { ScholarshipListRow } from "@/server/scholarships";
import { safeExternalUrl } from "@/components/data/source";
import { Badge } from "@/components/ui/badge";
import { DataTable, Td, Th } from "@/components/ui/table";

/** What the reader can do with a scholarship in the directory. */
export type ScholarshipSaveState =
  | { kind: "anonymous"; signInHref: string }
  | { kind: "saved" }
  | { kind: "unsaved"; action: () => Promise<void> };

export function StatusBadge({ status }: Readonly<{ status: ScholarshipStatus }>) {
  return <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}

/** The deadline as a date when one is published, otherwise the provider's words or a state. */
export function ScholarshipDeadline({
  s,
  withCycle = false,
}: Readonly<{
  s: Pick<
    ScholarshipListRow,
    "deadline" | "deadlineKind" | "deadlineText" | "deadlineCycle" | "opensOn"
  >;
  withCycle?: boolean;
}>) {
  if (s.deadlineKind === "fixed" && s.deadline)
    return (
      <>
        {formatDateOnly(s.deadline)}
        {withCycle && s.deadlineCycle ? (
          <span className="t-meta block">Cycle: {s.deadlineCycle}</span>
        ) : null}
      </>
    );
  if (s.deadlineKind === "rolling") return <>Rolling</>;
  if (s.deadlineKind === "text_only" && s.deadlineText)
    return (
      <span>
        <span className="text-fg-muted">As printed:</span> {s.deadlineText}
      </span>
    );
  return <span className="text-fg-muted">Not published</span>;
}

export function verifiedLabel(lastVerifiedAt: Date | null): string {
  const d = dateOfTimestamp(lastVerifiedAt);
  return d ? `Verified ${formatDateOnly(d)}` : "Not verified";
}

function OfficialLink({ s }: Readonly<{ s: ScholarshipListRow }>) {
  const href = safeExternalUrl(s.applicationUrl) ?? safeExternalUrl(s.sourceUrl);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="link inline-flex items-center gap-1 text-sm font-semibold"
    >
      Provider&rsquo;s page
      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only"> for {s.name} (opens in a new tab)</span>
    </a>
  );
}

export function SaveControl({
  name,
  save,
}: Readonly<{ name: string; save?: ScholarshipSaveState }>) {
  if (!save) return null;
  if (save.kind === "saved")
    return (
      <Link
        href="/saved-scholarships"
        className="text-success inline-flex items-center gap-1 text-sm font-semibold hover:underline"
      >
        <BookmarkCheck className="h-4 w-4" aria-hidden />
        Saved
        <span className="sr-only">: {name}. Manage saved scholarships</span>
      </Link>
    );
  if (save.kind === "anonymous")
    return (
      <Link
        href={save.signInHref}
        className="text-fg-muted hover:text-fg inline-flex items-center gap-1 text-sm font-semibold hover:underline"
      >
        <Bookmark className="h-4 w-4" aria-hidden />
        Sign in to save
        <span className="sr-only"> {name}</span>
      </Link>
    );
  return (
    <form action={save.action}>
      <button
        type="submit"
        className="text-fg hover:text-primary inline-flex items-center gap-1 text-sm font-semibold hover:underline"
      >
        <Bookmark className="h-4 w-4" aria-hidden />
        Save
        <span className="sr-only"> {name}</span>
      </button>
    </form>
  );
}

/** One scholarship in the directory, as a list row (the default, and the phone layout). */
export function ScholarshipRow({
  s,
  save,
}: Readonly<{ s: ScholarshipListRow; save?: ScholarshipSaveState }>) {
  return (
    <li className="grid gap-x-6 gap-y-3 py-5 sm:grid-cols-[minmax(0,1fr)_14rem]">
      <div className="min-w-0">
        <p className="t-meta">{SPONSOR_TYPE_LABELS[s.sponsorType]}</p>
        <h3 className="mt-0.5 text-lg leading-snug font-bold">
          <Link
            href={`/scholarships/${s.slug}`}
            className="hover:text-primary underline-offset-4 hover:underline"
          >
            {s.name}
          </Link>
        </h3>
        <p className="text-[0.9375rem] font-semibold">{s.provider}</p>
        <p className="text-fg-muted mt-1 text-sm">
          {amountLabel(s)} · {geographyLabel(s)} · {stagesLabel(s.audienceStages)}
        </p>
        <p className="t-meta mt-1.5">
          {verifiedLabel(s.lastVerifiedAt)} on the provider&rsquo;s page
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <OfficialLink s={s} />
          <SaveControl name={s.name} save={save} />
        </div>
      </div>
      <dl className="sm:border-border space-y-1.5 text-sm sm:border-l sm:pl-5">
        <div>
          <dt className="t-eyebrow text-fg-muted">Deadline</dt>
          <dd>
            <ScholarshipDeadline s={s} withCycle />
          </dd>
        </div>
        <div>
          <dt className="sr-only">Status</dt>
          <dd>
            <StatusBadge status={s.status} />
          </dd>
        </div>
      </dl>
    </li>
  );
}

/** The same scholarships as a table, for scanning many at once (scrolls inside its wrapper). */
export function ScholarshipTable({
  rows,
  saves,
}: Readonly<{
  rows: ScholarshipListRow[];
  saves?: (s: ScholarshipListRow) => ScholarshipSaveState | undefined;
}>) {
  return (
    <DataTable
      className="mt-4"
      caption="Verified outside scholarships, in the order you chose. The order is not a ranking."
      captionHidden
    >
      <thead>
        <tr>
          <Th>Scholarship</Th>
          <Th>Amount</Th>
          <Th>Who can apply</Th>
          <Th>Where</Th>
          <Th>Deadline</Th>
          <Th>Status</Th>
          <Th>
            <span className="sr-only">Actions</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => (
          <tr key={s.slug} className="hover:bg-surface-muted">
            <Td className="min-w-[14rem]">
              <Link href={`/scholarships/${s.slug}`} className="link font-semibold">
                {s.name}
              </Link>
              <span className="block text-sm">{s.provider}</span>
              <span className="t-meta block">{verifiedLabel(s.lastVerifiedAt)}</span>
            </Td>
            <Td className="min-w-[7rem]">{amountLabel(s)}</Td>
            <Td className="min-w-[8rem]">{stagesLabel(s.audienceStages)}</Td>
            <Td className="min-w-[8rem]">{geographyLabel(s)}</Td>
            <Td className="min-w-[9rem]">
              <ScholarshipDeadline s={s} withCycle />
            </Td>
            <Td className="min-w-[9rem]">
              <StatusBadge status={s.status} />
            </Td>
            <Td className="min-w-[8rem] space-y-1.5">
              <OfficialLink s={s} />
              <SaveControl name={s.name} save={saves?.(s)} />
            </Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
