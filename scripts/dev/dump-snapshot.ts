import { loadEnv } from "../lib/load-env";
loadEnv();
const { getDb, getPool } = await import("@/lib/db/client");
const { sourceSnapshots } = await import("@/db/schema");
const { like } = await import("drizzle-orm");
const { htmlToLines } = await import("@/ingest/aba/councilList");
const rows = await getDb()
  .select()
  .from(sourceSnapshots)
  .where(like(sourceSnapshots.title, `%${process.argv[2]}%`));
const lines = htmlToLines(rows[0]!.rawContent!.toString("utf8"));
const pat = new RegExp(process.argv[3] ?? ".", "i");
lines.forEach((l, i) => {
  if (pat.test(l)) console.log(i, l.slice(0, 140));
});
console.log("total lines", lines.length);
await getPool().end();
