import "server-only";
import { sql } from "drizzle-orm";
import type { getDb } from "@/lib/db/client";

type Db = ReturnType<typeof getDb>;

export const USER_PAGE_SIZE = 50;

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  roles: string[];
};

/** Accounts matching an email or name fragment (case-insensitive), with their roles. */
export async function searchUsers(
  db: Db,
  q: string,
  page = 1,
): Promise<{ rows: AdminUserRow[]; total: number }> {
  const term = q
    .trim()
    .slice(0, 120)
    .replaceAll(/[%_\\]/g, "");
  const like = `%${term}%`;
  const where = term ? sql`(u.email ilike ${like} or u.name ilike ${like})` : sql`true`;
  const offset = (Math.max(1, page) - 1) * USER_PAGE_SIZE;
  const [rows, total] = await Promise.all([
    db.execute<AdminUserRow>(sql`
      select u.id, u.name, u.email, u.created_at::text as "createdAt",
        coalesce(array_agg(r.role::text order by r.role) filter (where r.role is not null), '{}') as roles
      from auth_user u
      left join user_roles r on r.user_id = u.id
      where ${where}
      group by u.id
      order by u.email
      limit ${USER_PAGE_SIZE} offset ${offset}`),
    db.execute<{ n: number }>(sql`select count(*)::int as n from auth_user u where ${where}`),
  ]);
  return { rows: rows.rows, total: total.rows[0]?.n ?? 0 };
}
