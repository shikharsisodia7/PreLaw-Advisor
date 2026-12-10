/**
 * Correct a verified program's link after the link check found it broken (HTTP 404/410).
 *
 *   npx tsx scripts/admin/fix-program-links.ts <fixes.json> --reviewer "Name (role)" [--dry-run]
 *
 * fixes.json: [{ "programId": "...", "url": "https://new.page/" | null, "note": "why" }]
 *
 * With a new URL, the page is fetched on the school's own site (robots.txt respected), must
 * answer 200 and mention the program's name, and is stored as the snapshot that evidences the
 * change. With `url: null` the dead link is removed and the program keeps its existing evidence
 * and source page. Either way the change goes through the review queue (candidate change,
 * approval in the reviewer's name, record revision), so it is audited like any other edit.
 */
import fs from "node:fs";
import { loadEnv } from "../lib/load-env";

loadEnv();

type Fix = { programId: string; url: string | null; note: string };

/** Whether the page mentions every longer word of the program's name. */
function mentionsName(html: string, name: string): boolean {
  const words = name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3);
  const text = html.toLowerCase();
  return words.every((w) => text.includes(w));
}

async function main() {
  const file = process.argv[2];
  const reviewer = process.argv[process.argv.indexOf("--reviewer") + 1];
  const dryRun = process.argv.includes("--dry-run");
  if (!file || !process.argv.includes("--reviewer") || !reviewer) {
    console.error('Usage: fix-program-links.ts <fixes.json> --reviewer "Name (role)" [--dry-run]');
    process.exit(2);
  }
  const fixes = JSON.parse(fs.readFileSync(file, "utf8")) as Fix[]; // NOSONAR: local CLI; the path is the operator's own argument
  const { getDb, getPool } = await import("@/lib/db/client");
  const { candidateChanges, lawSchools, programs } = await import("@/db/schema");
  const { and, eq, sql } = await import("drizzle-orm");
  const { politeFetch } = await import("@/ingest/http");
  const { ensureDataSource, finishRun, saveSnapshot, startRun } = await import("@/ingest/store");
  const { SOURCES } = await import("@/ingest/sources");
  const { approveCandidate } = await import("@/server/review-core");
  const { withinSchoolSite } = await import("@/ingest/programs/extract");
  const db = getDb();
  const ctx = await startRun(db, "programs", { argv: ["fix-program-links"], file }, { dryRun });
  const src = await ensureDataSource(db, SOURCES.schoolPrograms);
  const tally = { fixed: 0, cleared: 0, refused: 0 };
  const who = { userId: null, label: reviewer };
  type Program = typeof programs.$inferSelect;

  /**
   * Fetch a replacement page and store it as a snapshot. Null (after printing why) when it is
   * off the school's site, does not answer, or does not mention the program.
   */
  async function checkNewPage(p: Program, url: string) {
    // The school's own site, as recorded on the school, decides what counts as on-site.
    const [school] = await db
      .select({ website: lawSchools.websiteUrl })
      .from(lawSchools)
      .where(eq(lawSchools.id, p.lawSchoolId))
      .limit(1);
    const site = school?.website ?? p.sourceUrl ?? "";
    if (site && !withinSchoolSite(url, site)) {
      console.error(`${p.name}: ${url} is not on the school's site (${site})`);
      return null;
    }
    const res = await politeFetch(url, { respectRobots: true, accept: /html/i, retries: 1 });
    if (!res.ok) {
      console.error(`${p.name}: ${url} ${res.message}`);
      return null;
    }
    if (!mentionsName(res.body.toString("utf8"), p.name)) {
      console.error(`${p.name}: ${url} does not mention the program's name`);
      return null;
    }
    const snapshotId = await saveSnapshot(ctx, {
      dataSourceId: src,
      fetched: res,
      title: `${p.name} (program page)`,
      lawSchoolId: p.lawSchoolId,
      parserVersion: "program-link-fix-v1",
    });
    return { snapshotId };
  }

  /** Supersede the program's pending link candidates, then propose and approve the new link. */
  async function recordChange(p: Program, f: Fix, snapshotId: string | null) {
    // Only this program's own pending link candidates are superseded.
    await db
      .update(candidateChanges)
      .set({ status: "superseded" })
      .where(
        and(
          eq(candidateChanges.entityTable, "programs"),
          eq(candidateChanges.field, "url"),
          eq(candidateChanges.status, "pending"),
          sql`${candidateChanges.entityKey}->>'id' = ${p.id}`,
        ),
      );
    const [cc] = await db
      .insert(candidateChanges)
      .values({
        runId: ctx.runId,
        lawSchoolId: p.lawSchoolId,
        entityTable: "programs",
        entityKey: { id: p.id },
        field: "url",
        oldValue: p.url,
        newValue: f.url,
        snapshotId,
        evidenceExcerpt: f.note.slice(0, 1000),
        validationPassed: true,
        status: "pending",
      })
      .returning({ id: candidateChanges.id });
    const r = await approveCandidate(db, cc!.id, f.note, who);
    if (!r.ok) {
      console.error(`${p.name}: ${JSON.stringify(r)}`);
      tally.refused++;
    } else if (f.url) tally.fixed++;
    else tally.cleared++;
  }

  try {
    for (const f of fixes) {
      const [p] = await db.select().from(programs).where(eq(programs.id, f.programId)).limit(1);
      if (!p) {
        console.error(`${f.programId}: no such program`);
        tally.refused++;
        continue;
      }
      let snapshotId = p.snapshotId;
      if (f.url) {
        const checked = await checkNewPage(p, f.url);
        if (!checked) {
          tally.refused++;
          continue;
        }
        snapshotId = checked.snapshotId ?? snapshotId;
      }
      if (dryRun) {
        console.info(`would set ${p.name}: ${p.url} -> ${f.url}`);
        continue;
      }
      await recordChange(p, f, snapshotId);
    }
  } finally {
    await finishRun(ctx, tally);
    console.info(JSON.stringify(tally));
    await getPool().end();
  }
}

try {
  await main();
} catch (e) {
  console.error(e);
  process.exit(1);
}
