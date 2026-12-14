/**
 * pg 8 already treats sslmode=prefer, require and verify-ca as verify-full (the certificate and
 * host name are checked), but logs a deprecation warning on every new connection because pg 9
 * will give those modes their weaker libpq meaning. Naming verify-full keeps today's checks and
 * makes sure the upgrade cannot quietly weaken them. Other modes, including disable, are left as
 * they are.
 */
export function withExplicitSslMode(connectionString: string): string {
  return connectionString.replace(
    /([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/,
    "$1verify-full",
  );
}
