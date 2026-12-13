import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { essayVersions, userEssays } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";

/**
 * One essay and one of its saved versions (the latest when `version` is null), read under the
 * student's RLS scope. Another student's essay, or an unknown id, returns null.
 */
export async function essayWithVersion(userId: string, id: string, version: number | null) {
  return withUserScope(userId, async (tx) => {
    const essay = (await tx.select().from(userEssays).where(eq(userEssays.id, id)).limit(1))[0];
    if (!essay) return null;
    const [v] = await tx
      .select()
      .from(essayVersions)
      .where(
        version === null
          ? eq(essayVersions.essayId, id)
          : and(eq(essayVersions.essayId, id), eq(essayVersions.versionNumber, version)),
      )
      .orderBy(desc(essayVersions.versionNumber))
      .limit(1);
    const count = (
      await tx
        .select({ n: essayVersions.versionNumber })
        .from(essayVersions)
        .where(eq(essayVersions.essayId, id))
    ).length;
    return { essay, version: v ?? null, versionCount: count };
  });
}
