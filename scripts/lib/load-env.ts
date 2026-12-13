import fs from "node:fs";
import path from "node:path";

/**
 * Load `.env.local` then `.env` for CLI scripts, OVERRIDING variables already present in the
 * shell. This matters on developer machines whose shell profile exports another project's
 * DATABASE_URL: Node never overrides an existing variable, so without `override` a script
 * would silently connect to the wrong database. Set PRELAW_ENV_FILE to use a different file.
 */
const ASSIGNMENT = /^\s*([A-Za-z_]\w*)\s*=/;
const LINE_TERMINATOR = /[\n\r\u2028\u2029]/;

/**
 * `KEY=value` as `/^\s*([A-Za-z_]\w*)\s*=\s*(.*)\s*$/.exec(line)` reads it (groups 1 and 2):
 * the value starts after the space that follows "=", stops at a line terminator, and only
 * space may follow that terminator.
 */
export function envAssignment(line: string): [string, string] | null {
  const m = ASSIGNMENT.exec(line);
  if (!m) return null;
  const rest = line.slice(m[0].length).trimStart();
  const stop = rest.search(LINE_TERMINATOR);
  if (stop < 0) return [m[1]!, rest];
  return rest.slice(stop).trim() === "" ? [m[1]!, rest.slice(0, stop)] : null;
}

export function loadEnv(): void {
  const files = process.env.PRELAW_ENV_FILE
    ? [process.env.PRELAW_ENV_FILE]
    : [".env.local", ".env"];
  const seen = new Set<string>();
  for (const file of files) {
    const full = path.resolve(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    for (const line of fs.readFileSync(full, "utf8").split(/\r?\n/)) {
      const m = envAssignment(line);
      if (!m || line.trimStart().startsWith("#")) continue;
      const [key, raw] = m;
      if (seen.has(key)) continue; // earlier file wins
      let value = raw;
      if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
      process.env[key] = value;
      seen.add(key);
    }
  }
}
