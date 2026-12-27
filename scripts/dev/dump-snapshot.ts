import { loadEnv } from "../lib/load-env";
import { unpackSnapshotBytes } from "@/ingest/snapshot-bytes";
loadEnv();
const { getDb, getPool } = await import("@/lib/db/client");
const { sourceSnapshots } = await import("@/db/schema");
const { like } = await import("drizzle-orm");
const { htmlToLines } = await import("@/ingest/aba/councilList");
const rows = await getDb()
  .select()
  .from(sourceSnapshots)
  .where(like(sourceSnapshots.title, `%${process.argv[2]}%`));
const lines = htmlToLines(unpackSnapshotBytes(rows[0]!.rawContent!).toString("utf8"));
// Plain, case-insensitive text match (no regex is built from the argument).
const needle = (process.argv[3] ?? "").toLowerCase();
lines.forEach((l, i) => {
  if (l.toLowerCase().includes(needle)) console.log(i, l.slice(0, 140));
});
console.log("total lines", lines.length);
await getPool().end();
