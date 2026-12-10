/**
 * Register documents from an explicitly configured intake folder (for example files an advisor
 * shared) as unverified leads for reviewers.
 *
 *   INTAKE_DIR=/path/to/shared/folder INTAKE_LABEL=advisor-shared \
 *     npx tsx scripts/admin/intake-import.ts [--dry-run]
 *
 * Only INTAKE_DIR is read, never a default location, and only regular files directly inside it
 * (no recursion, no symlinks). Each file is hashed; its name, size, type and SHA-256 are
 * recorded in `intake_documents` with status "unverified". File contents are not copied into the
 * database, and a document is never a source of published facts by itself.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "../lib/load-env";

loadEnv();

const TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".vtt": "text/vtt",
  ".srt": "application/x-subrip",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
};
const MAX_BYTES = 2 * 1024 * 1024 * 1024;

/** The SHA-256 of a file, read as a stream. */
function sha256Of(full: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const h = crypto.createHash("sha256");
    fs.createReadStream(full)
      .on("data", (c) => h.update(c))
      .on("end", () => resolve(h.digest("hex")))
      .on("error", reject);
  });
}

async function main() {
  const dir = process.env.INTAKE_DIR?.trim();
  const label = (process.env.INTAKE_LABEL?.trim() || "intake").slice(0, 80);
  const dryRun = process.argv.includes("--dry-run");
  if (!dir) {
    console.error("Set INTAKE_DIR to the approved folder to import. Nothing is read by default.");
    process.exit(2);
  }
  const stat = fs.statSync(dir, { throwIfNoEntry: false });
  if (!stat?.isDirectory()) {
    console.error(`INTAKE_DIR is not a folder: ${dir}`);
    process.exit(2);
  }
  const { getDb, getPool } = await import("@/lib/db/client");
  const { intakeDocuments } = await import("@/db/schema");
  const db = getDb();
  let added = 0;
  let known = 0;
  let skipped = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || entry.name.startsWith(".")) {
        skipped++;
        continue;
      }
      const full = path.join(dir, entry.name);
      const size = fs.statSync(full).size;
      const type = TYPES[path.extname(entry.name).toLowerCase()];
      if (!type || size > MAX_BYTES) {
        console.info(`  skip ${entry.name} (${type ? "too large" : "unsupported type"})`);
        skipped++;
        continue;
      }
      const sha256 = await sha256Of(full);
      if (dryRun) {
        console.info(`  would register ${entry.name} (${size} bytes, ${sha256.slice(0, 12)}…)`);
        added++;
        continue;
      }
      const res = await db
        .insert(intakeDocuments)
        .values({
          fileName: entry.name.slice(0, 255),
          sha256,
          sizeBytes: Math.min(size, 2_147_483_647),
          contentType: type,
          intakeLabel: label,
        })
        .onConflictDoNothing({ target: intakeDocuments.sha256 })
        .returning({ id: intakeDocuments.id });
      if (res.length) {
        added++;
        console.info(`  registered ${entry.name}`);
      } else known++;
    }
    console.info(
      `${dryRun ? "Dry run: " : ""}${added} new, ${known} already registered, ${skipped} skipped (label "${label}").`,
    );
  } finally {
    await getPool().end();
  }
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
