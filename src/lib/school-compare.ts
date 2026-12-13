import { fmt } from "@/components/data/value";

/**
 * A count with its share in brackets, or the count alone when the share cannot be computed
 * (for example, the ABA report gives the jobs count but no graduate total). Null when the count
 * itself is not reported.
 */
export function countWithShare(count: unknown, pct: unknown): string | null {
  if (count === null || count === undefined) return null;
  const n = Number(count);
  if (!Number.isFinite(n)) return null;
  if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return fmt.int(n);
  return `${fmt.int(n)} (${fmt.pct(Number(pct))})`;
}

const TEST_NAMES: Record<string, string> = { lsat: "LSAT", gre: "GRE", jd_next: "JD-Next" };
const TEST_ORDER = ["lsat", "gre", "jd_next"];

/**
 * Verified test policies as one line: "Accepts LSAT, GRE · Does not accept JD-Next". A test
 * with no verified policy is left out rather than read as "not accepted". Null when nothing is
 * verified.
 */
export function testPolicyLine(
  policies: { test: string; accepted: boolean | null }[],
): string | null {
  const sorted = [...policies].sort(
    (a, b) => TEST_ORDER.indexOf(a.test) - TEST_ORDER.indexOf(b.test),
  );
  const name = (t: string) => TEST_NAMES[t] ?? t;
  const yes = sorted.filter((p) => p.accepted === true).map((p) => name(p.test));
  const no = sorted.filter((p) => p.accepted === false).map((p) => name(p.test));
  const parts = [
    yes.length ? `Accepts ${yes.join(", ")}` : null,
    no.length ? `Does not accept ${no.join(", ")}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
