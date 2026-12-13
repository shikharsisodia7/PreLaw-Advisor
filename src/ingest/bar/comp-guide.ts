import { createHash } from "node:crypto";
import * as cheerio from "cheerio";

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

function isPhoneOnly($: cheerio.CheerioAPI, el: Parameters<cheerio.CheerioAPI>[0]): boolean {
  return $(el)
    .parents("[class]")
    .toArray()
    .some((p) => PHONE_ONLY.test($(p).attr("class") ?? ""));
}

function parseTable($: cheerio.CheerioAPI): ChartTable | null {
  const table = $("table.wpDataTable")
    .toArray()
    .find((t) => !isPhoneOnly($, t));
  if (!table) return null;
  const headers = $(table)
    .find("thead th")
    .toArray()
    .map((th) => cleanCell($(th).text()));
  const rows = $(table)
    .find("tbody tr")
    .toArray()
    .map((tr) =>
      $(tr)
        .find("td")
        .toArray()
        .map((td) => cleanCell($(td).text())),
    )
    .filter((r) => r.some((c) => c !== ""));
  return { headers, rows };
}

function parseRemarks($: cheerio.CheerioAPI): ChartRemark[] {
  const out: ChartRemark[] = [];
  for (const panel of $(".vc_tta-panel").toArray()) {
    if (isPhoneOnly($, panel)) continue;
    const question = cleanCell($(panel).find(".vc_tta-title-text").first().text());
    let last: ChartRemark | null = null;
    for (const p of $(panel).find(".vc_tta-panel-body p").toArray()) {
      const strong = cleanCell($(p).find("strong").first().text());
      const all = cleanCell($(p).text());
      if (!all) continue;
      if (strong && all.startsWith(strong)) {
        last = { question, jurisdiction: strong, text: cleanCell(all.slice(strong.length)) };
        out.push(last);
      } else if (last) {
        // A paragraph without a bold name continues the previous jurisdiction's remark.
        last.text = `${last.text} ${all}`;
      }
    }
  }
  return out;
}

/** Parse one chart page. Never throws on unexpected markup: missing parts come back empty. */
export function parseCompGuideChart(html: string): ParsedChart {
  const $ = cheerio.load(html);
  const modified = $('meta[property="article:modified_time"]').attr("content") ?? "";
  const title = cleanCell($("h1").first().text()) || cleanCell($("title").text());
  return {
    title,
    modifiedOn: /^\d{4}-\d{2}-\d{2}/.test(modified) ? modified.slice(0, 10) : null,
    table: parseTable($),
    remarks: parseRemarks($),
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
