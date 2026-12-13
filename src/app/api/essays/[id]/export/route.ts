import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { formatDayInZone } from "@/lib/advising/time";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import {
  ESSAY_KIND_LABELS,
  essayFileName,
  essayLimitsText,
  essayPlainText,
  parseVersion,
} from "@/lib/essays";
import { getSessionUser } from "@/lib/session";
import { essayWithVersion } from "@/server/essays";

export const runtime = "nodejs";

/**
 * GET /api/essays/:id/export[?v=N] — one essay version as a plain-text download. The lookup runs
 * under the student's RLS scope, so another student's essay is a 404, exactly like an unknown id.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success)
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const requested = parseVersion(req.nextUrl.searchParams.get("v"));
  const data = await essayWithVersion(user.id, id, requested);
  if (!data || !data.version) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { essay, version } = data;
  const text = essayPlainText({
    title: essay.title,
    kindLabel:
      essay.kind === "other" && essay.customKind
        ? essay.customKind
        : (ESSAY_KIND_LABELS[essay.kind] ?? "Essay"),
    promptText: essay.promptText,
    limits: essayLimitsText(essay),
    version: {
      number: version.versionNumber,
      savedOn: formatDayInZone(version.createdAt, DEFAULT_TIME_ZONE),
      wordCount: version.wordCount,
      content: version.content,
    },
  });
  return new NextResponse(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${essayFileName(essay.title, version.versionNumber)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
