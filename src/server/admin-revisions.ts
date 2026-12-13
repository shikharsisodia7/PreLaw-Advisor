import "server-only";
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm";
import { authUser, lawSchools, recordRevisions } from "@/db/schema";
import type { getDb } from "@/lib/db/client";

type Db = ReturnType<typeof getDb>;

export const REVISION_PAGE_SIZE = 50;

export type RevisionFilters = {
  /** School slug. */
  school?: string | null;
  table?: string | null;
  field?: string | null;
  page?: number;
};

const IDENT = /^[a-zA-Z0-9_.-]{1,120}$/;

/** Keeps only filter values that look like a slug, table or field name. */
export function cleanRevisionFilters(raw: Record<string, string | undefined>): RevisionFilters {
  const pick = (v: string | undefined) => (v && IDENT.test(v) ? v : null);
  return {
    school: pick(raw.school),
    table: pick(raw.table),
    field: pick(raw.field),
    page: Math.max(1, Math.floor(Number(raw.page)) || 1),
  };
}

/**
 * The append-only revision history across every school and table, newest first. Each row is a
 * value that was applied, with what it replaced and who applied it (an ingestion job, an
 * administrator or a recorded reviewer).
 */
export async function listRevisions(db: Db, f: RevisionFilters) {
  const conds: SQL[] = [];
  if (f.school) conds.push(eq(lawSchools.slug, f.school));
  if (f.table) conds.push(eq(recordRevisions.entityTable, f.table));
  if (f.field) conds.push(eq(recordRevisions.field, f.field));
  const where = conds.length ? and(...conds) : undefined;
  const page = Math.max(1, f.page ?? 1);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        r: recordRevisions,
        school: lawSchools.name,
        slug: lawSchools.slug,
        appliedByEmail: authUser.email,
      })
      .from(recordRevisions)
      .leftJoin(lawSchools, eq(lawSchools.id, recordRevisions.lawSchoolId))
      .leftJoin(authUser, eq(authUser.id, recordRevisions.appliedBy))
      .where(where)
      .orderBy(desc(recordRevisions.appliedAt), desc(recordRevisions.id))
      .limit(REVISION_PAGE_SIZE)
      .offset((page - 1) * REVISION_PAGE_SIZE),
    db
      .select({ n: count() })
      .from(recordRevisions)
      .leftJoin(lawSchools, eq(lawSchools.id, recordRevisions.lawSchoolId))
      .where(where),
  ]);
  return { rows, total: total?.n ?? 0, page };
}

/** The tables and fields that have revisions, for the filter controls. */
export async function revisionFilterOptions(db: Db) {
  const [fields, schools] = await Promise.all([
    db.execute<{ t: string; f: string; n: number }>(sql`
      select entity_table as t, field as f, count(*)::int as n
      from record_revisions group by 1, 2 order by 1, 2`),
    db
      .select({ slug: lawSchools.slug, name: lawSchools.name })
      .from(lawSchools)
      .orderBy(lawSchools.name),
  ]);
  return { fields: fields.rows, schools };
}
