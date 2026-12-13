import { NextResponse } from "next/server";
import { asc, eq, isNull } from "drizzle-orm";
import { lawSchools, userDeadlines } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDeadlineTime } from "@/lib/deadlines";
import { buildIcs } from "@/lib/ics";
import { getSessionUser } from "@/lib/session";
import { humanize } from "@/lib/status";
import { savedScholarshipDeadlines } from "@/server/scholarships";

export const runtime = "nodejs";

/** GET /api/deadlines/calendar — the signed-in user's open deadlines as an .ics download. */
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
  const scholarships = await savedScholarshipDeadlines(user.id);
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
      // Saved outside scholarships the student is still working on (date-only, all-day).
      ...scholarships.map((x) => ({
        uid: `scholarship-${x.savedId}`,
        date: x.date,
        summary: `Scholarship: ${x.name}`,
        description: [
          x.provider,
          x.basis === "mine"
            ? "Your own target date."
            : "The provider's published deadline. Confirm the exact cut-off on the provider's page.",
          x.deadlineText ? `As printed: ${x.deadlineText}` : null,
          x.sourceUrl,
        ]
          .filter(Boolean)
          .join("\n"),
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
