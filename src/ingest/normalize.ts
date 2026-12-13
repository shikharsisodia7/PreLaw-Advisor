/**
 * Pure value normalizers for official source data. Every function returns `null` for an
 * absent / blank / unparseable value — never 0 — so "not reported" can never be displayed
 * as zero. Callers that need to know *why* a value is null use the `raw` value alongside.
 */

import { isLineTerminator, skipSpace } from "@/lib/linear-text";

export type Cell = string | number | boolean | Date | null | undefined;

const BLANK = new Set(["", "-", "--", "n/a", "na", "null", "none", "not applicable", "*"]);

function clean(value: Cell): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString();
  const s = value.replaceAll("\u00a0", " ").trim();
  return BLANK.has(s.toLowerCase()) ? null : s;
}

/** "$22,359" → 22359 ; "22359.00" → 22359 ; "" → null */
export function parseMoney(value: Cell): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? Math.round(value) : null;
  const s = clean(value);
  if (s === null) return null;
  const m = /^\(?-?\$?\s*(\d[\d,]*)(\.\d+)?\)?$/.exec(s.replace(/\s+/g, ""));
  if (!m) return null;
  const n = Number(`${m[1]!.replaceAll(",", "")}${m[2] ?? ""}`);
  if (!Number.isFinite(n)) return null;
  return Math.round(s.startsWith("-") || s.startsWith("(") ? -n : n);
}

/** Integers such as counts: "1,748" → 1748. Rejects fractional values. */
export function parseInteger(value: Cell): number | null {
  if (typeof value === "number") return Number.isInteger(value) ? value : null;
  const s = clean(value);
  if (s === null) return null;
  const t = s.replaceAll(",", "");
  if (!/^-?\d+(\.0+)?$/.test(t)) return null;
  return Number.parseInt(t, 10);
}

/** Decimal values such as GPA: "3.76" → 3.76. */
export function parseDecimal(value: Cell): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const s = clean(value);
  if (s === null) return null;
  const t = s.replaceAll(",", "");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/** "70.16%" → 70.16 ; 70.16 → 70.16. Percent values are stored on a 0–100 scale. */
export function parsePercent(value: Cell): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const s = clean(value);
  if (s === null) return null;
  const t = s.replace(/%$/, "").replaceAll(",", "").trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/** "Y"/"N"/"Yes"/"No" → boolean. */
export function parseYesNo(value: Cell): boolean | null {
  const s = clean(value);
  if (s === null) return null;
  const t = s.toLowerCase();
  if (t === "y" || t === "yes" || t === "true") return true;
  if (t === "n" || t === "no" || t === "false") return false;
  return null;
}

export function parseText(value: Cell): string | null {
  return clean(value);
}

/**
 * ABA compilations encode "no part-time program" as 0 / 0.00 percentiles. A percentile of
 * zero is never a real LSAT, GPA or GRE value, so a zero is treated as "not applicable".
 */
export function nonZero<T extends number>(value: T | null): T | null {
  return value === 0 ? null : value;
}

/** Normalize a school name for matching: lower-case, strip punctuation and filler words. */
export function normalizeSchoolName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replaceAll("&", " and ")
    .replace(/[’'`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(the|of|at|in|school|college|law|university|center|centre)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replaceAll("&", " and ")
    .replace(/[’'`.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") // the step above collapses every run of dashes to one
    .slice(0, 80);
}

/**
 * Convert an ABA compilation name ("AKRON, THE UNIVERSITY OF" / "Akron, The University of")
 * to natural order ("The University of Akron"). Used only as a display fallback; the
 * official name comes from the school's 509 report.
 */
export function naturalOrderName(name: string): string {
  const m = splitAtComma(name.trim());
  if (!m) return name.trim();
  const [head, tail] = m;
  if (/^(the )?(university|college|school)( of)?$/i.test(tail!.trim())) {
    return `${tail!.trim()} ${head!.trim()}`.replace(/\s+/g, " ");
  }
  return name.trim();
}

export function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return crypto.subtle.digest("SHA-256", bytes as BufferSource).then((buf) =>
    Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join(""),
  );
}

/**
 * `/^(.*?),\s*(.*)$/.exec(s)` groups 1 and 2: the text before the first comma that works and
 * the text after it and its space. A "." never crosses a line terminator.
 */
export function splitAtComma(s: string): [string, string] | null {
  let first = -1;
  let last = -1;
  for (let i = 0; i < s.length; i++) {
    if (!isLineTerminator(s[i])) continue;
    if (first < 0) first = i;
    last = i;
  }
  for (let c = s.indexOf(","); c >= 0; c = s.indexOf(",", c + 1)) {
    if (first >= 0 && first < c) return null;
    const rest = skipSpace(s, c + 1);
    if (last < rest) return [s.slice(0, c), s.slice(rest)];
  }
  return null;
}
