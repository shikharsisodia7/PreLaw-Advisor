/**
 * Replay a portable decisions file (see review-replay.ts) on the database the process is
 * connected to. Every approval and rejection goes through review-core, the code the admin
 * console uses, so it is audited in the reviewer's name.
 *
 * For each decision:
 *  1. A pending candidate with the same table, natural key and field is decided, provided
 *     its proposed value is the one the reviewer decided on.
 *  2. If the published record already holds the approved value, nothing is done.
 *  3. If nothing is pending and the decision approves, the source page is read again
 *     (robots.txt respected). The value is proposed and approved only when every passage the
 *     reviewer cited is still printed on that page. An area-of-law link is proposed from its
 *     verified program on the target, as the area-links job would.
 *  4. A rejection with nothing pending needs no action: a rejected value was never published.
 *
 * Coverage states are written only where the target has no verified value for the dimension.
 */
import { sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Database } from "@/lib/db/client";
import { approveCandidate, rejectCandidate, type Reviewer } from "@/server/review-core";
import { ENTITY_TABLES } from "@/server/entity-registry";
import {
  evidenceOnPage,
  refLabel,
  refsIn,
  replayOrder,
  resolveFields,
  type DecisionsFile,
  type PortableDecision,
  type PortableRef,
  type PortableState,
} from "@/server/review-replay";
import type { CoverageState } from "@/db/schema";

export type ReplayOutcome =
  | "approved"
  | "rejected"
  | "proposed_and_approved"
  | "already_published"
  | "nothing_pending"
  | "value_differs"
  | "missing_reference"
  | "evidence_not_found"
  | "source_unreadable"
  | "failed"
  | "would_apply";

export type ReplayReport = {
  tally: Record<string, number>;
  lines: { outcome: ReplayOutcome; table: string; label: string; detail?: string }[];
  states: { applied: number; skipped: number };
};

type Ctx = {
  db: Database;
  reviewer: Reviewer;
  dryRun: boolean;
  /** Re-read source pages to propose values that are not pending on the target. */
  refetch: boolean;
  cache: Map<string, string | null>;
  run: import("@/ingest/store").RunContext | null;
};

async function resolveRef(ctx: Ctx, r: PortableRef): Promise<string | null> {
  const k = JSON.stringify(r);
  if (ctx.cache.has(k)) return ctx.cache.get(k)!;
  let rows: { id: string }[] = [];
  if ("$school" in r)
    rows = (
      await ctx.db.execute<{ id: string }>(
        sql`select id from law_schools where slug = ${r.$school}`,
      )
    ).rows;
  else if ("$cycle" in r)
    rows = (
      await ctx.db.execute<{ id: string }>(
        sql`select id from admissions_cycles where label = ${r.$cycle}`,
      )
    ).rows;
  else if ("$area" in r)
    rows = (
      await ctx.db.execute<{ id: string }>(
        sql`select id from practice_areas where slug = ${r.$area}`,
      )
    ).rows;
  else {
    const [school, kind, name] = r.$program;
    rows = (
      await ctx.db.execute<{ id: string }>(sql`
        select p.id from programs p join law_schools s on s.id = p.law_school_id
        where s.slug = ${school} and p.kind = ${kind} and p.name = ${name}`)
    ).rows;
  }
  const id = rows[0]?.id ?? null;
  // A program may be published later in the same replay, so only hits are remembered.
  if (id) ctx.cache.set(k, id);
  return id;
}

async function resolveAll(ctx: Ctx, obj: Record<string, unknown>) {
  const ids = new Map<string, string | null>();
  for (const r of refsIn(obj)) ids.set(JSON.stringify(r), await resolveRef(ctx, r));
  return resolveFields(obj, (r) => ids.get(JSON.stringify(r)) ?? null);
}

function decisionLabel(d: PortableDecision): string {
  const parts = Object.entries(d.key).map(([k, v]) => {
    const [ref] = refsIn(v);
    return ref && ref === v ? refLabel(ref) : `${k}=${String(v)}`;
  });
  return `${parts.join(", ")} · ${d.field}`;
}

/** The pending candidate for this record and field, if any. */
async function pendingFor(ctx: Ctx, table: string, key: Record<string, unknown>, field: string) {
  // Candidates store the row id in entity_key next to the natural key. Most resolved keys are
  // natural keys without an id; a school's own fields are keyed by the id itself, so when the
  // key carries one it must match too.
  const k = JSON.stringify(key);
  const rows = await ctx.db.execute<{ id: string; new_value: unknown }>(sql`
    select id, new_value from candidate_changes
    where entity_table = ${table} and field = ${field} and status = 'pending'
      and (entity_key - 'id') = (${k}::jsonb - 'id')
      and (not (${k}::jsonb ? 'id') or entity_key ->> 'id' = ${k}::jsonb ->> 'id')
    order by created_at desc limit 1`);
  return rows.rows[0] ?? null;
}

/** Whether two JSON values are equal once both are normalised by Postgres. */
async function sameJson(ctx: Ctx, a: unknown, b: unknown): Promise<boolean> {
  const r = await ctx.db.execute<{ eq: boolean }>(
    sql`select ${JSON.stringify(a ?? null)}::jsonb = ${JSON.stringify(b ?? null)}::jsonb as eq`,
  );
  return !!r.rows[0]?.eq;
}

/** The published row for a natural key, as a JSON object with TS field names. */
async function publishedRow(
  ctx: Ctx,
  table: PgTable,
  key: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const { and, eq, isNull, getTableColumns } = await import("drizzle-orm");
  const cols = getTableColumns(table);
  const where = and(
    ...Object.entries(key).map(([k, v]) =>
      v === null ? isNull(cols[k]!) : eq(cols[k]!, v as never),
    ),
  );
  const rows = (await ctx.db.select().from(table).where(where).limit(1)) as Record<
    string,
    unknown
  >[];
  return rows[0] ?? null;
}

async function alreadyPublished(
  ctx: Ctx,
  d: PortableDecision,
  key: Record<string, unknown>,
  newValue: unknown,
): Promise<boolean> {
  const reg = ENTITY_TABLES[d.table];
  if (!reg) return false;
  const row = await publishedRow(ctx, reg.table, key);
  if (!row) return false;
  if (reg.provenance && row.verificationStatus !== "verified") return false;
  const { valuesEqual } = await import("@/ingest/store");
  if (d.field !== "__record__") return valuesEqual(row[d.field], newValue);
  const nv = (newValue ?? {}) as Record<string, unknown>;
  return Object.entries(nv)
    .filter(([k]) => k !== "_children" && k !== "notes")
    .every(([k, v]) => valuesEqual(row[k], v));
}

async function ensureRun(ctx: Ctx) {
  if (ctx.run) return ctx.run;
  const { startRun } = await import("@/ingest/store");
  ctx.run = await startRun(ctx.db, "admissions", { reviewReplay: true }, { log: () => undefined });
  return ctx.run;
}

/** Read the page again and save it as a snapshot when the cited passages are still printed. */
async function rereadSource(
  ctx: Ctx,
  d: PortableDecision,
  lawSchoolId: string | null,
): Promise<{ snapshotId: string | null } | { fail: ReplayOutcome; detail: string }> {
  const url =
    ((d.newValue as Record<string, unknown> | null)?.sourceUrl as string | undefined) ??
    d.sourceUrl;
  if (!url) return { fail: "source_unreadable", detail: "no source address recorded" };
  const { politeFetch } = await import("@/ingest/http");
  const res = await politeFetch(url, {
    accept: /html/i,
    respectRobots: true,
    minHostIntervalMs: 1500,
    retries: 1,
    timeoutMs: 30_000,
    maxBytes: 4_000_000,
  });
  if (!res.ok)
    return { fail: "source_unreadable", detail: `${res.code} ${res.status ?? ""} ${url}` };
  const html = res.body.toString("utf8");
  if (d.table !== "law_schools") {
    const { htmlToText } = await import("@/ingest/admissions/extract");
    if (!evidenceOnPage(d.evidence, htmlToText(html)))
      return { fail: "evidence_not_found", detail: `cited text is no longer on ${url}` };
  } else {
    // An admissions email must still be on the page; an aid page must still be one.
    const { contactStillOnPage } = await import("@/ingest/admissions/contacts");
    if (!contactStillOnPage(d.field, d.newValue, html, res.finalUrl))
      return { fail: "evidence_not_found", detail: `the reviewed value is no longer on ${url}` };
  }
  if (ctx.dryRun) return { snapshotId: null };
  const run = await ensureRun(ctx);
  const { ensureDataSource, saveSnapshot } = await import("@/ingest/store");
  const { SOURCES } = await import("@/ingest/sources");
  const src = await ensureDataSource(
    ctx.db,
    d.table === "programs" ? SOURCES.schoolPrograms : SOURCES.schoolWebsite,
  );
  const snapshotId = await saveSnapshot(run, {
    dataSourceId: src,
    fetched: res,
    title: `Re-read for a replayed review decision`,
    lawSchoolId,
    parserVersion: "review-replay-v1",
  });
  return { snapshotId };
}

/** The snapshot an area-of-law link cites: its program's, on the target. */
async function programSnapshot(ctx: Ctx, programId: string): Promise<string | null | undefined> {
  const r = await ctx.db.execute<{ snapshot_id: string | null; verification_status: string }>(
    sql`select snapshot_id, verification_status from programs where id = ${programId}`,
  );
  const row = r.rows[0];
  if (row?.verification_status !== "verified") return undefined;
  return row.snapshot_id;
}

type Outcome = { outcome: ReplayOutcome; detail?: string };

/** The school a decision belongs to, from its key, its values or (for a school) its own id. */
function lawSchoolOf(
  d: PortableDecision,
  key: Record<string, unknown>,
  values: Record<string, unknown>,
): string | null {
  return (
    (key.lawSchoolId as string | undefined) ??
    (values.lawSchoolId as string | undefined) ??
    (d.table === "law_schools" ? (key.id as string) : null)
  );
}

/**
 * The snapshot a replayed value cites: a program link cites its verified program's snapshot;
 * anything else re-reads the source on the target. An outcome instead when neither is possible.
 */
async function replaySnapshot(
  ctx: Ctx,
  d: PortableDecision,
  key: Record<string, unknown>,
  lawSchoolId: string | null,
): Promise<{ snapshotId: string | null } | Outcome> {
  if (d.table === "program_practice_area_links") {
    const snap = await programSnapshot(ctx, String(key.programId));
    if (snap === undefined) return { outcome: "missing_reference", detail: "program not verified" };
    return { snapshotId: snap };
  }
  if (!ctx.refetch) return { outcome: "nothing_pending", detail: "re-reading disabled" };
  const got = await rereadSource(ctx, d, lawSchoolId);
  if ("fail" in got) return { outcome: got.fail, detail: got.detail };
  return { snapshotId: got.snapshotId };
}

/** Propose the value as a review candidate on the target, then approve it. */
async function proposeAndApprove(
  ctx: Ctx,
  d: PortableDecision,
  key: Record<string, unknown>,
  values: Record<string, unknown>,
  newValue: unknown,
): Promise<{ outcome: ReplayOutcome; detail?: string }> {
  const reg = ENTITY_TABLES[d.table];
  if (!reg) return { outcome: "failed", detail: `unknown table ${d.table}` };
  const lawSchoolId = lawSchoolOf(d, key, values);
  const snap = await replaySnapshot(ctx, d, key, lawSchoolId);
  if ("outcome" in snap) return snap;
  const { snapshotId } = snap;
  if (d.field !== "__record__" && !(await publishedRow(ctx, reg.table, key)))
    return { outcome: "failed", detail: "the record this field belongs to is not on the target" };
  if (ctx.dryRun) return { outcome: "would_apply", detail: "would propose and approve" };
  const run = await ensureRun(ctx);
  const { applyRecord, flush } = await import("@/ingest/store");
  const { _children: _drop, ...plain } = values;
  await applyRecord(run, {
    table: reg.table,
    tableName: d.table,
    key,
    values: d.field === "__record__" ? plain : { [d.field]: newValue },
    lawSchoolId,
    snapshotId,
    provenance: reg.provenance,
    parserVersion: "review-replay-v1",
    confidence: d.confidence,
    evidence: d.evidence,
    checks: [
      {
        rule: "replayed_review_decision",
        passed: false,
        message: "A delegated reviewer's decision replayed after re-reading the source",
      },
    ],
  });
  await flush(run);
  const pending = await pendingFor(ctx, d.table, key, d.field);
  if (!pending) return { outcome: "failed", detail: "no candidate was created" };
  const res = await approveCandidate(ctx.db, pending.id, d.note, ctx.reviewer);
  return res.ok ? { outcome: "proposed_and_approved" } : { outcome: "failed", detail: res.error };
}

/** Approve or reject the pending candidate, when it holds the value that was reviewed. */
async function decidePending(
  ctx: Ctx,
  d: PortableDecision,
  pending: { id: string; new_value: unknown },
  newValue: unknown,
): Promise<Outcome> {
  if (!(await sameJson(ctx, pending.new_value, newValue)))
    return { outcome: "value_differs", detail: "the pending value is not the one reviewed" };
  if (ctx.dryRun) return { outcome: "would_apply", detail: `would ${d.decision} ${pending.id}` };
  const res =
    d.decision === "approve"
      ? await approveCandidate(ctx.db, pending.id, d.note, ctx.reviewer)
      : await rejectCandidate(ctx.db, pending.id, d.note, ctx.reviewer);
  if (!res.ok) return { outcome: "failed", detail: res.error };
  return { outcome: d.decision === "approve" ? "approved" : "rejected" };
}

async function replayOne(
  ctx: Ctx,
  d: PortableDecision,
): Promise<{ outcome: ReplayOutcome; detail?: string }> {
  const key = await resolveAll(ctx, d.key);
  const isObj = d.newValue && typeof d.newValue === "object" && !Array.isArray(d.newValue);
  const nv = isObj
    ? await resolveAll(ctx, d.newValue as Record<string, unknown>)
    : { value: { __value: d.newValue }, missing: [] };
  const missing = [...key.missing, ...nv.missing];
  if (missing.length) return { outcome: "missing_reference", detail: missing.join("; ") };
  const newValue = isObj ? nv.value : d.newValue;

  const pending = await pendingFor(ctx, d.table, key.value, d.field);
  if (pending) return decidePending(ctx, d, pending, newValue);
  if (d.decision === "reject") return { outcome: "nothing_pending" };
  if (await alreadyPublished(ctx, d, key.value, newValue)) return { outcome: "already_published" };
  return proposeAndApprove(ctx, d, key.value, nv.value, newValue);
}

/** Write one coverage state unless the target already has a verified value. */
async function replayState(ctx: Ctx, s: PortableState): Promise<boolean> {
  const school = await resolveRef(ctx, { $school: s.school });
  const cycleId = s.cycle ? await resolveRef(ctx, { $cycle: s.cycle }) : null;
  if (!school || (s.cycle && !cycleId)) return false;
  const current = await ctx.db.execute<{ state: string }>(sql`
    select state from school_coverage_states
    where law_school_id = ${school} and dimension = ${s.dimension}
      and coalesce(cycle_id, '00000000-0000-0000-0000-000000000000'::uuid)
        = coalesce(${cycleId}::uuid, '00000000-0000-0000-0000-000000000000'::uuid)`);
  if (current.rows[0]?.state === "verified_present" && s.state !== "verified_present") return false;
  if (ctx.dryRun) return true;
  const { setCoverageStateDb } = await import("@/ingest/coverage-states");
  return setCoverageStateDb(ctx.db, {
    lawSchoolId: school,
    cycleId,
    dimension: s.dimension as "essays",
    state: s.state as CoverageState,
    reason: s.reason,
    sourceUrl: s.sourceUrl,
    determinedBy: ctx.reviewer.label,
  });
}

export async function replayDecisions(
  db: Database,
  file: DecisionsFile,
  opts: { reviewer: string; dryRun?: boolean; refetch?: boolean },
): Promise<ReplayReport> {
  if (file.version !== 1) throw new Error(`Unsupported decisions file version ${file.version}`);
  const ctx: Ctx = {
    db,
    reviewer: { userId: null, label: opts.reviewer },
    dryRun: !!opts.dryRun,
    refetch: opts.refetch ?? true,
    cache: new Map(),
    run: null,
  };
  const report: ReplayReport = { tally: {}, lines: [], states: { applied: 0, skipped: 0 } };
  for (const d of replayOrder(file.decisions)) {
    let r: { outcome: ReplayOutcome; detail?: string };
    try {
      r = await replayOne(ctx, d);
    } catch (err) {
      r = { outcome: "failed", detail: err instanceof Error ? err.message : String(err) };
    }
    report.tally[r.outcome] = (report.tally[r.outcome] ?? 0) + 1;
    report.lines.push({
      outcome: r.outcome,
      table: d.table,
      label: decisionLabel(d),
      detail: r.detail,
    });
  }
  for (const s of file.states) {
    if (await replayState(ctx, s)) report.states.applied++;
    else report.states.skipped++;
  }
  if (ctx.run) {
    const { finishRun } = await import("@/ingest/store");
    await finishRun(ctx.run, { reviewReplay: report.tally });
  }
  return report;
}
