import { skipSpace } from "@/lib/linear-text";
import { first, parseHtml, removeAll } from "@/ingest/html";
import { normalizeText } from "@/lib/opportunities/normalize";

/*
 * Text of a provider's scholarship page, for reading evidence and for re-verification. Pages are
 * untrusted input: they are parsed as data with scripts, styles, forms and frames removed and are
 * never rendered.
 */

const BLOCK = new RegExp(
  "^(" +
    [
      "address",
      "article",
      "aside",
      "blockquote",
      "br",
      "dd",
      "div",
      "dl",
      "dt",
      "figcaption",
      "figure",
      "footer",
      "h[1-6]",
      "header",
      "hr",
      "li",
      "main",
      "nav",
      "ol",
      "p",
      "pre",
      "section",
      "table",
      "tbody",
      "td",
      "tfoot",
      "th",
      "thead",
      "tr",
      "ul",
    ].join("|") +
    ")$",
  "i",
);

type Node = { type: string; name?: string; data?: string; children?: Node[] };

/** Visible text of an HTML page, with a line break between block elements. */
export function visibleText(html: string): string {
  const doc = parseHtml(html);
  removeAll("script, style, noscript, iframe, form, svg, template", doc);
  const out: string[] = [];
  const walk = (node: Node) => {
    if (node.type === "text" && node.data) {
      out.push(node.data);
      return;
    }
    const block = node.type === "tag" && node.name ? BLOCK.test(node.name) : false;
    if (block) out.push("\n");
    for (const c of node.children ?? []) walk(c);
    if (block) out.push("\n");
  };
  const body = first("body", doc) as unknown as Node | null;
  if (body) walk(body);
  return collapseLineBreaks(out.join("").replace(/[ \t ]+/g, " ")).trim();
}

/**
 * `s.replace(/ *\n[\s]*\/g, "\n")`: each line break with the spaces before it and all the
 * space after it (more line breaks included) becomes one line break.
 */
export function collapseLineBreaks(s: string): string {
  let out = "";
  let from = 0;
  for (let p = s.indexOf("\n"); p >= 0; p = s.indexOf("\n", from)) {
    let start = p;
    while (start > from && s[start - 1] === " ") start--;
    out += s.slice(from, start) + "\n";
    from = skipSpace(s, p + 1);
  }
  return out + s.slice(from);
}

/** Plain text of a PDF. */
export async function pdfVisibleText(buffer: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return (Array.isArray(text) ? text.join("\n") : text).replace(/[ \t ]+/g, " ").trim();
}

/** Text of a fetched body, by content type. */
export async function bodyText(contentType: string, body: Uint8Array): Promise<string> {
  if (/pdf/i.test(contentType)) return pdfVisibleText(body);
  return visibleText(new TextDecoder("utf-8").decode(body));
}

/**
 * Whether an evidence excerpt appears in a page's text. Both sides are normalized (case, accents,
 * punctuation, whitespace), so typographic quotes or a line break inside the sentence do not
 * matter, but every word must be there in order.
 */
export function excerptFound(pageText: string, excerpt: string | null | undefined): boolean {
  if (!excerpt) return true;
  const needle = normalizeText(excerpt);
  if (!needle) return true;
  return normalizeText(pageText).includes(needle);
}

/** Excerpts (by field) that no longer appear on the page. */
export function missingExcerpts(
  pageText: string,
  evidence: Record<string, string | null | undefined>,
): string[] {
  return Object.entries(evidence)
    .filter(([, v]) => typeof v === "string" && v.trim() && !excerptFound(pageText, v))
    .map(([k]) => k);
}
