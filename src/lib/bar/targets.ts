import { BAR_JURISDICTIONS } from "./catalog";

/** Most target jurisdictions a student can keep (matches the check in drizzle/0022_bar_targets.sql). */
export const MAX_BAR_TARGETS = 12;

const CODES = new Set(BAR_JURISDICTIONS.map((j) => j.code));

/** A code list as it arrives from a URL, form or stored row. */
type RawCodes = string | string[] | null | undefined;

function asList(raw: RawCodes): string[] {
  if (Array.isArray(raw)) return raw;
  return raw ? [raw] : [];
}

/** Known NCBE codes from a URL, form or stored list: upper-cased and unique, in input order. */
export function uniqueBarCodes(raw: RawCodes): string[] {
  const parts = asList(raw)
    .flatMap((s) => s.split(","))
    .map((s) => s.trim().toUpperCase())
    .filter((c) => CODES.has(c));
  return [...new Set(parts)];
}

/** `uniqueBarCodes`, capped at the most a student can keep. */
export function normalizeBarCodes(raw: RawCodes): string[] {
  return uniqueBarCodes(raw).slice(0, MAX_BAR_TARGETS);
}

export type BarTargetSource = "url" | "saved" | "profile" | "none";

/**
 * Which jurisdictions /bar-planning shows. An explicit selection in the address wins, then the
 * student's saved targets, then the preferred states in their profile (which are a hint only).
 */
export function chooseBarTargets(input: {
  url: string | string[] | undefined;
  saved: string[] | null | undefined;
  profileStates: string[] | null | undefined;
}): { codes: string[]; source: BarTargetSource } {
  if (input.url !== undefined) return { codes: normalizeBarCodes(input.url), source: "url" };
  const saved = normalizeBarCodes(input.saved ?? []);
  if (saved.length) return { codes: saved, source: "saved" };
  const profile = normalizeBarCodes(input.profileStates ?? []);
  if (profile.length) return { codes: profile, source: "profile" };
  return { codes: [], source: "none" };
}

/** True when two code lists hold the same jurisdictions, in any order. */
export function sameBarCodes(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((c) => s.has(c));
}
