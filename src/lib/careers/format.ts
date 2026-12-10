import { NOT_REPORTED } from "./labels";

/** Formatting for verified labor figures. Missing values never become 0. */

export function formatWage(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n) || n <= 0) return NOT_REPORTED;
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function formatOutlook(o: {
  outlook_percent: string | number | null;
  outlook_text: string | null;
  outlook_period: string | null;
}): string {
  const raw = o.outlook_percent;
  const pct = raw === null || raw === undefined || raw === "" ? null : Number(raw);
  const parts: string[] = [];
  if (pct !== null && Number.isFinite(pct))
    parts.push(`${pct > 0 ? "+" : ""}${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`);
  if (o.outlook_text) parts.push(pct !== null ? `(${o.outlook_text})` : o.outlook_text);
  if (!parts.length) return NOT_REPORTED;
  const period = o.outlook_period ? `, ${o.outlook_period}` : "";
  return `${parts.join(" ")}${period}`;
}
