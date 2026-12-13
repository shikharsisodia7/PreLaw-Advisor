import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Drizzle's migrator applies a journal entry only when its `when` is later than the newest
 * migration already applied, so an entry whose `when` is out of order is skipped silently on any
 * database that already has a later one. These checks keep the journal append-only in time.
 */
type Entry = { idx: number; when: number; tag: string };
const journal = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "drizzle/meta/_journal.json"), "utf8"),
) as { entries: Entry[] };

describe("migration journal", () => {
  it("lists entries in index order with strictly increasing timestamps", () => {
    const e = journal.entries;
    for (let i = 1; i < e.length; i++) {
      expect(e[i]!.idx, e[i]!.tag).toBeGreaterThan(e[i - 1]!.idx);
      expect(e[i]!.when, `${e[i]!.tag} must be later than ${e[i - 1]!.tag}`).toBeGreaterThan(
        e[i - 1]!.when,
      );
    }
  });

  it("has a SQL file for every entry and an entry for every SQL file", () => {
    const files = fs
      .readdirSync(path.join(process.cwd(), "drizzle"))
      .filter((f) => f.endsWith(".sql"))
      .map((f) => f.replace(/\.sql$/, ""))
      .sort();
    expect(journal.entries.map((e) => e.tag).sort()).toEqual(files);
  });
});
