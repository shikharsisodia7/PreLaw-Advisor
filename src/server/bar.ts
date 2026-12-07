import "server-only";
import { asc } from "drizzle-orm";
import { barJurisdictions } from "@/db/schema";
import { BAR_JURISDICTIONS, type BarJurisdiction } from "@/lib/bar/catalog";
import { getDb } from "@/lib/db/client";

export type JurisdictionRow = typeof barJurisdictions.$inferSelect & {
  /** From the code catalog (NCBE decisions table); the table has no column for it. */
  nextgenFirst: string | null;
};

const catalog = new Map<string, BarJurisdiction>(BAR_JURISDICTIONS.map((j) => [j.code, j]));

/** Published jurisdictions (public table). Empty until `npm run data:bar-jurisdictions` runs. */
export async function listJurisdictions(): Promise<JurisdictionRow[]> {
  const rows = await getDb().select().from(barJurisdictions).orderBy(asc(barJurisdictions.name));
  return rows.map((r) => ({ ...r, nextgenFirst: catalog.get(r.code)?.nextgenFirst ?? null }));
}

export async function getJurisdiction(code: string): Promise<JurisdictionRow | null> {
  if (!/^[A-Za-z]{2}$/.test(code)) return null;
  const all = await listJurisdictions();
  return all.find((r) => r.code === code.toUpperCase()) ?? null;
}
