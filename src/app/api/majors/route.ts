import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { consumeRateLimit } from "@/lib/rate-limit";
import { searchMajors } from "@/server/taxonomy";

export const runtime = "nodejs";

/**
 * GET /api/majors?q=… — up to 12 fields of study matching the query. The taxonomy is public
 * reference data, so no session is needed; the limit only keeps the endpoint from being used
 * to pull the whole list.
 */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 80).trim();
  if (q.length < 2) return NextResponse.json({ results: [] });
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
  const limit = await consumeRateLimit(`majors:${ip}`, { window: 60, max: 120 });
  if (!limit.allowed)
    return NextResponse.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } },
    );
  const results = await searchMajors(q, 12);
  return NextResponse.json(
    { results },
    { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" } },
  );
}
