process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://prelaw:prelaw@localhost:55432/prelaw_test";
process.env.BETTER_AUTH_SECRET ??= "test-secret-test-secret-test-secret-1234";
process.env.STORAGE_DRIVER = "database";
