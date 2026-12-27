import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import type { RequiresJd } from "@/lib/careers/types";
import { publicCached } from "@/lib/public-cache";

/** Active careers linked to an area of law (or to one of its subareas), alphabetical. */
async function careersForAreaUncached(
  areaSlug: string,
): Promise<{ slug: string; title: string; requires_jd: RequiresJd }[]> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(areaSlug) || areaSlug.length > 80) return [];
  const r = await getDb().execute<{ slug: string; title: string; requires_jd: RequiresJd }>(sql`
    select distinct c.slug, c.title, c.requires_jd
    from legal_career_practice_areas l
    join legal_careers c on c.id = l.career_id and c.status = 'active'
    join practice_areas a on a.id = l.practice_area_id and a.status = 'active'
    left join practice_areas p on p.id = a.parent_id
    where a.slug = ${areaSlug} or p.slug = ${areaSlug}
    order by c.title`);
  return r.rows;
}

// Public reads, cached for every visitor (see src/lib/public-cache.ts).
export const careersForArea = publicCached("areaCareers.careersForArea", careersForAreaUncached);
