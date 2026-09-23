import fs from "node:fs";
import path from "node:path";

/**
 * Load `.env.local` then `.env` for CLI scripts, OVERRIDING variables already present in the
 * shell. This matters on developer machines whose shell profile exports another project's
 * DATABASE_URL: Node never overrides an existing variable, so without `override` a script
 * would silently connect to the wrong database. Set PRELAW_ENV_FILE to use a different file.
 */
export function loadEnv(): void {
  const files = process.env.PRELAW_ENV_FILE
    ? [process.env.PRELAW_ENV_FILE]
    : [".env.local", ".env"];
  const seen = new Set<string>();
  for (const file of files) {
    const full = path.resolve(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    for (const line of fs.readFileSync(full, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!m || line.trimStart().startsWith("#")) continue;
      const key = m[1]!;
      if (seen.has(key)) continue; // earlier file wins
      let value = m[2] ?? "";
      if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
      process.env[key] = value;
      seen.add(key);
    }
  }
}
