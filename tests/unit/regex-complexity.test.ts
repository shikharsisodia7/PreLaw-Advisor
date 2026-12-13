import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import before from "../fixtures/regex-complexity-before.json";

/**
 * Expressions Sonar found too complex to read (S5843) are now written as lists of named
 * alternatives joined with "|". That must not change what they match: this test evaluates
 * every `new RegExp(...)` built from constant text in each file and checks that each old
 * expression in `tests/fixtures/regex-complexity-before.json` is still there, character for
 * character, with the same flags.
 */
const ROOT = path.resolve(import.meta.dirname, "../..");

type Value = string | string[] | undefined;

/** The constant value of `node`, or undefined when it depends on anything else. */
function evaluate(node: ts.Expression, consts: Map<string, ts.Expression>): Value {
  if (ts.isParenthesizedExpression(node)) return evaluate(node.expression, consts);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isIdentifier(node)) {
    const init = consts.get(node.text);
    return init ? evaluate(init, consts) : undefined;
  }
  if (ts.isTaggedTemplateExpression(node) && node.tag.getText() === "String.raw") {
    const t = node.template;
    if (ts.isNoSubstitutionTemplateLiteral(t)) return t.rawText;
    let out = t.head.rawText ?? "";
    for (const span of t.templateSpans) {
      const v = evaluate(span.expression, consts);
      if (typeof v !== "string") return undefined;
      out += v + (span.literal.rawText ?? "");
    }
    return out;
  }
  if (ts.isTemplateExpression(node)) {
    let out = node.head.text;
    for (const span of node.templateSpans) {
      const v = evaluate(span.expression, consts);
      if (typeof v !== "string") return undefined;
      out += v + span.literal.text;
    }
    return out;
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const a = evaluate(node.left, consts);
    const b = evaluate(node.right, consts);
    return typeof a === "string" && typeof b === "string" ? a + b : undefined;
  }
  if (ts.isArrayLiteralExpression(node)) {
    const items = node.elements.map((e) => evaluate(e, consts));
    return items.every((i) => typeof i === "string") ? (items as string[]) : undefined;
  }
  if (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === "join"
  ) {
    const list = evaluate(node.expression.expression, consts);
    const sep = node.arguments[0] ? evaluate(node.arguments[0], consts) : ",";
    return Array.isArray(list) && typeof sep === "string" ? list.join(sep) : undefined;
  }
  return undefined;
}

/** Every `new RegExp(constant, constant?)` in a file, as compiled expressions. */
function composedExpressions(file: string): RegExp[] {
  const text = fs.readFileSync(path.join(ROOT, file), "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const consts = new Map<string, ts.Expression>();
  const found: RegExp[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer)
      consts.set(node.name.text, node.initializer);
    if (ts.isNewExpression(node) && node.expression.getText() === "RegExp" && node.arguments) {
      const [pattern, flags] = node.arguments;
      const p = pattern ? evaluate(pattern, consts) : undefined;
      const f = flags ? evaluate(flags, consts) : "";
      if (typeof p === "string" && typeof f === "string") found.push(new RegExp(p, f));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("complex expressions split into named parts match exactly what they did", () => {
  const byFile = new Map<string, RegExp[]>();
  for (const { file, source, flags } of before) {
    it(`${file}: /${source.slice(0, 60)}…/${flags}`, () => {
      if (!byFile.has(file)) byFile.set(file, composedExpressions(file));
      const old = new RegExp(source, flags);
      const now = byFile.get(file)!.map((re) => ({ source: re.source, flags: re.flags }));
      expect(now).toContainEqual({ source: old.source, flags: old.flags });
    });
  }
});
