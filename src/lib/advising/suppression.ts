/**
 * Small-cell suppression for advisor reports. Any count of fewer than K students (including
 * zero, so an empty group cannot be told apart from a small one) is hidden. When a group has
 * exactly one hidden cell, the smallest visible cell is hidden as well, so the hidden value
 * cannot be recovered by subtracting the visible cells from a published total.
 */

export const SUPPRESSION_K = 5;
export const SUPPRESSED_LABEL = "Fewer than 5 — hidden to protect privacy";

export type ReportCell = { bucket: string; label: string; count: number | null };
export type SuppressedCell = {
  bucket: string;
  label: string;
  count: number | null;
  hidden: boolean;
};

/** A single published count, or null when it must be hidden. `null` in means unknown/hidden. */
export function suppressCount(count: number | null | undefined, k = SUPPRESSION_K): number | null {
  if (count === null || count === undefined || !Number.isFinite(count)) return null;
  return count < k ? null : count;
}

/**
 * Suppress a group of cells (one distribution). `total` is the group's denominator when it is
 * published elsewhere; when the total itself is below K every cell is hidden.
 */
export function suppressGroup(
  cells: ReportCell[],
  opts: { total?: number | null; k?: number } = {},
): SuppressedCell[] {
  const k = opts.k ?? SUPPRESSION_K;
  if (opts.total !== undefined && suppressCount(opts.total, k) === null)
    return cells.map((c) => ({ ...c, count: null, hidden: true }));
  const out = cells.map((c) => {
    const v = suppressCount(c.count, k);
    return { ...c, count: v, hidden: v === null };
  });
  const hidden = out.filter((c) => c.hidden).length;
  if (hidden === 1 && out.length > 1) {
    let smallest = -1;
    out.forEach((c, i) => {
      if (!c.hidden && (smallest < 0 || (c.count ?? 0) < (out[smallest]!.count ?? 0))) smallest = i;
    });
    if (smallest >= 0) out[smallest] = { ...out[smallest]!, count: null, hidden: true };
  }
  return out;
}

/** Text for a cell: the number, or the suppression notice. */
export function cellText(cell: { count: number | null; hidden: boolean }): string {
  return cell.hidden || cell.count === null ? SUPPRESSED_LABEL : String(cell.count);
}

/** Highest official, completed LSAT per student → band key. */
export const LSAT_BANDS = [
  { key: "120-144", label: "120–144", min: 120, max: 144 },
  { key: "145-149", label: "145–149", min: 145, max: 149 },
  { key: "150-154", label: "150–154", min: 150, max: 154 },
  { key: "155-159", label: "155–159", min: 155, max: 159 },
  { key: "160-164", label: "160–164", min: 160, max: 164 },
  { key: "165-169", label: "165–169", min: 165, max: 169 },
  { key: "170-180", label: "170–180", min: 170, max: 180 },
  { key: "none", label: "No official score entered", min: Number.NaN, max: Number.NaN },
] as const;

export function lsatBand(best: number | null | undefined): string {
  if (best === null || best === undefined) return "none";
  return LSAT_BANDS.find((b) => best >= b.min && best <= b.max)?.key ?? "none";
}
