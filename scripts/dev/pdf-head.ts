import { loadEnv } from "../lib/load-env";
import { unpackSnapshotBytes } from "@/ingest/snapshot-bytes";
loadEnv();
const { getDb, getPool } = await import("@/lib/db/client");
const { sourceSnapshots } = await import("@/db/schema");
const { like } = await import("drizzle-orm");
const { parseIdentity, pdfText } = await import("@/ingest/aba/parseIdentity");
const rows = await getDb()
  .select()
  .from(sourceSnapshots)
  .where(like(sourceSnapshots.title, "%509 Information Report"));
let shown = 0;
for (const r of rows) {
  const t = await pdfText(unpackSnapshotBytes(r.rawContent!));
  if (!parseIdentity(t) && shown++ < 4)
    console.log("-----", r.title, "\n", JSON.stringify(t.slice(0, 350)));
}
await getPool().end();
