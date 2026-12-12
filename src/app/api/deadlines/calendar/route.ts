import { NextResponse } from "next/server";
import { asc, eq, isNull } from "drizzle-orm";
import { lawSchools, userDeadlines } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDeadlineTime } from "@/lib/deadlines";
import { buildIcs } from "@/lib/ics";
import { getSessionUser } from "@/lib/session";
import { humanize } from "@/lib/status";
import { todayIn } from "@/lib/deadlines";
import { trackedDates } from "@/lib/opportunities/tracking";
import { listSavedOpportunities } from "@/server/opportunities";

export const runtime = "nodejs";

/**
 * GET /api/deadlines/calendar — the signed-in user's open deadlines as an .ics download: their
 * own deadlines, plus saved Experience Finder opportunities they have not applied to yet (the
 * listing's published deadline and the student's own target date).
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const rows = await withUserScope(user.id, (tx) =>
    tx
      .select({ d: userDeadlines, school: lawSchools.name })
      .from(userDeadlines)
      .leftJoin(lawSchools, eq(lawSchools.id, userDeadlines.lawSchoolId))
      .where(isNull(userDeadlines.completedAt))
      .orderBy(asc(userDeadlines.dueDate)),
  );
  const saved = trackedDates(await listSavedOpportunities(user.id), todayIn());
  const ics = buildIcs(
    [
      ...rows.map(({ d, school }) => {
        const time = formatDeadlineTime(d.dueTime, d.timeZone);
        return {
          uid: d.id,
          date: d.dueDate,
          summary: [school, d.title].filter(Boolean).join(": "),
          description: [
            `Type: ${humanize(d.kind)}`,
            time
              ? `Due by ${time}`
              : "No time published — treat the whole day as the deadline and confirm with the school.",
            d.source === "official"
              ? "Imported from the school's verified published deadline."
              : null,
            d.notes,
          ]
            .filter(Boolean)
            .join("\n"),
        };
      }),
      ...saved.map((t) => ({
        uid: t.uid,
        date: t.date,
        summary:
          t.kind === "own_deadline"
            ? `Your target: ${t.organization}: ${t.title}`
            : `${t.organization}: ${t.title} (application deadline)`,
        description:
          t.kind === "own_deadline"
            ? "The target date you set for this saved opportunity."
            : "Published deadline from the organization's official page, as verified by PreLaw Advisor. No time is published: treat the whole day as the deadline and confirm on the official page.",
      })),
    ],
    { calendarName: "PreLaw Advisor deadlines" },
  );
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="prelaw-deadlines.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
