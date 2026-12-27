import { loadEnv } from "../lib/load-env";
import { unpackSnapshotBytes } from "@/ingest/snapshot-bytes";
loadEnv();
const { getDb, getPool } = await import("@/lib/db/client");
const { sourceSnapshots } = await import("@/db/schema");
const { like, or } = await import("drizzle-orm");
const { pdfText } = await import("@/ingest/aba/parseIdentity");
const names = process.argv.slice(2);
const rows = await getDb()
  .select()
  .from(sourceSnapshots)
  .where(or(...names.map((n) => like(sourceSnapshots.title, `%${n}%2025 Standard 509%`))));
for (const r of rows) {
  const t = await pdfText(unpackSnapshotBytes(r.rawContent!));
  console.log("-----", r.title, "\n", JSON.stringify(t.slice(0, 330)));
}
await getPool().end();
