/**
 * Grant or revoke an application role. Roles can only be assigned from the command line
 * (or by an existing admin), never through self-service signup.
 *
 *   npm run admin:grant -- someone@example.com            # grant admin
 *   npm run admin:grant -- someone@example.com --revoke   # revoke admin
 */
import { loadEnv } from "../lib/load-env";

loadEnv();

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const revoke = process.argv.includes("--revoke");
  const role = (process.argv.find((a) => a.startsWith("--role="))?.slice(7) ?? "admin") as
    "admin" | "data_reviewer";
  if (!email?.includes("@")) {
    console.error("Usage: npm run admin:grant -- <email> [--revoke] [--role=admin|data_reviewer]");
    process.exit(2);
  }
  const { getDb, getPool } = await import("@/lib/db/client");
  const { authUser, userRoles, adminAuditLog } = await import("@/db/schema");
  const { and, eq, sql } = await import("drizzle-orm");
  const db = getDb();
  try {
    const user = (
      await db
        .select()
        .from(authUser)
        .where(sql`lower(${authUser.email}) = ${email}`)
        .limit(1)
    )[0];
    if (!user) throw new Error(`No account with email ${email}. The person must sign up first.`);
    if (revoke)
      await db
        .delete(userRoles)
        .where(and(eq(userRoles.userId, user.id), eq(userRoles.role, role)));
    else
      await db
        .insert(userRoles)
        .values({ userId: user.id, role, grantedBy: "cli" })
        .onConflictDoNothing();
    await db.insert(adminAuditLog).values({
      adminId: null,
      action: revoke ? "cli_revoke_role" : "cli_grant_role",
      entityTable: "user_roles",
      entityId: user.id,
      details: { email, role },
    });
    console.log(`${revoke ? "Revoked" : "Granted"} ${role} ${revoke ? "from" : "to"} ${email}`);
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
