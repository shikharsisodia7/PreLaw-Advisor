import { NextResponse } from "next/server";
import { toIcsEvents } from "@/lib/calendar";
import { buildIcs } from "@/lib/ics";
import { getSessionUser } from "@/lib/session";
import { calendarEntriesFor } from "@/server/calendar";

export const runtime = "nodejs";

/**
 * GET /api/deadlines/calendar — the signed-in student's open calendar entries as one .ics file
 * (deadlines, checklist due dates, deposits, recommender dates, saved opportunities, confirmed
 * appointments, appointment requests as tentative events, planned LSAT dates). A one-time copy for any calendar app; nothing is synced.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const entries = await calendarEntriesFor(user.id);
  const ics = buildIcs(toIcsEvents(entries), { calendarName: "PreLaw Advisor calendar" });
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="prelaw-calendar.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
