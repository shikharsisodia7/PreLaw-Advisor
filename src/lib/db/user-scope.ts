import { sql } from "drizzle-orm";
import { getDb, type Database } from "./client";

export type UserTx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Run `fn` in a transaction bound to one user. Inside the transaction the connection
 * switches to the `prelaw_app_user` role and `app.user_id` is set, so Postgres row-level
 * security restricts every private table to this user's rows (see drizzle/0001_rls.sql).
 *
 * `userId` must come from the server-verified session — never from request input.
 */
export async function withUserScope<T>(userId: string, fn: (tx: UserTx) => Promise<T>): Promise<T> {
  if (!userId) throw new Error("withUserScope requires a user id");
  return await getDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    await tx.execute(sql`set local role prelaw_app_user`);
    return fn(tx);
  });
}
