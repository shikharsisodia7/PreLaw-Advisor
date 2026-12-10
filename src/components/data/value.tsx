import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * How a missing value is explained. PreLaw Advisor never renders a missing value as zero.
 *  - not_reported:   the source row exists but this field was blank
 *  - not_applicable: the field does not apply (e.g. part-time stats for a school without one)
 *  - not_published:  the source has not published data for this school/year
 *  - not_verified:   a value exists but is awaiting verification
 *  - parse_failed:   the source was retrieved but could not be parsed
 */
export type MissingReason =
  "not_reported" | "not_applicable" | "not_published" | "not_verified" | "parse_failed";

const MISSING_TEXT: Record<MissingReason, string> = {
  not_reported: "Not reported",
  not_applicable: "Not applicable",
  not_published: "Not published",
  not_verified: "Not yet verified",
  parse_failed: "Parsing failed",
};

export function Missing({
  reason = "not_reported",
  className,
}: Readonly<{
  reason?: MissingReason;
  className?: string;
}>) {
  return (
    <span
      className={cn("text-fg-muted text-sm font-normal italic", className)}
      title={MISSING_TEXT[reason]}
    >
      {MISSING_TEXT[reason]}
    </span>
  );
}

export function Val({
  value,
  format,
  reason = "not_reported",
  className,
}: Readonly<{
  value: number | string | null | undefined;
  format?: (v: number) => ReactNode;
  reason?: MissingReason;
  className?: string;
}>) {
  if (value === null || value === undefined || value === "")
    return <Missing reason={reason} className={className} />;
  if (typeof value === "number")
    return (
      <span className={cn("num", className)}>
        {format ? format(value) : value.toLocaleString("en-US")}
      </span>
    );
  return <span className={className}>{value}</span>;
}

export const fmt = {
  int: (n: number) => n.toLocaleString("en-US"),
  pct: (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`,
  gpa: (n: number) => n.toFixed(2),
  usd: (n: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(n),
};

/** Share of a total as a percentage, or null when the denominator is missing/zero. */
export function share(
  part: number | null | undefined,
  total: number | null | undefined,
): number | null {
  if (part === null || part === undefined || !total) return null;
  return Math.round((part / total) * 1000) / 10;
}
