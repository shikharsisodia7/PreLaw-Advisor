/** One filter's count of schools left out because nothing is reported for it. */
export type ExclusionSummary = {
  /** Completes "N schools with …", e.g. "no reported median LSAT". */
  label: string;
  count: number;
  /** A subset worth naming, with its verb phrase in singular and plural form. */
  detail?: { label: readonly [one: string, many: string]; count: number };
};

/**
 * "34 schools with no reported annual resident tuition (33 of them publish only a per-credit
 * rate)". Never phrased as a failure: these schools have no value, not a low one.
 */
export function exclusionText(e: ExclusionSummary): string {
  const head = `${e.count.toLocaleString("en-US")} ${e.count === 1 ? "school" : "schools"} with ${e.label}`;
  const d = e.detail;
  if (!d?.count) return head;
  const verb = d.count === 1 ? d.label[0] : d.label[1];
  if (d.count === e.count) return `${head} (${e.count === 1 ? "it" : "all of them"} ${verb})`;
  return `${head} (${d.count.toLocaleString("en-US")} of them ${verb})`;
}
