import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { clientIp } from "@/lib/client-ip";
import { consumeRateLimit } from "@/lib/rate-limit";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";

export const dynamic = "force-dynamic";

/** Escapes LIKE wildcards so a typed "%" or "_" is matched literally. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;

/**
 * Quick search for the site search: a few schools, areas of law and legal careers whose names
 * contain what was typed. Public data only; results are short and capped.
 */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ schools: [], areas: [], careers: [] });
  const pattern = like(q);
  const prefixPattern = `${q.replace(/[\\%_]/g, "")}%`;
  try {
    const limit = await consumeRateLimit(`quick-search:${clientIp(await headers())}`, {
      window: 60,
      max: 90,
    });
    if (!limit.allowed)
      return NextResponse.json(
        { schools: [], areas: [], careers: [], error: "Too many searches. Wait a moment." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } },
      );
    const db = getDb();
    const [schools, areas, careers] = await Promise.all([
      db.execute<{ slug: string; name: string; city: string | null; state: string | null }>(sql`
        select slug, name, city, state from law_schools
        where directory_status = 'active'
          and (name ilike ${pattern} or coalesce(city, '') ilike ${pattern}
            or exists (select 1 from law_school_aliases a where a.law_school_id = law_schools.id and a.alias ilike ${pattern}))
        order by (name ilike ${prefixPattern}) desc, name limit 6`),
      db.execute<{ slug: string; name: string }>(sql`
        select slug, name from practice_areas where name ilike ${pattern} order by name limit 4`),
      db.execute<{ slug: string; title: string }>(sql`
        select slug, title from legal_careers where title ilike ${pattern}
        order by (title ilike ${prefixPattern}) desc, title limit 3`),
    ]);
    return NextResponse.json(
      { schools: schools.rows, areas: areas.rows, careers: careers.rows },
      { headers: { "Cache-Control": "private, max-age=30" } },
    );
  } catch (err) {
    console.error("Quick search unavailable", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ schools: [], areas: [], careers: [] }, { status: 200 });
  }
}
