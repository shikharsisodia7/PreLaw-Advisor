import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { recommendationRequirements } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import type { LetterRequirement } from "@/lib/letters";

/**
 * Verified letter-of-recommendation requirements for the given school/cycle pairs. Public data,
 * read with the owner connection like every school page; unverified rows are never returned, so
 * a missing entry means "Not reported".
 */
export async function verifiedLetterRequirements(
  pairs: { lawSchoolId: string; cycleId: string }[],
): Promise<Map<string, LetterRequirement>> {
  const out = new Map<string, LetterRequirement>();
  if (!pairs.length) return out;
  const rows = await getDb()
    .select({
      lawSchoolId: recommendationRequirements.lawSchoolId,
      cycleId: recommendationRequirements.cycleId,
      requiredCount: recommendationRequirements.requiredCount,
      minimumCount: recommendationRequirements.minimumCount,
      maximumCount: recommendationRequirements.maximumCount,
      preferredRecommenders: recommendationRequirements.preferredRecommenders,
      notes: recommendationRequirements.notes,
      sourceUrl: recommendationRequirements.sourceUrl,
    })
    .from(recommendationRequirements)
    .where(
      and(
        inArray(recommendationRequirements.lawSchoolId, [
          ...new Set(pairs.map((p) => p.lawSchoolId)),
        ]),
        eq(recommendationRequirements.verificationStatus, "verified"),
      ),
    );
  for (const r of rows) out.set(`${r.lawSchoolId}|${r.cycleId}`, r);
  return out;
}
