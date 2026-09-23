import { defineConfig } from "drizzle-kit";
import { loadEnv } from "./scripts/lib/load-env";

loadEnv();

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://invalid" },
  strict: true,
});
