import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { safeJobFlags } from "@/ingest/job-queue";

/*
 * Layouts are not a security boundary in the App Router (they do not run for route handlers or
 * server actions, and do not re-run on every navigation). These checks make sure every admin and
 * advisor page, route and server action re-checks the role itself, so a new file cannot ship
 * without one.
 */

const ROOT = path.resolve(import.meta.dirname, "../..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function walk(dir: string, match: RegExp): string[] {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs, { recursive: true, encoding: "utf8" })
    .filter((f) => match.test(path.basename(f)))
    .map((f) => path.join(dir, f));
}

/** The source of each `export async function name(` in a module, up to the next export. */
function exportedFunctions(src: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /export (?:default )?async function (\w+)\s*\(/g;
  const starts: [string, number][] = [];
  for (let m = re.exec(src); m; m = re.exec(src)) starts.push([m[1]!, m.index]);
  starts.forEach(([name, at], i) => out.set(name, src.slice(at, starts[i + 1]?.[1] ?? src.length)));
  return out;
}

/** Module-level helpers in an action file that themselves call a role check. */
function guardedHelpers(src: string, guard: RegExp): string[] {
  const names: string[] = [];
  const re = /^(?:async )?function (\w+)\s*\([^)]*\)[^{]*\{([\s\S]*?)^\}/gm;
  for (let m = re.exec(src); m; m = re.exec(src)) if (guard.test(m[2]!)) names.push(m[1]!);
  return names;
}

const ADMIN_GUARD =
  /\b(requireAdminPage|requireReviewerPage|checkAdmin|assertAdmin|assertReviewer|assertPublisher)\s*\(/;

describe("admin console role checks", () => {
  const pages = walk("src/app/admin", /^page\.tsx$/);

  it("finds the admin pages", () => {
    expect(pages.length).toBeGreaterThan(15);
  });

  it("covers the problems, revisions, users and unresolved pages", () => {
    for (const route of ["problems", "revisions", "users", "unresolved"])
      expect(pages).toContain(path.join("src/app/admin", route, "page.tsx"));
  });

  it("keeps no static page beside the school-slug segment, so no slug can be shadowed", () => {
    // /admin/health/[slug] takes any school slug; a static sibling such as "unresolved" would
    // win over a school with that slug and hide its page.
    const entries = fs.readdirSync(path.join(ROOT, "src/app/admin/health"), {
      withFileTypes: true,
    });
    const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);
    expect(dirs).toEqual(["[slug]"]);
  });

  it.each(pages)("%s checks the role in the page itself", (file) => {
    const fn = exportedFunctions(read(file));
    const page = [...fn.values()].find((body) => body.startsWith("export default"));
    expect(page, `${file} has no default export`).toBeDefined();
    expect(page).toMatch(/\b(requireAdminPage|requireReviewerPage)\s*\(/);
  });

  it("only the pages a data reviewer may open use the reviewer check", () => {
    const layout = read("src/app/admin/layout.tsx");
    const allowed = [...layout.matchAll(/"(\/admin\/[a-z-]+)"/g)].map((m) => m[1]!);
    for (const file of pages) {
      if (!/requireReviewerPage\s*\(/.test(read(file))) continue;
      const route =
        "/" +
        path
          .dirname(file)
          .replace(/^src\/app\//, "")
          .replaceAll(path.sep, "/");
      expect(
        allowed.some((a) => route === a || route.startsWith(`${a}/`)),
        `${route} uses the reviewer check but is not a reviewer page`,
      ).toBe(true);
    }
  });

  const routes = walk("src/app/api/admin", /^route\.ts$/);
  it("covers the export route", () => {
    expect(routes).toContain(path.join("src/app/api/admin/export/[dataset]", "route.ts"));
  });
  it.each(routes)("%s checks the admin role in every handler", (file) => {
    const handlers = exportedFunctions(read(file));
    expect(handlers.size).toBeGreaterThan(0);
    for (const [name, body] of handlers)
      expect(body, `${file} ${name}`).toMatch(/\b(checkAdmin|assertAdmin)\s*\(/);
  });

  /** Every server action an admin page imports must check the role inside the action. */
  const imported = new Map<string, Set<string>>();
  for (const file of pages) {
    const src = read(file);
    for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*"@\/server\/actions\/([\w-]+)"/g)) {
      const names = m[1]!
        .split(",")
        .map((n) => n.trim().split(/\s+as\s+/)[0]!)
        .filter(Boolean);
      const set = imported.get(m[2]!) ?? new Set<string>();
      names.forEach((n) => set.add(n));
      imported.set(m[2]!, set);
    }
  }
  const actionCases = [...imported].flatMap(([mod, names]) =>
    [...names].map((name) => [mod, name] as const),
  );

  it("finds the actions admin pages use", () => {
    expect(actionCases.length).toBeGreaterThan(10);
  });

  it.each(actionCases)("action %s.%s re-checks the role", (mod, name) => {
    const src = read(`src/server/actions/${mod}.ts`);
    expect(src.startsWith('"use server"')).toBe(true);
    const body = exportedFunctions(src).get(name);
    expect(body, `${mod}.${name} is not an exported async function`).toBeDefined();
    const helpers = guardedHelpers(src, ADMIN_GUARD);
    const viaHelper = helpers.some((h) => new RegExp(`\\b${h}\\s*\\(`).test(body!));
    expect(
      ADMIN_GUARD.test(body!) || viaHelper,
      `${mod}.${name} does not call a role check (helpers: ${helpers.join(", ")})`,
    ).toBe(true);
  });
});

describe("advisor portal role checks", () => {
  it.each(walk("src/app/advisor-portal", /^page\.tsx$/))(
    "%s requires an active advisor in the page itself",
    (file) => {
      const page = [...exportedFunctions(read(file)).values()].find((b) =>
        b.startsWith("export default"),
      );
      expect(page).toMatch(/\brequireAdvisorPage\s*\(/);
    },
  );

  it.each(walk("src/app/advisor-portal", /^route\.ts$/))(
    "%s re-checks the session and an active advisor profile",
    (file) => {
      for (const [name, body] of exportedFunctions(read(file)))
        expect(body, name).toMatch(/\b(getActiveAdvisor|requireAdvisorPage)\s*\(/);
    },
  );
});

describe("queued job arguments", () => {
  it("passes only the school, a four-digit year and re-fetch, for the jobs that take them", () => {
    expect(safeJobFlags("aba509", { year: "2025", json: "/etc/passwd" }, "some-school")).toEqual({
      school: "some-school",
      year: "2025",
    });
    expect(safeJobFlags("aba509", { year: "2025; rm -rf /" }, null)).toEqual({});
    expect(safeJobFlags("verify", { year: "2025" }, "some-school")).toEqual({});
    expect(safeJobFlags("programs", { "force-refresh": "true" }, "x")).toEqual({ school: "x" });
    expect(safeJobFlags("programs", { "force-refresh": true }, "../x")).toEqual({
      "force-refresh": true,
    });
  });
});
