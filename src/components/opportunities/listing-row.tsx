import Link from "next/link";
import { Bookmark, BookmarkCheck, ExternalLink } from "lucide-react";
import { STATES } from "@/lib/geo";
import { formatDateOnly } from "@/lib/deadlines";
import { dateOfTimestamp } from "@/lib/opportunities/availability";
import {
  CATEGORY_LABELS,
  COMPENSATION_LABELS,
  UNDERGRAD_LABELS,
  WORK_MODE_LABELS,
  labelOf,
} from "@/lib/opportunities/labels";
import type { Availability, DeadlineKind, Recurrence } from "@/db/schema/opportunities";
import { safeExternalUrl } from "@/components/data/source";
import { DataTable, Td, Th } from "@/components/ui/table";
import { AvailabilityBadge, DeadlineText } from "./availability";

export type ListingSummary = {
  id?: string;
  slug: string;
  organization: string;
  title: string;
  category: string;
  city: string | null;
  state: string | null;
  country: string;
  workMode: string;
  compensation: string;
  compensationText?: string | null;
  undergradEligible?: string | null;
  deadline: string | null;
  deadlineKind: DeadlineKind;
  deadlineText: string | null;
  cycle?: string | null;
  recurrence?: Recurrence | null;
  availability: Availability;
  lastVerifiedAt: Date | null;
  verificationStatus: string;
  windowDays: number | null;
  applicationUrl?: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
  sourceOrganization?: string | null;
};

/** What the reader can do with a listing in the directory: saved state and the save action. */
export type ListingSaveState =
  | { kind: "anonymous"; signInHref: string }
  | { kind: "saved" }
  | { kind: "unsaved"; action: () => Promise<void> };

export function placeOf(l: { city: string | null; state: string | null; country: string }): string {
  const parts = [l.city, l.state ? (STATES[l.state]?.name ?? l.state) : null].filter(Boolean);
  if (!parts.length) return l.country === "US" ? "Location not published" : l.country;
  return parts.join(", ");
}

/** Compensation as published, or says it is not. */
export function compensationOf(l: Pick<ListingSummary, "compensation" | "compensationText">) {
  if (l.compensation === "not_published") return "Compensation not published";
  const label = labelOf(COMPENSATION_LABELS, l.compensation);
  const text = l.compensationText?.trim();
  return text && text.length <= 40 ? `${label} (${text})` : label;
}

function verifiedOn(l: ListingSummary): string {
  const d = dateOfTimestamp(l.lastVerifiedAt);
  return d ? `Verified ${formatDateOnly(d)}` : "Not verified";
}

function sourceOf(l: ListingSummary): string | null {
  return l.sourceOrganization ?? l.sourceName ?? null;
}

function OfficialLink({ l }: Readonly<{ l: ListingSummary }>) {
  const href = safeExternalUrl(l.applicationUrl ?? null) ?? safeExternalUrl(l.sourceUrl ?? null);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="link inline-flex items-center gap-1 text-sm font-semibold"
    >
      Official page
      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only"> for {l.title} (opens in a new tab)</span>
    </a>
  );
}

function SaveControl({ l, save }: Readonly<{ l: ListingSummary; save?: ListingSaveState }>) {
  if (!save) return null;
  if (save.kind === "saved")
    return (
      <Link
        href="/saved-opportunities"
        className="text-success inline-flex items-center gap-1 text-sm font-semibold hover:underline"
      >
        <BookmarkCheck className="h-4 w-4" aria-hidden />
        Saved
        <span className="sr-only">: {l.title}. Manage saved opportunities</span>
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
        <span className="sr-only"> {l.title}</span>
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
        <span className="sr-only"> {l.title}</span>
      </button>
    </form>
  );
}

/** One published listing in the directory, as a list row. */
export function ListingRow({
  l,
  today,
  save,
}: Readonly<{
  l: ListingSummary;
  today: string;
  save?: ListingSaveState;
}>) {
  const source = sourceOf(l);
  return (
    <li className="grid gap-x-6 gap-y-3 py-5 sm:grid-cols-[minmax(0,1fr)_14rem]">
      <div className="min-w-0">
        <p className="t-meta">{labelOf(CATEGORY_LABELS, l.category)}</p>
        <h3 className="mt-0.5 text-lg leading-snug font-bold">
          <Link
            href={`/experience/${l.slug}`}
            className="hover:text-primary underline-offset-4 hover:underline"
          >
            {l.title}
          </Link>
        </h3>
        <p className="text-[0.9375rem] font-semibold">{l.organization}</p>
        <p className="text-fg-muted mt-1 text-sm">
          {placeOf(l)} · {labelOf(WORK_MODE_LABELS, l.workMode)} · {compensationOf(l)}
          {l.undergradEligible ? ` · ${labelOf(UNDERGRAD_LABELS, l.undergradEligible)}` : ""}
        </p>
        <p className="t-meta mt-1.5">
          {verifiedOn(l)}
          {source ? ` · Source: ${source}` : ""}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <OfficialLink l={l} />
          <SaveControl l={l} save={save} />
        </div>
      </div>
      <dl className="sm:border-border space-y-1.5 text-sm sm:border-l sm:pl-5">
        <div>
          <dt className="t-eyebrow text-fg-muted">Deadline</dt>
          <dd>
            <DeadlineText listing={{ ...l, deadlineText: null }} />
            {l.cycle ? <span className="t-meta block">{l.cycle}</span> : null}
          </dd>
        </div>
        <div>
          <dt className="sr-only">Availability</dt>
          <dd>
            <AvailabilityBadge listing={l} today={today} windowDays={l.windowDays} />
          </dd>
        </div>
      </dl>
    </li>
  );
}

/** The same listings as a table, for scanning many at once. */
export function ListingTable({
  rows,
  today,
  saves,
}: Readonly<{
  rows: ListingSummary[];
  today: string;
  saves?: (l: ListingSummary) => ListingSaveState | undefined;
}>) {
  return (
    <DataTable
      className="mt-4"
      caption="Verified listings. Open listings first, then in the order you chose."
      captionHidden
    >
      <thead>
        <tr>
          <Th>Opportunity</Th>
          <Th>Location</Th>
          <Th>Compensation</Th>
          <Th>Deadline</Th>
          <Th>Status</Th>
          <Th>Verified</Th>
          <Th>
            <span className="sr-only">Actions</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.slug} className="hover:bg-surface-muted">
            <Td className="min-w-[14rem]">
              <Link href={`/experience/${l.slug}`} className="link font-semibold">
                {l.title}
              </Link>
              <span className="block text-sm">{l.organization}</span>
              <span className="t-meta block">{labelOf(CATEGORY_LABELS, l.category)}</span>
            </Td>
            <Td>
              {placeOf(l)}
              <span className="t-meta block">{labelOf(WORK_MODE_LABELS, l.workMode)}</span>
            </Td>
            <Td>{compensationOf(l)}</Td>
            <Td className="min-w-[8rem]">
              <DeadlineText listing={{ ...l, deadlineText: null }} />
              {l.cycle ? <span className="t-meta block">{l.cycle}</span> : null}
            </Td>
            <Td className="min-w-[9rem]">
              <AvailabilityBadge listing={l} today={today} windowDays={l.windowDays} />
            </Td>
            <Td className="min-w-[8rem]">
              {verifiedOn(l).replace(/^Verified /, "")}
              {sourceOf(l) ? <span className="t-meta block">{sourceOf(l)}</span> : null}
            </Td>
            <Td className="min-w-[8rem] space-y-1.5">
              <OfficialLink l={l} />
              <SaveControl l={l} save={saves?.(l)} />
            </Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
