import { normalizeMajor } from "./cip";

export type MajorKind = "primary_major" | "additional_major" | "minor";

export type MajorInput = { kind: MajorKind; text: string; code: string };

export type MajorRow = {
  kind: MajorKind;
  cipCode: string | null;
  customName: string | null;
  originalText: string | null;
  position: number;
};

export type ExistingMajor = {
  kind: string;
  position: number;
  customName: string | null;
  originalText: string | null;
};

export const MAJOR_LIMITS: Record<MajorKind, number> = {
  primary_major: 1,
  additional_major: 2,
  minor: 3,
};

/**
 * Turn submitted major fields into rows.
 *
 * - A code is kept only when it is a real six- or four-digit CIP code the caller has
 *   confirmed exists (`titles` holds the codes that do).
 * - The applicant's own wording is kept as `customName` whenever it says something the CIP
 *   title does not, so a custom major is never replaced by a near match.
 * - `originalText` (what the applicant typed before the selector existed) is carried over
 *   for as long as that slot is still filled, and is never rewritten.
 */
export function buildMajorRows(
  inputs: MajorInput[],
  titles: Map<string, string>,
  existing: ExistingMajor[] = [],
): MajorRow[] {
  const out: MajorRow[] = [];
  const counts: Record<string, number> = {};
  const seen = new Set<string>();
  for (const i of inputs) {
    const text = i.text.trim().replace(/\s+/g, " ").slice(0, 200);
    const code = titles.has(i.code) ? i.code : null;
    if (!text && !code) continue;
    const position = counts[i.kind] ?? 0;
    if (position >= MAJOR_LIMITS[i.kind]) continue;
    const title = code ? titles.get(code)! : null;
    const dedupe = code ?? normalizeMajor(text);
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    counts[i.kind] = position + 1;
    const custom = text && (!title || normalizeMajor(text) !== normalizeMajor(title)) ? text : null;
    const prior = existing.find((e) => e.kind === i.kind && e.position === position);
    out.push({
      kind: i.kind,
      cipCode: code,
      customName: custom,
      originalText: prior?.originalText ?? null,
      position,
    });
  }
  return out;
}

/** The single program-format value the older column understands. */
export function legacyFormatPreference(
  formats: readonly string[],
): "full_time" | "part_time" | "either" | null {
  const ft = formats.includes("full_time");
  const pt = formats.includes("part_time");
  if (ft && pt) return "either";
  if (ft) return "full_time";
  if (pt) return "part_time";
  return null;
}
