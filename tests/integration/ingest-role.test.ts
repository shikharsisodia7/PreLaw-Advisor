import { afterAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { getDb, getPool } from "@/lib/db/client";
import { dbErrorMessage } from "@/ingest/store";

afterAll(async () => {
  await getPool().end();
});

/** Tables without row security that hold accounts or per-person data. */
const PRIVATE = [
  "auth_user",
  "auth_session",
  "auth_account",
  "auth_verification",
  "user_roles",
  "rate_limits",
  "advisor_usage",
  "admin_audit_log",
];

/** Run `statement` as prelaw_ingest inside a transaction that is always rolled back. */
async function asIngest(statement: ReturnType<typeof sql>): Promise<{ rows: unknown[] } | Error> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query("set local role prelaw_ingest");
    const q = new PgDialect().sqlToQuery(statement);
    return await client.query(q.sql, q.params);
  } catch (e) {
    return e as Error;
  } finally {
    await client.query("rollback");
    client.release();
  }
}

describe("prelaw_ingest, the role the scheduled data jobs use", () => {
  it("can read and write public data tables, including every new one", async () => {
    const rows = (
      await getDb().execute<{ tablename: string; ok: boolean }>(sql`
        select tablename, has_table_privilege('prelaw_ingest', format('%I', tablename),
          'SELECT, INSERT, UPDATE, DELETE') as ok
        from pg_tables where schemaname = 'public' and not rowsecurity`)
    ).rows;
    const missing = rows.filter((r) => !PRIVATE.includes(r.tablename) && !r.ok);
    // A new public table needs `GRANT SELECT, INSERT, UPDATE, DELETE ON <table> TO prelaw_ingest`
    // in its migration, or the weekly refresh fails on it.
    expect(missing.map((r) => r.tablename)).toEqual([]);
    const views = (
      await getDb().execute<{ viewname: string; ok: boolean }>(sql`
        select viewname, has_table_privilege('prelaw_ingest', format('%I', viewname), 'SELECT') as ok
        from pg_views where schemaname = 'public'`)
    ).rows;
    expect(views.filter((v) => !v.ok).map((v) => v.viewname)).toEqual([]);
    expect(await asIngest(sql`select count(*) from law_schools`)).not.toBeInstanceOf(Error);
    expect(
      await asIngest(sql`update candidate_changes set review_note = review_note where false`),
    ).not.toBeInstanceOf(Error);
  });

  it("reaches the public directories that keep row security", async () => {
    for (const t of ["external_scholarships", "legal_opportunities", "opportunity_candidates"]) {
      const r = await asIngest(sql`select count(*) from ${sql.identifier(t)}`);
      expect(r, t).not.toBeInstanceOf(Error);
    }
  });

  it("cannot read accounts or anything a student saved", async () => {
    for (const t of ["auth_user", "auth_session", "user_roles", "user_essays", "applications"]) {
      const r = await asIngest(sql`select count(*) from ${sql.identifier(t)}`);
      expect(r, t).toBeInstanceOf(Error);
      expect(dbErrorMessage(r), t).toMatch(/permission denied/);
    }
    const audit = await asIngest(sql`select count(*) from admin_audit_log`);
    expect(dbErrorMessage(audit)).toMatch(/permission denied/);
  });

  it("cannot change the schema", async () => {
    const r = await asIngest(sql`create table ingest_role_probe (id int)`);
    expect(dbErrorMessage(r)).toMatch(/permission denied/);
  });
});
