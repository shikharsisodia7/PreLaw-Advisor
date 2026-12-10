import { normalizeDiffValue } from "./diff";
import { ordinal } from "@/lib/compare";

/*
 * Who can change a listing, and when the change goes live.
 *
 * - An administrator's edit is applied immediately (administrators also publish).
 * - A reviewer's edit to a listing that is not public (draft, in review, unpublished, ...) is
 *   applied immediately: nothing becomes public without an administrator publishing it.
 * - A reviewer's edit to a PUBLISHED listing is stored as a pending revision. The live listing
 *   stays as it was until an administrator approves the revision.
 */

export type EditDecision = "apply" | "propose";

export function editDecision(input: { isAdmin: boolean; publicationStatus: string }): EditDecision {
  if (input.isAdmin) return "apply";
  return input.publicationStatus === "published" ? "propose" : "apply";
}

export type FieldDiff = Record<string, { from: unknown; to: unknown }>;

/**
 * Fields the revision changes whose live value has moved since the revision was proposed.
 * Approving such a revision would silently overwrite someone else's change, so it is refused.
 */
export function revisionConflicts(diff: FieldDiff, live: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [k, d] of Object.entries(diff)) {
    const now = JSON.stringify(normalizeDiffValue(live[k]));
    if (now !== JSON.stringify(normalizeDiffValue(d.from))) out.push(k);
  }
  return out.sort(ordinal);
}

/** The proposed values for just the fields the revision changes. */
export function revisionPatch(
  diff: FieldDiff,
  proposed: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(diff)) out[k] = proposed[k] ?? null;
  return out;
}
