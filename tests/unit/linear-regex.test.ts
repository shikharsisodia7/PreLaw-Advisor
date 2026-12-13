import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findAnchors, replaceTags, stripTrailingParenGroup, yearGroup } from "@/lib/linear-text";
import { CASES, generated, oldExpression, seeded } from "../support/regex-equivalence";

/**
 * Every expression Sonar flagged as super-linear (S8786) was replaced by code that reads the
 * input once. Each replacement must return exactly what the old expression returned: these
 * tests run both on the stored fixtures, on hand-picked edge cases and on thousands of
 * generated strings, then check that the new code stays fast on input that made the old
 * expression backtrack. `npm run` of `scripts/dev/regex-equivalence.ts` repeats the comparison
 * over every stored HTML snapshot.
 */
const FIXTURES = path.resolve(import.meta.dirname, "../fixtures");
const fixtureText = fs
  .readdirSync(FIXTURES)
  .filter((f) => /\.(html|csv)$/.test(f))
  .map((f) => fs.readFileSync(path.join(FIXTURES, f), "utf8"));

const EDGE_CASES = [
  "",
  " ",
  "\n",
  "<a href='x'>y</a>",
  '<a href="https://www.law.edu/">Santa Clara (1937)</a>',
  '<a class="x" href="a" data-href="b">t</a>',
  '<a href="a\nb">t</a><a href="c">d</a>',
  "<a href='a'><a href='b'>x</a>",
  "<a href='x'>never closed",
  "Albany Law School + (1930)",
  "Name ** (2019)(2020)",
  "x (one) (1999 and 2000)",
  "Santa Clara, CA 95053-1234",
  "McDonald Hall Santa Clara, CA 95053",
  "(408) 554-4767  www.law.scu.edu/admissions",
  "408.554.4767 https://law.example.edu",
  "  Santa Clara University  - 2025 Standard 509 Information Report",
  "at least two (2) letters of recommendation",
  "no more than two double-spaced pages",
  "Disallow: /x # comment",
  "Old Name (formerly New Name)  School",
  "Smith, John",
  "Clinics (opens in a new tab)  ",
  "• Clinic –",
  "Hybrid Clinic: Domestic Violence Prosecution",
  "Program (Fall 2026)",
  "Center (CLEO) ",
  "Trial Advocacy – Advanced",
  "J.D. online",
  "a  \n \n  b",
  "--essay--",
  "/path///",
  "KEY = value  ",
  "KEY=value\rmore",
  "2 years / 5 years",
  "3/5 years, 36 Months",
  "Email admissions@law.example.edu.; or Jane.Doe@law.x.edu1 or a@b.c.de-f.gh",
  "x@y@foo.com a@b.cd1x@e.fg a@-.co a@b..cd",
  "jsmith12",
  "tuition-aid tuition - and - financial aid Scholarships & Aid cost_and_aid aid and scholarship",
  "Regular decision — March 1, 2027 — on “Admissions” (https://law.x.edu/apply)",
  "A — on “x — on “y” (u)  ",
  "A — on “x” (u) (v)",
  "A  —  on  “x”  (a)b)",
  "APRIL 1 — + Financial Aid (FAFSA) priority deadline.",
  "a — — b",
];

describe("linear-time replacements match the old expressions", () => {
  for (const c of CASES) {
    describe(c.id, () => {
      const old = oldExpression(c.id);
      const check = (input: string) => {
        const r = c.compare(old, input);
        expect(r.new, JSON.stringify(input)).toEqual(r.old);
      };

      it("on fixtures and edge cases", () => {
        for (const text of [...fixtureText, ...EDGE_CASES]) {
          if (c.scope === "page") check(text);
          else for (const line of text.split("\n")) check(line);
        }
      });

      it("on generated input", () => {
        const random = seeded(c.id.length * 7919 + c.id.charCodeAt(0));
        for (let i = 0; i < 4000; i++) check(generated(c.tokens, random));
      });
    });
  }
});

describe("linear-time replacements stay fast on adversarial input", () => {
  const timed = (fn: () => unknown) => {
    const start = performance.now();
    fn();
    return performance.now() - start;
  };
  const N = 50_000;

  it("reads unclosed links once", () => {
    expect(timed(() => findAnchors('<a href="x">'.repeat(N)))).toBeLessThan(1000);
    expect(timed(() => findAnchors("<a href=".repeat(N) + ">"))).toBeLessThan(1000);
  });

  it("reads unclosed tags and parentheses once", () => {
    expect(timed(() => replaceTags("<".repeat(N), " "))).toBeLessThan(1000);
    expect(timed(() => yearGroup("(".repeat(N)))).toBeLessThan(1000);
    expect(timed(() => stripTrailingParenGroup("(".repeat(N) + " )"))).toBeLessThan(1000);
  });

  it("handles long runs of space in every replacement", () => {
    const spaces = " ".repeat(N);
    for (const c of CASES) {
      for (const input of [spaces, spaces + "x", "x" + spaces + "x", c.tokens.join(spaces)]) {
        // An expression that never matches stands in for the old one, so only the new code is timed.
        const ms = timed(() => c.compare(/(?!)/g, input));
        expect(ms, c.id).toBeLessThan(1000);
      }
    }
  });
});
