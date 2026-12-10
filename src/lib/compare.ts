/**
 * Code-unit (ordinal) string comparison: the order `Array.prototype.sort()` uses by default,
 * written out so the intent is explicit. Use it for identifiers, codes and ISO dates, where the
 * order must match byte order (for example a UUID pair checked by a database constraint) and
 * must not depend on locale rules. For text shown to people, use `localeCompare`.
 */
export function ordinal(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}
