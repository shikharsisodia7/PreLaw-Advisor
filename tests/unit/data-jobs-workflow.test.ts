import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const workflow = fs.readFileSync(
  path.join(process.cwd(), ".github/workflows/data-jobs.yml"),
  "utf8",
);

describe("data-jobs workflow", () => {
  it("keeps the coverage files a queued coverage job regenerates as an artifact", () => {
    // The coverage job writes to these default paths (scripts/data/cli.ts `coverage`).
    const cli = fs.readFileSync(path.join(process.cwd(), "scripts/data/cli.ts"), "utf8");
    expect(cli).toContain('"docs/coverage/coverage.json"');
    expect(cli).toContain('"docs/coverage/COVERAGE.md"');

    const runAt = workflow.indexOf("npm run data:queue");
    const detectAt = workflow.indexOf("git status --porcelain -- docs/coverage/coverage.json");
    const uploadAt = workflow.indexOf("actions/upload-artifact@v4");
    expect(runAt).toBeGreaterThan(0);
    expect(detectAt).toBeGreaterThan(runAt);
    expect(uploadAt).toBeGreaterThan(detectAt);
    const upload = workflow.slice(uploadAt);
    expect(upload).toContain("steps.coverage.outputs.changed == 'true'");
    expect(upload).toContain("always()");
    expect(upload).toMatch(
      /path: \|\s+docs\/coverage\/coverage\.json\s+docs\/coverage\/COVERAGE\.md/,
    );
  });
});
