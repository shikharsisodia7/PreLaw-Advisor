import { strFromU8, unzipSync } from "fflate";
import type { Cell } from "../normalize";

/**
 * Minimal, dependency-light .xlsx reader.
 *
 * The ABA's generated workbooks use namespace-prefixed SpreadsheetML (`<x:worksheet>`,
 * `<x:c>`), which general-purpose libraries mis-handle. This reader tolerates any prefix,
 * reads shared strings, inline strings, numbers and booleans, and places cells by their
 * column reference so sparse rows stay aligned with the header.
 */

export type Sheet = {
  name: string;
  headers: string[];
  rows: Cell[][];
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e.startsWith("#")) {
      const code =
        e[1] === "x" || e[1] === "X"
          ? Number.parseInt(e.slice(2), 16)
          : Number.parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[e.toLowerCase()] ?? "";
  });
}

const P = String.raw`(?:[A-Za-z_][\w.-]*:)?`; // optional namespace prefix

function attr(tag: string, name: string): string | null {
  const m = new RegExp(String.raw`\s${P}${name}="([^"]*)"`).exec(tag);
  return m ? decodeXml(m[1]!) : null;
}

/** Concatenate every <t> run inside an element (handles rich text). */
function textRuns(xml: string): string {
  const re = new RegExp(String.raw`<${P}t(?:\s[^>]*)?>([\s\S]*?)</${P}t>`, "g");
  let out = "";
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out += decodeXml(m[1]!);
  return out;
}

function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/i.exec(ref)?.[0]?.toUpperCase() ?? "";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.codePointAt(0)! - 64);
  return n - 1;
}

function resolvePath(target: string): string {
  const t = target.replace(/^\//, "");
  return t.startsWith("xl/") ? t : `xl/${t}`;
}

function cellValue(type: string | null, inner: string, shared: string[], valueRe: RegExp): Cell {
  if (type === "inlineStr") return textRuns(inner);
  const v = valueRe.exec(inner)?.[1];
  if (v === undefined) return null;
  const raw = decodeXml(v);
  if (type === "s") return shared[Number(raw)] ?? null;
  if (type === "b") return raw === "1";
  if (type === "str" || type === "e") return type === "e" ? null : raw;
  const n = Number(raw);
  return raw.trim() !== "" && Number.isFinite(n) ? n : raw;
}

function parseRow(body: string, cellRe: RegExp, valueRe: RegExp, shared: string[]): Cell[] {
  const row: Cell[] = [];
  let cm: RegExpExecArray | null;
  let pos = 0;
  cellRe.lastIndex = 0;
  while ((cm = cellRe.exec(body))) {
    const attrs = cm[1] ?? "";
    const inner = cm[2] ?? "";
    const ref = attr(` ${attrs}`, "r");
    const idx = ref ? columnIndex(ref) : pos;
    pos = idx + 1;
    const type = attr(` ${attrs}`, "t");
    row[idx] = cellValue(type, inner, shared, valueRe);
  }
  for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = null;
  return row;
}

function parseSheet(xml: string, shared: string[]): Cell[][] {
  const rows: Cell[][] = [];
  const rowRe = new RegExp(String.raw`<${P}row\b[^>]*?(?:/>|>([\s\S]*?)</${P}row>)`, "g");
  const cellRe = new RegExp(String.raw`<${P}c\b([^>]*?)(?:/>|>([\s\S]*?)</${P}c>)`, "g");
  const valueRe = new RegExp(String.raw`<${P}v(?:\s[^>]*)?>([\s\S]*?)</${P}v>`);
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(xml))) {
    rows.push(parseRow(rm[1] ?? "", cellRe, valueRe, shared));
  }
  return rows;
}

function readSharedStrings(sharedXml: string | null): string[] {
  const shared: string[] = [];
  if (sharedXml) {
    const siRe = new RegExp(String.raw`<${P}si\b[^>]*>([\s\S]*?)</${P}si>`, "g");
    let m: RegExpExecArray | null;
    while ((m = siRe.exec(sharedXml))) shared.push(textRuns(m[1]!));
  }
  return shared;
}

/** Relationship id → worksheet path, from the workbook's relationships part. */
function readRelationships(relsXml: string): Map<string, string> {
  const rels = new Map<string, string>();
  for (const m of relsXml.matchAll(new RegExp(String.raw`<${P}Relationship\b[^>]*>`, "g"))) {
    const id = attr(m[0], "Id");
    const target = attr(m[0], "Target");
    if (id && target) rels.set(id, resolvePath(target));
  }
  return rels;
}

/** Read every worksheet of an .xlsx buffer into header + row arrays. */
export async function readWorkbook(buffer: Buffer | Uint8Array): Promise<Sheet[]> {
  const files = unzipSync(buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer));
  const read = (p: string) => (files[p] ? strFromU8(files[p]!) : null);

  const shared = readSharedStrings(read("xl/sharedStrings.xml"));
  const rels = readRelationships(read("xl/_rels/workbook.xml.rels") ?? "");

  const workbookXml = read("xl/workbook.xml");
  if (!workbookXml) throw new Error("Not an .xlsx workbook (missing xl/workbook.xml)");
  const sheets: Sheet[] = [];
  for (const m of workbookXml.matchAll(new RegExp(String.raw`<${P}sheet\b[^>]*>`, "g"))) {
    const name = attr(m[0], "name") ?? "Sheet";
    const rid = attr(m[0], "id");
    const path = rid ? rels.get(rid) : undefined;
    const xml = path ? read(path) : null;
    if (!xml) continue;
    const all = parseSheet(xml, shared);
    const [head, ...rows] = all;
    sheets.push({
      name,
      headers: (head ?? []).map((c) => (c === null ? "" : String(c))),
      rows: rows.filter((r) => r.some((c) => c !== null && c !== "")),
    });
  }
  return sheets;
}

/** Canonical header key: lower-case alphanumerics only ("Total # of Students FT #" → "totalofstudentsft"). */
export function headerKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Resolves canonical field names to column indexes using explicit lists of the header
 * spellings the ABA has used over the years. Unknown headers are simply unmapped — a field
 * whose header meaning is ambiguous is intentionally left out rather than guessed.
 */
export class ColumnResolver {
  private readonly index = new Map<string, number>();

  constructor(headers: string[]) {
    headers.forEach((h, i) => {
      const k = headerKey(h);
      if (k && !this.index.has(k)) this.index.set(k, i);
    });
  }

  /** Index of the first candidate header present, or -1. */
  find(candidates: readonly string[]): number {
    for (const c of candidates) {
      const i = this.index.get(headerKey(c));
      if (i !== undefined) return i;
    }
    return -1;
  }

  has(candidates: readonly string[]): boolean {
    return this.find(candidates) >= 0;
  }

  get(row: Cell[], candidates: readonly string[]): Cell {
    const i = this.find(candidates);
    return i >= 0 ? (row[i] ?? null) : null;
  }

  keys(): string[] {
    return [...this.index.keys()];
  }
}
