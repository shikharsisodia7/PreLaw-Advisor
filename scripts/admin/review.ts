/**
 * Review queue from the command line, using exactly the same approve/reject logic as the
 * admin console (src/server/review-core.ts). Every decision needs a note and is written to
 * the audit log with the reviewer's name.
 *
 *   npm run admin:review -- list [--table <entity_table>] [--out file.jsonl]
 *   npm run admin:review -- apply decisions.json --reviewer "Name (role)" [--dry-run]
 *   npm run admin:review -- export --reviewer "Name (role)" --since 2026-12-12 --out portable.json
 *   npm run admin:review -- replay portable.json --reviewer "Name (role)" [--dry-run] [--no-refetch]
 *
 * decisions.json: [{ "id": "<candidate uuid>", "decision": "approve" | "reject", "note": "…" }]
 *
 * `export` writes the decisions a reviewer made since a date, and the coverage states they
 * recorded, with records named by natural identifiers instead of database ids. `replay`
 * applies such a file to another database (see src/server/review-replay-apply.ts): pending
 * candidates are matched by table, key and field; a value that is not pending is proposed
 * again only after its source page has been re-read and the cited text found on it.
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

/** Write the reviewer's decisions since a date as a portable file. */
async function exportPortable(db: Db) {
  const reviewer = arg("--reviewer");
  const since = arg("--since");
  const out = arg("--out");
  if (!reviewer || !since || !out) {
    console.error(
      'Usage: npm run admin:review -- export --reviewer "Name (role)" --since <date> --out file.json',
    );
    process.exit(2);
  }
  const { exportDecisions } = await import("@/server/review-replay");
  const file = await exportDecisions(db, { reviewer, since });
  fs.writeFileSync(out, JSON.stringify(file, null, 2) + "\n");
  console.log(`${file.decisions.length} decision(s), ${file.states.length} state(s) → ${out}`);
}

/** Apply a portable decisions file to this database. */
async function replayPortable(db: Db) {
  const file = process.argv[3];
  const reviewer = arg("--reviewer");
  if (!file || !reviewer) {
    console.error('Usage: npm run admin:review -- replay file.json --reviewer "Name (role)"');
    process.exit(2);
  }
  const { replayDecisions } = await import("@/server/review-replay-apply");
  const report = await replayDecisions(db, JSON.parse(fs.readFileSync(file, "utf8")), {
    reviewer,
    dryRun: process.argv.includes("--dry-run"),
    refetch: !process.argv.includes("--no-refetch"),
  });
  for (const l of report.lines) {
    if (["approved", "rejected", "already_published", "nothing_pending"].includes(l.outcome))
      continue;
    const detail = l.detail ? `\t${l.detail}` : "";
    console.log(`${l.outcome}\t${l.table}\t${l.label}${detail}`);
  }
  console.log(JSON.stringify({ decisions: report.tally, states: report.states }));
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
    if (cmd === "export") {
      await exportPortable(db);
      return;
    }
    if (cmd === "replay") {
      await replayPortable(db);
      return;
    }
    console.error("Usage: npm run admin:review -- list|apply|export|replay …");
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
