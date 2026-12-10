/**
 * Review queue from the command line, using exactly the same approve/reject logic as the
 * admin console (src/server/review-core.ts). Every decision needs a note and is written to
 * the audit log with the reviewer's name.
 *
 *   npm run admin:review -- list [--table <entity_table>] [--out file.jsonl]
 *   npm run admin:review -- apply decisions.json --reviewer "Name (role)" [--dry-run]
 *
 * decisions.json: [{ "id": "<candidate uuid>", "decision": "approve" | "reject", "note": "…" }]
 *
 * Use PRELAW_ENV_FILE to target another database (e.g. PRELAW_ENV_FILE=.env.neon-prod).
 */
import fs from "node:fs";
import { loadEnv } from "../lib/load-env";

loadEnv();

type Decision = { id: string; decision: "approve" | "reject"; note: string };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

type Db = ReturnType<(typeof import("@/lib/db/client"))["getDb"]>;
type Sql = (typeof import("drizzle-orm"))["sql"];

/** Print or write the pending queue. */
async function listPending(db: Db, sql: Sql) {
  const table = arg("--table");
  const rows = await db.execute<Record<string, unknown>>(sql`
        select c.id, c.entity_table, c.field, s.slug, cy.label as cycle, c.entity_key, c.old_value,
               c.new_value, c.validation_errors, c.evidence_excerpt, c.confidence, sn.url as source_url
        from candidate_changes c
        left join law_schools s on s.id = c.law_school_id
        left join admissions_cycles cy on cy.id::text = c.entity_key->>'cycleId'
        left join source_snapshots sn on sn.id = c.snapshot_id
        where c.status = 'pending' ${table ? sql`and c.entity_table = ${table}` : sql``}
        order by c.entity_table, s.slug, c.created_at`);
  const lines = rows.rows.map((r) => JSON.stringify(r));
  const out = arg("--out");
  if (out) fs.writeFileSync(out, lines.join("\n") + "\n");
  else console.log(lines.join("\n"));
  console.error(`${rows.rows.length} pending item(s)`);
}

/** Read and check the decisions file; exits with usage when arguments are missing. */
function readDecisions(): { decisions: Decision[]; reviewer: string; dryRun: boolean } {
  const file = process.argv[3];
  const reviewer = arg("--reviewer");
  const dryRun = process.argv.includes("--dry-run");
  if (!file || !reviewer) {
    console.error('Usage: npm run admin:review -- apply decisions.json --reviewer "Name (role)"');
    process.exit(2);
  }
  const decisions = JSON.parse(fs.readFileSync(file, "utf8")) as Decision[];
  for (const d of decisions) {
    if (!d.id || !["approve", "reject"].includes(d.decision) || !d.note?.trim()) {
      throw new Error(
        `Invalid decision (id, decision and note are required): ${JSON.stringify(d)}`,
      );
    }
  }
  return { decisions, reviewer, dryRun };
}

/** Apply the decisions with the admin console's own approve/reject logic. */
async function applyDecisions(db: Db) {
  const { decisions, reviewer, dryRun } = readDecisions();
  const { approveCandidate, rejectCandidate } = await import("@/server/review-core");
  const who = { userId: null, label: reviewer };
  const tally = { approved: 0, rejected: 0, failed: 0 };
  for (const d of decisions) {
    if (dryRun) {
      console.log(`[dry-run] ${d.decision} ${d.id}: ${d.note}`);
      continue;
    }
    const res =
      d.decision === "approve"
        ? await approveCandidate(db, d.id, d.note, who)
        : await rejectCandidate(db, d.id, d.note, who);
    if (res.ok) tally[d.decision === "approve" ? "approved" : "rejected"]++;
    else {
      tally.failed++;
      console.error(`✖ ${d.decision} ${d.id}: ${res.error}`);
    }
  }
  console.log(JSON.stringify(tally));
}

async function main() {
  const cmd = process.argv[2];
  const { getDb, getPool } = await import("@/lib/db/client");
  const { sql } = await import("drizzle-orm");
  const db = getDb();
  try {
    if (cmd === "list") {
      await listPending(db, sql);
      return;
    }
    if (cmd === "apply") {
      await applyDecisions(db);
      return;
    }
    console.error("Usage: npm run admin:review -- list|apply …");
    process.exit(2);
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
