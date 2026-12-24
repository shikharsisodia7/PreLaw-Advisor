import { createHash } from "node:crypto";
import * as dom from "@/ingest/html";

/**
 * Parser for the chart pages of NCBE's online Comprehensive Guide to Bar Admission Requirements
 * (https://reports.ncbex.org/charts/chart-N/). Each page has one main table (a wpDataTable, one
 * row per jurisdiction) and accordion panels of supplemental remarks.
 *
 * The pages carry two copies of the remarks: one in a desktop column and one in a column shown
 * only on phones (`vc_hidden-lg vc_hidden-md ...`). On 2026-12-12 the phone copy of Chart 5 was
 * years out of date (for example it gave Alabama a 25-month UBE score limit where the desktop
 * copy says 36 months), so only content outside phone-only columns is read.
 */

export type ChartTable = { headers: string[]; rows: string[][] };
export type ChartRemark = { question: string; jurisdiction: string; text: string };
export type ParsedChart = {
  title: string;
  /** Date-only `article:modified_time` of the page, when it publishes one. */
  modifiedOn: string | null;
  table: ChartTable | null;
  remarks: ChartRemark[];
};

/** Soft hyphen, zero-width space, non-joiner, joiner and byte-order mark. */
const INVISIBLE = ["\u00AD", "\u200B", "\u200C", "\u200D", "\uFEFF"];

/** Collapse whitespace, drop soft hyphens and zero-width characters. */
export function cleanCell(s: string): string {
  return INVISIBLE.reduce((t, ch) => t.replaceAll(ch, ""), s)
    .replaceAll("\u00A0", " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

const PHONE_ONLY = /\bvc_hidden-(lg|md|sm|xl)\b/;

function isPhoneOnly(el: dom.Element): boolean {
  return dom.ancestors(el).some((p) => PHONE_ONLY.test(dom.attr(p, "class") ?? ""));
}

function parseTable(doc: dom.Document): ChartTable | null {
  const table = dom.all("table.wpDataTable", doc).find((t) => !isPhoneOnly(t));
  if (!table) return null;
  const headers = dom.all("thead th", table).map((th) => cleanCell(dom.text(th)));
  const rows = dom
    .all("tbody tr", table)
    .map((tr) => dom.all("td", tr).map((td) => cleanCell(dom.text(td))))
    .filter((r) => r.some((c) => c !== ""));
  return { headers, rows };
}

function parseRemarks(doc: dom.Document): ChartRemark[] {
  const out: ChartRemark[] = [];
  for (const panel of dom.all(".vc_tta-panel", doc)) {
    if (isPhoneOnly(panel)) continue;
    const question = cleanCell(dom.text(dom.first(".vc_tta-title-text", panel)));
    let last: ChartRemark | null = null;
    for (const p of dom.all(".vc_tta-panel-body p", panel)) {
      const strong = cleanCell(dom.text(dom.first("strong", p)));
      const whole = cleanCell(dom.text(p));
      if (!whole) continue;
      if (strong && whole.startsWith(strong)) {
        last = { question, jurisdiction: strong, text: cleanCell(whole.slice(strong.length)) };
        out.push(last);
      } else if (last) {
        // A paragraph without a bold name continues the previous jurisdiction's remark.
        last.text = `${last.text} ${whole}`;
      }
    }
  }
  return out;
}

/** Parse one chart page. Never throws on unexpected markup: missing parts come back empty. */
export function parseCompGuideChart(html: string): ParsedChart {
  const doc = dom.parseHtml(html);
  const modified =
    dom.attr(dom.first('meta[property="article:modified_time"]', doc), "content") ?? "";
  const title =
    cleanCell(dom.text(dom.first("h1", doc))) || cleanCell(dom.text(dom.all("title", doc)));
  return {
    title,
    modifiedOn: /^\d{4}-\d{2}-\d{2}/.test(modified) ? modified.slice(0, 10) : null,
    table: parseTable(doc),
    remarks: parseRemarks(doc),
  };
}

/** Rows of the main table as objects keyed by header, for the columns a caller names. */
export function tableRecords(table: ChartTable): Record<string, string>[] {
  return table.rows.map((r) => Object.fromEntries(table.headers.map((h, i) => [h, r[i] ?? ""])));
}

/** Plain code-unit order, the order the stored fingerprints were made with. */
function byCodeUnit(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * A fingerprint of the remarks a chart gives one jurisdiction, so a later check can tell that a
 * remark changed without the site storing NCBE's text. Null when there are none.
 */
export function remarkFingerprint(remarks: ChartRemark[], jurisdiction: string): string | null {
  const mine = remarks
    .filter((r) => r.jurisdiction === jurisdiction)
    .map((r) => `${r.question}\n${r.text}`)
    .sort(byCodeUnit);
  return mine.length
    ? createHash("sha256").update(mine.join("\n\n")).digest("hex").slice(0, 16)
    : null;
}
