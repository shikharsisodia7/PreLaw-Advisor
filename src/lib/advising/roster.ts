/**
 * Roster search for the Advisor Portal. It filters only the students already connected with
 * the advisor (names come from relationships read under the advisor's RLS scope), so a search
 * can never reveal anyone else. Case- and accent-insensitive; every word must match the name,
 * the email or a shared category.
 */
const fold = (s: string) => s.normalize("NFKD").replaceAll(/\p{M}/gu, "").toLowerCase();

export function normalizeRosterQuery(q: string | undefined): string {
  return (q ?? "").trim().slice(0, 100);
}

export function matchesRosterQuery(
  query: string,
  student: { name?: string | null; email?: string | null; scopes?: readonly string[] },
): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold(
    [student.name ?? "", student.email ?? "", ...(student.scopes ?? [])].join(" "),
  ).replaceAll("_", " ");
  return words.every((w) => hay.includes(w));
}
