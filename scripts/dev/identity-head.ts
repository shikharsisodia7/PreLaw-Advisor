/**
 * Print the header text of a school's stored 509 report and what the identity parser makes
 * of it.   npx tsx scripts/dev/identity-head.ts <slug-fragment> [...]
 */
import { loadEnv } from "../lib/load-env";
import { unpackSnapshotBytes } from "@/ingest/snapshot-bytes";

loadEnv();
const { getDb, getPool } = await import("@/lib/db/client");
const { lawSchools, sourceSnapshots } = await import("@/db/schema");
const { eq, ilike } = await import("drizzle-orm");
const { parseIdentity, pdfText } = await import("@/ingest/aba/parseIdentity");

const warn = console.warn;
console.warn = () => {};
for (const frag of process.argv.slice(2)) {
  const schools = await getDb()
    .select()
    .from(lawSchools)
    .where(ilike(lawSchools.slug, `%${frag}%`));
  for (const s of schools) {
    if (!s.identitySnapshotId) {
      console.log(`----- ${s.slug}: no identity snapshot`);
      continue;
    }
    const [snap] = await getDb()
      .select()
      .from(sourceSnapshots)
      .where(eq(sourceSnapshots.id, s.identitySnapshotId));
    if (!snap?.rawContent) {
      console.log(`----- ${s.slug}: snapshot has no archived bytes`);
      continue;
    }
    const text = await pdfText(unpackSnapshotBytes(snap.rawContent));
    console.log(`----- ${s.slug}\n${JSON.stringify(text.slice(0, 500))}`);
    console.log(parseIdentity(text));
  }
}
console.warn = warn;
await getPool().end();
