import type { CareerOrganization } from "./types";

/** A career's professional organizations in alphabetical order (never ranked). */
export function sortedOrganizations(
  organizations: readonly CareerOrganization[] | undefined,
): CareerOrganization[] {
  return [...(organizations ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
  );
}
