/** Application-fee summary from what the student entered on each application. */
export type FeeRow = {
  applicationFee: number | null;
  feePaid: boolean;
  feeWaived: boolean;
};

export type FeeState = "waived" | "paid" | "unpaid" | "not_entered";

export function feeState(r: FeeRow): FeeState {
  if (r.feeWaived) return "waived";
  if (r.feePaid) return "paid";
  if (r.applicationFee === null) return "not_entered";
  return "unpaid";
}

export const FEE_STATE_LABELS: Record<FeeState, string> = {
  waived: "Fee waived",
  paid: "Paid",
  unpaid: "Not paid yet",
  not_entered: "Fee not entered",
};

/**
 * Totals over entered amounts only. A waived fee counts as waived whatever amount was entered;
 * an application with no amount entered is counted, never treated as $0.
 */
export function feeSummary(rows: FeeRow[]) {
  let paid = 0;
  let outstanding = 0;
  let waived = 0;
  let notEntered = 0;
  for (const r of rows) {
    const s = feeState(r);
    if (s === "waived") waived++;
    else if (s === "paid") paid += r.applicationFee ?? 0;
    else if (s === "unpaid") outstanding += r.applicationFee ?? 0;
    else notEntered++;
  }
  const paidWithoutAmount = rows.filter(
    (r) => feeState(r) === "paid" && r.applicationFee === null,
  ).length;
  return { paid, outstanding, waived, notEntered, paidWithoutAmount };
}
