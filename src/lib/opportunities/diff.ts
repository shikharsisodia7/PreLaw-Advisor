import { ordinal } from "@/lib/compare";

/** Field-level diff for review actions: only fields whose value changed are kept. */
export function fieldDiff(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): Record<string, { from: unknown; to: unknown }> {
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const [k, to] of Object.entries(after)) {
    const from = before ? normalizeDiffValue(before[k]) : null;
    const next = normalizeDiffValue(to);
    if (JSON.stringify(from) !== JSON.stringify(next)) out[k] = { from, to: next };
  }
  return out;
}

/** The comparable form of a value in a field diff ("" and undefined are null; arrays sorted). */
export function normalizeDiffValue(v: unknown): unknown {
  if (v === undefined || v === "") return null;
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return [...v].map(String).sort(ordinal);
  return v;
}
