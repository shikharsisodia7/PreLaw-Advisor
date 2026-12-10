import { Badge } from "@/components/ui/badge";
import {
  displayAvailability,
  displayDeadline,
  type AvailabilityInput,
} from "@/lib/opportunities/availability";

/** Availability with the honesty rules applied (text carries the meaning, never color alone). */
export function AvailabilityBadge({
  listing,
  today,
  windowDays,
}: Readonly<{
  listing: AvailabilityInput;
  today: string;
  windowDays?: number | null;
}>) {
  const a = displayAvailability(listing, { today, windowDays });
  return (
    <Badge tone={a.tone} className="whitespace-normal">
      {a.label}
    </Badge>
  );
}

export function AvailabilityDetail({
  listing,
  today,
  windowDays,
}: Readonly<{
  listing: AvailabilityInput;
  today: string;
  windowDays?: number | null;
}>) {
  const a = displayAvailability(listing, { today, windowDays });
  return (
    <div>
      <AvailabilityBadge listing={listing} today={today} windowDays={windowDays} />
      <p className="text-fg-muted mt-1.5 text-sm">{a.detail}</p>
    </div>
  );
}

export function DeadlineText({
  listing,
}: Readonly<{
  listing: {
    deadlineKind: AvailabilityInput["deadlineKind"];
    deadline: string | null;
    deadlineText?: string | null;
  };
}>) {
  return (
    <span>
      {displayDeadline(listing)}
      {listing.deadlineText ? (
        <span className="text-fg-muted block text-xs">“{listing.deadlineText}”</span>
      ) : null}
    </span>
  );
}
