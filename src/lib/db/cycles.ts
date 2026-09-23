import { eq } from "drizzle-orm";
import { admissionsCycles } from "@/db/schema";
import { cycleForEntryYear, parseCycleLabel } from "@/lib/cycles";
import { getDb } from "@/lib/db/client";

/** Return the id of an application cycle, creating the (definitional) cycle row if needed. */
export async function ensureCycle(
  label: string,
): Promise<{ id: string; label: string; entryYear: number } | null> {
  const info = parseCycleLabel(label);
  if (!info) return null;
  const db = getDb();
  const existing = await db
    .select()
    .from(admissionsCycles)
    .where(eq(admissionsCycles.label, label))
    .limit(1);
  if (existing[0]) return existing[0];
  const c = cycleForEntryYear(info.entryYear);
  await db
    .insert(admissionsCycles)
    .values({ label: c.label, entryYear: c.entryYear, startsOn: c.startsOn, endsOn: c.endsOn })
    .onConflictDoNothing();
  const row = await db
    .select()
    .from(admissionsCycles)
    .where(eq(admissionsCycles.label, label))
    .limit(1);
  return row[0] ?? null;
}
