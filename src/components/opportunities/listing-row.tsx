import Link from "next/link";
import { STATES } from "@/lib/geo";
import {
  CATEGORY_LABELS,
  COMPENSATION_LABELS,
  WORK_MODE_LABELS,
  labelOf,
} from "@/lib/opportunities/labels";
import type { Availability, DeadlineKind } from "@/db/schema/opportunities";
import { AvailabilityBadge, DeadlineText } from "./availability";

export type ListingSummary = {
  slug: string;
  organization: string;
  title: string;
  category: string;
  city: string | null;
  state: string | null;
  country: string;
  workMode: string;
  compensation: string;
  deadline: string | null;
  deadlineKind: DeadlineKind;
  deadlineText: string | null;
  availability: Availability;
  lastVerifiedAt: Date | null;
  verificationStatus: string;
  windowDays: number | null;
};

export function placeOf(l: { city: string | null; state: string | null; country: string }): string {
  const parts = [l.city, l.state ? (STATES[l.state]?.name ?? l.state) : null].filter(Boolean);
  if (!parts.length) return l.country === "US" ? "Location not published" : l.country;
  return parts.join(", ");
}

/** One published listing in the directory. */
export function ListingRow({ l, today }: { l: ListingSummary; today: string }) {
  return (
    <li className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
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
        <p className="text-fg-muted text-sm">{l.organization}</p>
        <p className="mt-1 text-sm">
          {placeOf(l)} · {labelOf(WORK_MODE_LABELS, l.workMode)} ·{" "}
          {labelOf(COMPENSATION_LABELS, l.compensation)}
        </p>
      </div>
      <dl className="space-y-1.5 text-sm">
        <div>
          <dt className="t-eyebrow text-fg-muted">Deadline</dt>
          <dd>
            <DeadlineText listing={{ ...l, deadlineText: null }} />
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
