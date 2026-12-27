import { and, desc, eq, getTableColumns, isNull, sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Database } from "@/lib/db/client";
import {
  candidateChanges,
  dataSources,
  ingestionErrors,
  ingestionRuns,
  manualOverrides,
  recordRevisions,
  sourceSnapshots,
  verificationRecords,
  type DataSourceType,
  type RetrievalMethod,
} from "@/db/schema";
import type { FetchFailure, FetchSuccess } from "./http";
import { sha256Hex } from "./normalize";
import { packSnapshotBytes } from "./snapshot-bytes";
import { mayReplaceWithoutReview } from "@/lib/data-registry";
import { allPassed, failures, type CheckResult } from "./validate";
import { ordinal } from "@/lib/compare";

// ── Run context ─────────────────────────────────────────────────────────────

export type RunCounters = {
  seen: number;
  inserted: number;
  updated: number;
  unchanged: number;
  candidates: number;
  errors: number;
};

export type RunContext = {
  db: Database;
  runId: string;
  job: string;
  dryRun: boolean;
  counters: RunCounters;
  log: (msg: string) => void;
  /** Existing rows loaded in bulk, keyed by table then by natural-key JSON. */
  preloaded: Map<PgTable, Map<string, Values>>;
  /** Buffered inserts, flushed in batches (parents before children, in first-seen order). */
  buffer: Map<PgTable, Values[]>;
  /** Natural keys (JSON) of pending whole-record candidates, loaded once per table per run. */
  pendingRecordKeys?: Map<string, Set<string>>;
  /** Authority level (data_sources.authority_level) per snapshot id, cached for the run. */
  snapshotAuthority?: Map<string, number | null>;
};

type Values = Record<string, unknown>;

export type JobName =
  | "schools"
  | "aba509"
  | "employment"
  | "bar"
  | "admissions"
  | "verify"
  | "coverage"
  | "majors"
  | "practice_areas"
  | "programs"
  | "world_schools"
  | "state_bar_schools"
  | "careers"
  | "opportunities"
  | "bar_jurisdictions"
  | "interview_questions"
  | "scholarships"
  | "resources"
  | "bar_requirements";

export async function startRun(
  db: Database,
  job: JobName,
  params: Record<string, unknown>,
  opts: { dryRun?: boolean; triggeredBy?: string; log?: (m: string) => void } = {},
): Promise<RunContext> {
  const [run] = await db
    .insert(ingestionRuns)
    .values({ job, params, dryRun: !!opts.dryRun, triggeredBy: opts.triggeredBy ?? "cli" })
    .returning({ id: ingestionRuns.id });
  return {
    db,
    runId: run!.id,
    job,
    dryRun: !!opts.dryRun,
    counters: { seen: 0, inserted: 0, updated: 0, unchanged: 0, candidates: 0, errors: 0 },
    log: opts.log ?? ((m) => console.info(m)),
    preloaded: new Map(),
    buffer: new Map(),
  };
}

function bufferInsert(ctx: RunContext, table: PgTable, row: Values) {
  let rows = ctx.buffer.get(table);
  if (!rows) {
    rows = [];
    ctx.buffer.set(table, rows);
  }
  rows.push(row);
}

/**
 * Keep the review queue to one open item per (record, field). A newer run's finding
 * supersedes the older pending one; a value an administrator already rejected is not
 * re-queued. Returns false when the candidate should not be created.
 */
async function prepareCandidateSlot(
  db: Database,
  tableName: string,
  entityKey: Record<string, unknown>,
  field: string,
  newValue: unknown,
): Promise<boolean> {
  const key = JSON.stringify(entityKey);
  const value = JSON.stringify(newValue ?? null);
  const rejected = await db.execute(sql`
    select 1 from candidate_changes
    where entity_table = ${tableName} and entity_key = ${key}::jsonb and field = ${field}
      and status = 'rejected' and new_value = ${value}::jsonb
    limit 1`);
  if (rejected.rows.length) return false;
  await db.execute(sql`
    update candidate_changes set status = 'superseded'
    where entity_table = ${tableName} and entity_key = ${key}::jsonb and field = ${field}
      and status = 'pending'`);
  return true;
}

/** A record that now passes validation closes any older pending candidate for the same key. */
async function supersedeResolvedRecordCandidate(
  ctx: RunContext,
  tableName: string,
  entityKey: Record<string, unknown>,
) {
  ctx.pendingRecordKeys ??= new Map();
  let keys = ctx.pendingRecordKeys.get(tableName);
  if (!keys) {
    const rows = await ctx.db.execute<{ k: string }>(sql`
      select entity_key::text as k from candidate_changes
      where entity_table = ${tableName} and field = '__record__' and status = 'pending'`);
    keys = new Set(rows.rows.map((r) => r.k));
    ctx.pendingRecordKeys.set(tableName, keys);
  }
  if (!keys.size) return;
  const key = JSON.stringify(entityKey);
  const normalized = (await ctx.db.execute<{ k: string }>(sql`select ${key}::jsonb::text as k`))
    .rows[0]!.k;
  if (!keys.has(normalized)) return;
  await ctx.db.execute(sql`
    update candidate_changes set status = 'superseded'
    where entity_table = ${tableName} and entity_key = ${key}::jsonb
      and field = '__record__' and status = 'pending'`);
  keys.delete(normalized);
}

function causeMessage(e: { cause?: { message?: string; detail?: string } }): string | null {
  if (!e?.cause?.message) return null;
  const detail = e.cause.detail ? ` (${e.cause.detail})` : "";
  return `${e.cause.message}${detail}`;
}

/** The underlying Postgres message (drizzle wraps driver errors as "Failed query: …"). */
export function dbErrorMessage(err: unknown): string {
  const e = err as { cause?: { message?: string; detail?: string }; message?: string };
  return causeMessage(e) ?? (e?.message ?? String(err)).split("\nparams:")[0]!.slice(0, 300);
}

/**
 * Write all buffered inserts. Call before reading back rows written in this run. If a batch
 * fails, rows are retried one at a time so a single bad row is recorded as an error instead
 * of failing (or poisoning) the whole run.
 */
export async function flush(ctx: RunContext) {
  const buffer = [...ctx.buffer];
  ctx.buffer.clear();
  const failedIds = new Set<unknown>();
  for (const [table, rows] of buffer) {
    // Children of a row that failed to insert cannot be written either.
    const pending = rows.filter((r) => !["reportId", "entityId"].some((k) => failedIds.has(r[k])));
    for (let i = 0; i < pending.length; i += 500) {
      const batch = pending.slice(i, i + 500);
      try {
        await ctx.db.insert(table).values(batch as never);
      } catch {
        for (const row of batch) {
          try {
            await ctx.db.insert(table).values(row as never);
          } catch (err) {
            failedIds.add(row.id);
            await recordError(ctx, {
              stage: "write",
              code: "insert_failed",
              message: dbErrorMessage(err),
              lawSchoolId: (row.lawSchoolId as string | undefined) ?? null,
              details: {
                row: JSON.parse(
                  JSON.stringify(row, (_k, v) => (Buffer.isBuffer(v) ? "<bytes>" : v)),
                ),
              },
            });
          }
        }
      }
    }
  }
}

function keyJson(key: Values): string {
  return JSON.stringify(
    Object.keys(key)
      .sort(ordinal)
      .map((k) => [k, normalizeForCompare(key[k])]),
  );
}

/**
 * Bulk-load existing rows for `table` matching `where`, so `applyRecord` can resolve keys in
 * memory. Every key later applied for this table MUST fall inside `where`.
 */
export async function preload(
  ctx: RunContext,
  table: PgTable,
  keyFields: string[],
  where: SQL | undefined,
) {
  const rows = (await ctx.db.select().from(table).where(where)) as Values[];
  const map = new Map<string, Values>();
  for (const r of rows) map.set(keyJson(Object.fromEntries(keyFields.map((k) => [k, r[k]]))), r);
  ctx.preloaded.set(table, map);
}

export function clearPreload(ctx: RunContext, table: PgTable) {
  ctx.preloaded.delete(table);
}

function runStatus(failed: boolean, errors: number): "failed" | "partial" | "succeeded" {
  if (failed) return "failed";
  return errors > 0 ? "partial" : "succeeded";
}

export async function finishRun(
  ctx: RunContext,
  summary: Record<string, unknown> = {},
  failed = false,
) {
  if (!failed) await flush(ctx);
  const c = ctx.counters;
  const status = runStatus(failed, c.errors);
  await ctx.db
    .update(ingestionRuns)
    .set({
      status,
      finishedAt: new Date(),
      recordsSeen: c.seen,
      recordsInserted: c.inserted,
      recordsUpdated: c.updated,
      recordsUnchanged: c.unchanged,
      candidatesCreated: c.candidates,
      errorCount: c.errors,
      summary,
    })
    .where(eq(ingestionRuns.id, ctx.runId));
  return status;
}

export async function recordError(
  ctx: RunContext,
  e: {
    stage: "fetch" | "parse" | "validate" | "write" | "match";
    code: string;
    message: string;
    lawSchoolId?: string | null;
    sourceUrl?: string | null;
    httpStatus?: number | null;
    details?: Record<string, unknown>;
  },
) {
  ctx.counters.errors++;
  const where = e.sourceUrl ? ` (${e.sourceUrl})` : "";
  ctx.log(`  ! ${e.stage}/${e.code}: ${e.message}${where}`);
  await ctx.db.insert(ingestionErrors).values({
    runId: ctx.runId,
    lawSchoolId: e.lawSchoolId ?? null,
    sourceUrl: e.sourceUrl ?? null,
    stage: e.stage,
    code: e.code,
    message: e.message.slice(0, 2000),
    httpStatus: e.httpStatus ?? null,
    details: e.details ?? {},
  });
}

export function fetchFailureToError(f: FetchFailure) {
  return {
    stage: "fetch" as const,
    code: f.code,
    message: f.message,
    sourceUrl: f.url,
    httpStatus: f.status,
  };
}

// ── Sources & snapshots ─────────────────────────────────────────────────────

export type SourceDef = {
  key: string;
  organization: string;
  title: string;
  homepageUrl: string;
  description?: string;
  usageNotes?: string;
  /** Registry metadata (migration 0019). Authority 1 = official law school page … 8 = secondary. */
  sourceType?: DataSourceType;
  authorityLevel?: number;
  dataCategories?: string[];
  retrievalMethod?: RetrievalMethod;
  automatedAccess?: "allowed" | "disallowed" | "unknown";
  termsNote?: string;
  verificationFrequencyDays?: number;
};

function registryValues(def: SourceDef) {
  return {
    organization: def.organization,
    title: def.title,
    homepageUrl: def.homepageUrl,
    description: def.description ?? null,
    usageNotes: def.usageNotes ?? null,
    sourceType: def.sourceType ?? "other",
    authorityLevel: def.authorityLevel ?? 8,
    dataCategories: def.dataCategories ?? [],
    retrievalMethod: def.retrievalMethod ?? "manual",
    automatedAccess: def.automatedAccess ?? "unknown",
    termsNote: def.termsNote ?? null,
    verificationFrequencyDays: def.verificationFrequencyDays ?? null,
  };
}

export async function ensureDataSource(db: Database, def: SourceDef): Promise<string> {
  const existing = await db
    .select({ id: dataSources.id })
    .from(dataSources)
    .where(eq(dataSources.key, def.key));
  if (existing[0]) {
    await db.update(dataSources).set(registryValues(def)).where(eq(dataSources.id, existing[0].id));
    return existing[0].id;
  }
  const [row] = await db
    .insert(dataSources)
    .values({ key: def.key, ...registryValues(def) })
    .returning({ id: dataSources.id });
  return row!.id;
}

const MAX_ARCHIVED_BYTES = 5 * 1024 * 1024;

/**
 * Persist one retrieval. Raw bytes are archived once per distinct content hash; later
 * identical retrievals reference the archived copy instead of storing it again.
 */
export async function saveSnapshot(
  ctx: RunContext,
  args: {
    dataSourceId: string;
    fetched: FetchSuccess;
    title: string;
    lawSchoolId?: string | null;
    effectiveYear?: number | null;
    effectiveCycle?: string | null;
    parserVersion?: string | null;
    archive?: boolean;
  },
): Promise<string | null> {
  if (ctx.dryRun) return null;
  const hash = await sha256Hex(args.fetched.body);
  const prior = await ctx.db
    .select({ id: sourceSnapshots.id })
    .from(sourceSnapshots)
    .where(
      and(eq(sourceSnapshots.contentHash, hash), sql`${sourceSnapshots.rawContent} is not null`),
    )
    .limit(1);
  const archive =
    (args.archive ?? true) && args.fetched.body.byteLength <= MAX_ARCHIVED_BYTES && !prior[0];
  const [row] = await ctx.db
    .insert(sourceSnapshots)
    .values({
      dataSourceId: args.dataSourceId,
      lawSchoolId: args.lawSchoolId ?? null,
      url: args.fetched.finalUrl || args.fetched.url,
      title: args.title,
      retrievedAt: args.fetched.retrievedAt,
      httpStatus: args.fetched.status,
      contentType: args.fetched.contentType,
      contentHash: hash,
      byteSize: args.fetched.body.byteLength,
      effectiveYear: args.effectiveYear ?? null,
      effectiveCycle: args.effectiveCycle ?? null,
      parserVersion: args.parserVersion ?? null,
      rawContent: archive ? packSnapshotBytes(args.fetched.body, args.fetched.contentType) : null,
      rawReference: prior[0] ? `snapshot:${prior[0].id}` : null,
    })
    .returning({ id: sourceSnapshots.id });
  return row!.id;
}

/**
 * Hosted-database retention for raw snapshot bytes. This is the rule
 * `scripts/db/sync-public-data.sh` applies when it copies data to production, applied to rows a
 * scheduled job wrote there directly:
 *
 * - binary files (PDF, XLSX) are not kept;
 * - a crawled page keeps its bytes only while a row that is published or awaiting review cites
 *   it (or cites a snapshot that points at it).
 *
 * URL, hash, size and retrieval time always stay, so the evidence can be fetched again. Only
 * snapshots created at or after `since` are touched, and the scheduled workflows never run two
 * jobs at once, so nothing another run is still about to cite is trimmed. A repeat retrieval
 * stores no bytes of its own and points at the first copy, so citations are read from every
 * snapshot in the window, not only the ones that hold bytes.
 */
export async function trimSnapshotArchive(db: Database, since: Date): Promise<number> {
  const tables = await db.execute<{ table_name: string }>(sql`
    select c.table_name from information_schema.columns c
    join pg_tables t on t.schemaname = c.table_schema and t.tablename = c.table_name
    where c.table_schema = 'public' and c.column_name = 'snapshot_id'
      and c.table_name not in ('source_snapshots', 'ingestion_errors', 'school_coverage_states')
    order by c.table_name`);
  const citing = tables.rows.map(({ table_name }) =>
    table_name === "candidate_changes"
      ? sql`select snapshot_id as id from candidate_changes
              where status in ('pending', 'approved') and snapshot_id in (select id from run_window)`
      : sql`select snapshot_id as id from ${sql.identifier(table_name)}
              where snapshot_id in (select id from run_window)`,
  );
  const cited = citing.length
    ? sql.join(citing, sql` union `)
    : sql`select null::uuid as id where false`;
  const res = await db.execute<{ id: string }>(sql`
    with run_window as (
      select id from source_snapshots where created_at >= ${since}
    ),
    recent as (
      select id from source_snapshots where created_at >= ${since} and raw_content is not null
    ),
    cited as (${cited}),
    keep as (
      select id from cited
      union
      select substr(r.raw_reference, 10)::uuid from source_snapshots r
      join cited c on c.id = r.id
      where r.raw_reference ~ '^snapshot:[0-9a-f-]{36}$'
    )
    update source_snapshots s set raw_content = null
    from recent
    where s.id = recent.id
      and (s.content_type is null or s.content_type !~* 'html|text|json'
           or s.id not in (select id from keep where id is not null))
    returning s.id`);
  return res.rows.length;
}

// ── Change-detecting upsert ─────────────────────────────────────────────────

function normalizeForCompare(v: unknown): unknown {
  if (v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v)) return Math.round(Number(v) * 1e6) / 1e6;
  return v;
}

export function valuesEqual(a: unknown, b: unknown): boolean {
  const x = normalizeForCompare(a);
  const y = normalizeForCompare(b);
  if (x === y) return true;
  return JSON.stringify(x) === JSON.stringify(y);
}

export type ApplyArgs = {
  table: PgTable;
  tableName: string;
  /** Natural key (TS field names → values) identifying the row, e.g. school + year + cohort. */
  key: Values;
  values: Values;
  lawSchoolId: string | null;
  snapshotId: string | null;
  parserVersion?: string;
  checks?: CheckResult[];
  /** False for child tables without provenance columns. */
  provenance?: boolean;
  /** Confidence recorded on candidate changes (1 for structured official datasets). */
  confidence?: number;
  /** Verbatim source text supporting the value (crawled pages). */
  evidence?: string | null;
  /**
   * Child rows (e.g. per-jurisdiction bar results) kept with a pending parent candidate so an
   * approval can create them together.
   */
  children?: { table: string; foreignKey: string; rows: Values[] };
};

export type ApplyResult = {
  id: string | null;
  action: "inserted" | "updated" | "unchanged" | "pending";
};

function whereKey(table: PgTable, key: Values): SQL {
  const cols = getTableColumns(table);
  const parts = Object.entries(key).map(([k, v]) => {
    const col = cols[k];
    if (!col) throw new Error(`Unknown key column ${k}`);
    return v === null ? isNull(col) : eq(col, v as never);
  });
  return and(...parts)!;
}

async function activeOverrideFields(
  db: Database,
  tableName: string,
  entityId: string,
): Promise<Set<string>> {
  const rows = await db
    .select({ field: manualOverrides.field })
    .from(manualOverrides)
    .where(
      and(
        eq(manualOverrides.entityTable, tableName),
        eq(manualOverrides.entityId, entityId),
        isNull(manualOverrides.revokedAt),
        eq(manualOverrides.allowAutoReplace, false),
      ),
    );
  return new Set(rows.map((r) => r.field));
}

/**
 * Insert or update one canonical record with change detection, validation gating,
 * override protection, candidate changes and revision history.
 */
/** Authority level of the source behind a snapshot (null when unknown). Cached per run. */
async function snapshotAuthority(ctx: RunContext, snapshotId: string): Promise<number | null> {
  ctx.snapshotAuthority ??= new Map();
  if (ctx.snapshotAuthority.has(snapshotId)) return ctx.snapshotAuthority.get(snapshotId)!;
  const rows = await ctx.db
    .select({ level: dataSources.authorityLevel })
    .from(sourceSnapshots)
    .innerJoin(dataSources, eq(dataSources.id, sourceSnapshots.dataSourceId))
    .where(eq(sourceSnapshots.id, snapshotId))
    .limit(1);
  const level = rows[0]?.level ?? null;
  ctx.snapshotAuthority.set(snapshotId, level);
  return level;
}

/** Everything `applyRecord` derives once and its steps share. */
type ApplyState = {
  ctx: RunContext;
  a: ApplyArgs;
  provenance: boolean;
  checks: CheckResult[];
  passed: boolean;
  errs: string[];
  cache: Map<string, Values> | undefined;
  now: Date;
  entityKey: Record<string, string | number | null>;
};

/**
 * Canonical tables hold only validated or admin-approved rows. A new record that fails
 * validation lives solely in the review queue until an administrator decides on it.
 */
async function queueNewRecordCandidate(st: ApplyState): Promise<ApplyResult> {
  const { ctx, a, cache, entityKey } = st;
  const { db } = ctx;
  const newValue = { ...a.values, ...(a.children ? { _children: a.children } : {}) };
  if (!(await prepareCandidateSlot(db, a.tableName, entityKey, "__record__", newValue))) {
    return { id: null, action: "pending" };
  }
  ctx.counters.candidates++;
  const cand = {
    runId: ctx.runId,
    lawSchoolId: a.lawSchoolId,
    entityTable: a.tableName,
    entityKey,
    field: "__record__",
    oldValue: null,
    newValue,
    snapshotId: a.snapshotId,
    evidenceExcerpt: a.evidence ?? null,
    confidence: a.confidence ?? 1,
    validationPassed: false,
    validationErrors: st.errs,
    status: "pending" as const,
  };
  if (cache) bufferInsert(ctx, candidateChanges, cand);
  else await db.insert(candidateChanges).values(cand);
  return { id: null, action: "pending" };
}

async function insertRecord(st: ApplyState): Promise<ApplyResult> {
  const { ctx, a, cache, provenance, now, entityKey } = st;
  const { db } = ctx;
  if (ctx.dryRun) {
    ctx.counters.inserted++;
    return { id: null, action: st.passed ? "inserted" : "pending" };
  }
  if (!st.passed) return queueNewRecordCandidate(st);
  // Client-generated ids let the row, its revision, verification and candidate records be
  // written in batches.
  await supersedeResolvedRecordCandidate(ctx, a.tableName, entityKey);
  const id = crypto.randomUUID();
  const row: Values = { id, ...a.key, ...a.values };
  if (provenance) {
    row.snapshotId = a.snapshotId;
    row.parserVersion = a.parserVersion ?? null;
    row.verificationStatus = "verified";
    row.verifiedAt = now;
    row.confidence = a.confidence ?? 1;
  }
  const write = (table: PgTable, values: Values) =>
    cache
      ? (bufferInsert(ctx, table, values), Promise.resolve())
      : db
          .insert(table)
          .values(values as never)
          .then(() => undefined);
  await write(a.table, row);
  cache?.set(keyJson(a.key), row);
  ctx.counters.inserted++;
  await write(recordRevisions, {
    lawSchoolId: a.lawSchoolId,
    entityTable: a.tableName,
    entityId: id,
    field: "__created__",
    oldValue: null,
    newValue: a.values,
    snapshotId: a.snapshotId,
    appliedBy: `ingestion:${ctx.job}`,
  });
  if (provenance) {
    await write(verificationRecords, {
      lawSchoolId: a.lawSchoolId,
      entityTable: a.tableName,
      entityId: id,
      status: "verified",
      method: "deterministic_validation",
      checks: st.checks,
      verifiedBy: `ingestion:${ctx.job}`,
      snapshotId: a.snapshotId,
    });
  }
  return { id, action: "inserted" };
}

/**
 * Evidence hierarchy: a value from a lower-authority source (higher authority_level) never
 * silently replaces one that came from a higher-authority source. It goes to review instead.
 */
async function hasLowerAuthority(st: ApplyState, existing: Values): Promise<boolean> {
  const { ctx, a } = st;
  if (
    st.provenance &&
    a.snapshotId &&
    existing.snapshotId &&
    existing.snapshotId !== a.snapshotId
  ) {
    const [was, incoming] = await Promise.all([
      snapshotAuthority(ctx, String(existing.snapshotId)),
      snapshotAuthority(ctx, a.snapshotId),
    ]);
    return was !== null && incoming !== null && !mayReplaceWithoutReview(was, incoming);
  }
  return false;
}

/**
 * Record a candidate change for one changed field and, when it may be applied, its revision.
 * Returns true when the field was applied (added to `apply`), false when it stays pending.
 */
async function proposeFieldChange(
  st: ApplyState,
  existing: Values,
  id: string,
  field: string,
  guard: { protectedFields: Set<string>; lowerAuthority: boolean },
  apply: Values,
): Promise<boolean> {
  const { ctx, a, passed, entityKey } = st;
  const { db } = ctx;
  const { protectedFields, lowerAuthority } = guard;
  const canApply = passed && !protectedFields.has(field) && !lowerAuthority;
  if (
    !canApply &&
    !(await prepareCandidateSlot(db, a.tableName, { ...entityKey, id }, field, a.values[field]))
  ) {
    return false;
  }
  const [cand] = await db
    .insert(candidateChanges)
    .values({
      runId: ctx.runId,
      lawSchoolId: a.lawSchoolId,
      entityTable: a.tableName,
      entityKey: { ...entityKey, id },
      field,
      oldValue: existing[field] ?? null,
      newValue: a.values[field] ?? null,
      snapshotId: a.snapshotId,
      evidenceExcerpt: a.evidence ?? null,
      confidence: a.confidence ?? 1,
      validationPassed: passed,
      validationErrors: [
        ...st.errs,
        ...(protectedFields.has(field) ? ["field protected by manual override"] : []),
        ...(lowerAuthority ? ["source has lower authority than the current value's source"] : []),
      ],
      status: canApply ? "auto_approved" : "pending",
    })
    .returning({ id: candidateChanges.id });
  ctx.counters.candidates++;
  if (!canApply) return false;
  apply[field] = a.values[field];
  await db.insert(recordRevisions).values({
    lawSchoolId: a.lawSchoolId,
    entityTable: a.tableName,
    entityId: id,
    field,
    oldValue: existing[field] ?? null,
    newValue: a.values[field] ?? null,
    snapshotId: a.snapshotId,
    candidateChangeId: cand!.id,
    appliedBy: `ingestion:${ctx.job}`,
  });
  return true;
}

async function updateRecord(st: ApplyState, existing: Values): Promise<ApplyResult> {
  const { ctx, a, provenance, now } = st;
  const { db } = ctx;
  const cols = getTableColumns(a.table);
  const id = String(existing.id);
  const changed = Object.keys(a.values).filter(
    (f) => cols[f] && !valuesEqual(existing[f], a.values[f]),
  );
  if (changed.length === 0) {
    ctx.counters.unchanged++;
    return { id, action: "unchanged" };
  }
  if (ctx.dryRun) {
    ctx.counters.updated++;
    return { id, action: "updated" };
  }

  // The row being changed may still be buffered (duplicate key within one source file).
  if (ctx.buffer.size) await flush(ctx);
  const protectedFields = await activeOverrideFields(db, a.tableName, id);
  const lowerAuthority = await hasLowerAuthority(st, existing);
  const apply: Values = {};
  let pending = 0;
  for (const field of changed) {
    const applied = await proposeFieldChange(
      st,
      existing,
      id,
      field,
      { protectedFields, lowerAuthority },
      apply,
    );
    if (!applied) pending++;
  }

  if (Object.keys(apply).length > 0) {
    const patch: Values = { ...apply };
    if (provenance) {
      patch.snapshotId = a.snapshotId;
      patch.parserVersion = a.parserVersion ?? null;
      patch.updatedAt = now;
      if (pending === 0) {
        patch.verificationStatus = "verified";
        patch.verifiedAt = now;
      }
    }
    await db
      .update(a.table)
      .set(patch as never)
      .where(eq(cols.id!, existing.id as never));
    Object.assign(existing, patch);
    ctx.counters.updated++;
  }
  return { id, action: pending > 0 && Object.keys(apply).length === 0 ? "pending" : "updated" };
}

export async function applyRecord(ctx: RunContext, a: ApplyArgs): Promise<ApplyResult> {
  const { db } = ctx;
  const provenance = a.provenance ?? true;
  const checks = a.checks ?? [];
  const passed = allPassed(checks);
  const errs = failures(checks);
  ctx.counters.seen++;

  const cache = ctx.preloaded.get(a.table);
  let existing: Values | undefined;
  if (cache) existing = cache.get(keyJson(a.key));
  else
    existing = (
      (await db.select().from(a.table).where(whereKey(a.table, a.key)).limit(1)) as Values[]
    )[0];
  const now = new Date();
  const entityKey = Object.fromEntries(
    Object.entries(a.key).map(([k, v]) => [k, v === null || typeof v === "number" ? v : String(v)]),
  ) as Record<string, string | number | null>;

  const st: ApplyState = { ctx, a, provenance, checks, passed, errs, cache, now, entityKey };
  if (!existing) return insertRecord(st);
  return updateRecord(st, existing);
}

/** Latest snapshot for a source/url, used by change detection to skip unchanged documents. */
export async function latestSnapshotHash(db: Database, url: string): Promise<string | null> {
  const rows = await db
    .select({ hash: sourceSnapshots.contentHash })
    .from(sourceSnapshots)
    .where(eq(sourceSnapshots.url, url))
    .orderBy(desc(sourceSnapshots.retrievedAt))
    .limit(1);
  return rows[0]?.hash ?? null;
}
