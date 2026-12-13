/**
 * Portable review decisions: export the decisions a delegated reviewer made on one database
 * and replay them on another (for example production), through the same approve/reject code
 * as the admin console.
 *
 * Candidate ids differ between databases, so a portable decision names its record by natural
 * identifiers instead of UUIDs: a school by slug, a cycle by label, a program by school, kind
 * and name, an area of law by slug. On the target, a decision is matched to the pending
 * candidate with the same table, key and field. When no such candidate exists and the
 * decision approves a value, the value is proposed again only after its source page has been
 * re-read and the cited text found on it; nothing is published from the file alone.
 */
import { sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { skipSpace, spaceRunStart, splitSpaced } from "@/lib/linear-text";

export const REVIEW_REPLAY_VERSION = 1;

/** A UUID column replaced by a natural identifier in a portable decision. */
export type PortableRef =
  | { $school: string }
  | { $cycle: string }
  | { $program: [school: string, kind: string, name: string] }
  | { $area: string };

export type PortableDecision = {
  table: string;
  field: string;
  /** The record's natural key, with UUIDs replaced by references. */
  key: Record<string, unknown>;
  newValue: unknown;
  oldValue: unknown;
  /** The words on the source page that support the value, as the reviewer read them. */
  evidence: string | null;
  sourceUrl: string | null;
  contentHash: string | null;
  confidence: number;
  validationErrors: string[];
  decision: "approve" | "reject";
  note: string;
  reviewedAt: string | null;
};

export type PortableState = {
  school: string;
  cycle: string | null;
  dimension: string;
  state: string;
  reason: string;
  sourceUrl: string | null;
  determinedAt: string;
};

export type DecisionsFile = {
  version: number;
  reviewer: string;
  exportedAt: string;
  since: string;
  decisions: PortableDecision[];
  states: PortableState[];
};

/** Key and value fields that hold a UUID with a natural identifier. */
const REF_FIELDS: Record<string, "school" | "cycle" | "program" | "area"> = {
  lawSchoolId: "school",
  cycleId: "cycle",
  programId: "program",
  practiceAreaId: "area",
};

/** What the exporter knows about the UUIDs it meets. */
export type RefLookup = {
  school: Map<string, string>;
  cycle: Map<string, string>;
  program: Map<string, [string, string, string]>;
  area: Map<string, string>;
};

function toRef(kind: keyof RefLookup, id: unknown, lookup: RefLookup): unknown {
  if (typeof id !== "string") return id;
  const v = lookup[kind].get(id);
  if (v === undefined) throw new Error(`No natural identifier for ${kind} ${id}`);
  if (kind === "school") return { $school: v };
  if (kind === "cycle") return { $cycle: v };
  if (kind === "area") return { $area: v };
  return { $program: v };
}

/** Replace the UUIDs in a flat object (a key or a record's values) with references. */
export function portableFields(
  obj: Record<string, unknown>,
  lookup: RefLookup,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const kind = REF_FIELDS[k];
    out[k] = kind ? toRef(kind, v, lookup) : v;
  }
  return out;
}

/**
 * The portable form of a candidate's entity key. A field-level candidate carries the row id
 * as `id`; it is dropped, because the natural key names the same row on any database. For
 * `law_schools` the key is the school's id itself.
 */
export function portableKey(
  table: string,
  key: Record<string, unknown>,
  lookup: RefLookup,
): Record<string, unknown> {
  if (table === "law_schools") return { id: toRef("school", key.id, lookup) };
  const { id: _rowId, ...natural } = key;
  return portableFields(natural, lookup);
}

/** Which references an object holds, so they can be looked up before resolving. */
export function refsIn(obj: unknown): PortableRef[] {
  if (!obj || typeof obj !== "object") return [];
  if (Array.isArray(obj)) return obj.flatMap(refsIn);
  const o = obj as Record<string, unknown>;
  if ("$school" in o || "$cycle" in o || "$program" in o || "$area" in o) return [o as PortableRef];
  return Object.values(o).flatMap(refsIn);
}

export function refLabel(r: PortableRef): string {
  if ("$school" in r) return `school ${r.$school}`;
  if ("$cycle" in r) return `cycle ${r.$cycle}`;
  if ("$area" in r) return `area ${r.$area}`;
  return `program ${r.$program.join(" / ")}`;
}

/**
 * Replace references with the target database's UUIDs. Returns the missing references
 * instead of guessing when one cannot be found.
 */
export function resolveFields(
  obj: Record<string, unknown>,
  resolve: (r: PortableRef) => string | null,
): { value: Record<string, unknown>; missing: string[] } {
  const missing: string[] = [];
  const value: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const [ref] = refsIn(v);
    if (ref && v === ref) {
      const id = resolve(ref);
      if (!id) missing.push(refLabel(ref));
      value[k] = id;
    } else value[k] = v;
  }
  return { value, missing };
}

/** Letters and digits only, lower-cased: how cited text is compared with a re-read page. */
export function comparable(s: string): string {
  return s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

/**
 * The passages a decision cites, without the markers the recording tools add: a bullet,
 * a bracketed note on how the year was read, and the "— on “page” (url)" suffix.
 */
export function citedPassages(evidence: string | null): string[] {
  if (!evidence) return [];
  return evidence
    .split("\n")
    .map((line) =>
      withoutPageNote(line.replace(/^\s*•\s*/, "").replace(/^\[[^\]]*\]\s*/, ""))
        .replace(/…$/, "")
        .trim(),
    )
    .filter((l) => comparable(l).length >= 8);
}

/**
 * `line` without a final " — on “page” (url)" note, as
 * `line.replace(/\s+—\s+on\s+“[^”]*”\s+\([^)]*\)\s*$/, "")` removes it. Each step of that
 * expression can match one way only, so the note is read forward from each dash, the earliest
 * dash that leads to the end of the line wins, and each closing quote is checked once.
 */
export function withoutPageNote(line: string): string {
  const close = spaceRunStart(line, line.length) - 1;
  if (line[close] !== ")") return line;
  const prevClose = close > 0 ? line.lastIndexOf(")", close - 1) : -1;
  /** Whether space and the "(" of the final group follow the closing quote at `q`. */
  const endsNote = (q: number) => {
    const open = skipSpace(line, q + 1);
    return open > q + 1 && line[open] === "(" && open > prevClose && open < close;
  };
  let quote = -1;
  let quoteEnds = false;
  for (let k = line.indexOf("—"); k >= 0; k = line.indexOf("—", k + 1)) {
    const start = spaceRunStart(line, k);
    const on = skipSpace(line, k + 1);
    if (start === k || on === k + 1 || !line.startsWith("on", on)) continue;
    const open = skipSpace(line, on + 2);
    if (open === on + 2 || line[open] !== "“") continue;
    // The title runs to the first closing quote after its opening one.
    if (quote <= open) {
      quote = line.indexOf("”", open + 1);
      if (quote < 0) return line;
      quoteEnds = endsNote(quote);
    }
    if (quoteEnds) return line.slice(0, start);
  }
  return line;
}

/**
 * Whether every cited passage is printed on the page text. The digest joins table cells and a
 * date with the line it heads using " — ", so each part of a passage is looked for on its own.
 */
export function evidenceOnPage(evidence: string | null, pageText: string): boolean {
  const page = comparable(pageText);
  const passages = citedPassages(evidence);
  return (
    passages.length > 0 &&
    passages.every((p) =>
      splitSpaced(p, "—")
        .map(comparable)
        .filter(Boolean)
        .every((part) => page.includes(part)),
    )
  );
}

/** Tables are replayed parents first, so a link can find the program it belongs to. */
export const REPLAY_TABLE_ORDER = [
  "law_schools",
  "programs",
  "admissions_requirements",
  "application_deadlines",
  "test_policies",
  "essay_prompts",
  "recommendation_requirements",
  "program_practice_area_links",
];

export function replayOrder(decisions: PortableDecision[]): PortableDecision[] {
  const rank = (t: string) => {
    const i = REPLAY_TABLE_ORDER.indexOf(t);
    return i < 0 ? REPLAY_TABLE_ORDER.length : i;
  };
  return [...decisions].sort((a, b) => rank(a.table) - rank(b.table));
}

// ── Export ────────────────────────────────────────────────────────────────────

type CandidateRow = {
  id: string;
  entity_table: string;
  entity_key: Record<string, unknown>;
  field: string;
  old_value: unknown;
  new_value: unknown;
  evidence_excerpt: string | null;
  confidence: number | null;
  validation_errors: string[];
  status: "approved" | "rejected";
  review_note: string | null;
  reviewed_at: Date | string | null;
  url: string | null;
  content_hash: string | null;
};

/** Every UUID the rows reference, looked up once. */
async function buildLookup(db: Database, rows: CandidateRow[]): Promise<RefLookup> {
  const lookup: RefLookup = {
    school: new Map(),
    cycle: new Map(),
    program: new Map(),
    area: new Map(),
  };
  const schools = await db.execute<{ id: string; slug: string }>(
    sql`select id, slug from law_schools`,
  );
  for (const r of schools.rows) lookup.school.set(r.id, r.slug);
  const cycles = await db.execute<{ id: string; label: string }>(
    sql`select id, label from admissions_cycles`,
  );
  for (const r of cycles.rows) lookup.cycle.set(r.id, r.label);
  const areas = await db.execute<{ id: string; slug: string }>(
    sql`select id, slug from practice_areas`,
  );
  for (const r of areas.rows) lookup.area.set(r.id, r.slug);
  const programIds = [
    ...new Set(
      rows.flatMap((r) => [
        r.entity_key.programId,
        (r.new_value as { programId?: unknown })?.programId,
      ]),
    ),
  ].filter((v): v is string => typeof v === "string");
  if (programIds.length) {
    const progs = await db.execute<{ id: string; slug: string; kind: string; name: string }>(sql`
      select p.id, s.slug, p.kind, p.name from programs p join law_schools s on s.id = p.law_school_id
      where p.id in (${sql.join(
        programIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})`);
    for (const r of progs.rows) lookup.program.set(r.id, [r.slug, r.kind, r.name]);
  }
  return lookup;
}

/** The note the reviewer wrote, without the "[Reviewer]" prefix the review code adds. */
function plainNote(note: string | null, reviewer: string): string {
  const n = note ?? "";
  const prefix = `[${reviewer}] `;
  return n.startsWith(prefix) ? n.slice(prefix.length) : n;
}

function toPortableDecision(
  r: CandidateRow,
  reviewer: string,
  lookup: RefLookup,
): PortableDecision {
  const nv = r.new_value;
  const newValue =
    nv && typeof nv === "object" && !Array.isArray(nv)
      ? portableFields(nv as Record<string, unknown>, lookup)
      : nv;
  const reviewedAt = r.reviewed_at ? new Date(r.reviewed_at).toISOString() : null;
  return {
    table: r.entity_table,
    field: r.field,
    key: portableKey(r.entity_table, r.entity_key, lookup),
    newValue,
    oldValue: r.old_value,
    evidence: r.evidence_excerpt,
    sourceUrl: r.url,
    contentHash: r.content_hash,
    confidence: Number(r.confidence ?? 1),
    validationErrors: r.validation_errors ?? [],
    decision: r.status === "approved" ? "approve" : "reject",
    note: plainNote(r.review_note, reviewer),
    reviewedAt,
  };
}

/** The decisions `reviewer` made since `since`, and the coverage states they recorded. */
export async function exportDecisions(
  db: Database,
  opts: { reviewer: string; since: string },
): Promise<DecisionsFile> {
  const rows = (
    await db.execute<CandidateRow>(sql`
      select c.id, c.entity_table, c.entity_key, c.field, c.old_value, c.new_value,
             c.evidence_excerpt, c.confidence, c.validation_errors, c.status, c.review_note,
             c.reviewed_at, sn.url, sn.content_hash
      from candidate_changes c
      left join source_snapshots sn on sn.id = c.snapshot_id
      where c.status in ('approved', 'rejected') and c.reviewed_at >= ${opts.since}::timestamptz
        and c.review_note like ${`[${opts.reviewer}]%`}
      order by c.reviewed_at, c.id`)
  ).rows;
  const lookup = await buildLookup(db, rows);
  const states = (
    await db.execute<{
      slug: string;
      label: string | null;
      dimension: string;
      state: string;
      reason: string;
      source_url: string | null;
      determined_at: Date | string;
    }>(sql`
      select s.slug, c.label, cs.dimension, cs.state, cs.reason, cs.source_url, cs.determined_at
      from school_coverage_states cs
      join law_schools s on s.id = cs.law_school_id
      left join admissions_cycles c on c.id = cs.cycle_id
      where cs.determined_by = ${opts.reviewer} and cs.determined_at >= ${opts.since}::timestamptz
      order by s.slug, cs.dimension`)
  ).rows;
  return {
    version: REVIEW_REPLAY_VERSION,
    reviewer: opts.reviewer,
    exportedAt: new Date().toISOString(),
    since: opts.since,
    decisions: rows.map((r) => toPortableDecision(r, opts.reviewer, lookup)),
    states: states.map((s) => ({
      school: s.slug,
      cycle: s.label,
      dimension: s.dimension,
      state: s.state,
      reason: s.reason,
      sourceUrl: s.source_url,
      determinedAt: new Date(s.determined_at).toISOString(),
    })),
  };
}
