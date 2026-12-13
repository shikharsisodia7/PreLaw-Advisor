/** Letter-of-recommendation requirements as a school publishes them (verified rows only). */
export type LetterRequirement = {
  requiredCount: number | null;
  minimumCount: number | null;
  maximumCount: number | null;
  preferredRecommenders: string | null;
  notes: string | null;
  sourceUrl: string | null;
};

const letters = (n: number) => `${n} letter${n === 1 ? "" : "s"}`;

/**
 * "2 letters required, up to 4 accepted" from the published counts, or null when the school
 * published no count (the page then says "Not reported"; nothing is assumed).
 */
export function letterRequirementText(r: LetterRequirement | null | undefined): string | null {
  if (!r) return null;
  const parts: string[] = [];
  if (r.requiredCount !== null) parts.push(`${letters(r.requiredCount)} required`);
  else if (r.minimumCount !== null) parts.push(`at least ${letters(r.minimumCount)}`);
  if (r.maximumCount !== null) parts.push(`up to ${r.maximumCount} accepted`);
  if (!parts.length) return null;
  const s = parts.join(", ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The count the student should plan for: required, else minimum, else unknown. */
export function lettersNeeded(r: LetterRequirement | null | undefined): number | null {
  return r?.requiredCount ?? r?.minimumCount ?? null;
}
