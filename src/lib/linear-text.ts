/**
 * Linear-time text scanners that replace regular expressions whose backtracking or restarts
 * made them super-linear on long input. Each function documents the expression it stands for
 * and returns exactly what that expression returned; `tests/unit/linear-regex.test.ts` runs the
 * old expression and the new function side by side over fixtures and generated input, and
 * `scripts/dev/regex-equivalence.ts` does the same over every stored HTML snapshot.
 */

const SPACE = /\s/;

/** True when `ch` is matched by `\s` (the same set `String.prototype.trim` removes). */
export function isSpace(ch: string | undefined): boolean {
  return ch !== undefined && SPACE.test(ch);
}

/**
 * `s` with only A–Z lowercased. A case-insensitive expression without the "u" flag folds ASCII
 * letters only, and this keeps every index in place (`toLowerCase` can change the length).
 */
export function asciiLower(s: string): string {
  return s.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/** True when `ch` is a line terminator, the characters `.` does not match. */
export function isLineTerminator(ch: string | undefined): boolean {
  return ch === "\n" || ch === "\r" || ch === " " || ch === " ";
}

/**
 * The spans `open … close` found left to right, where the inside holds no `close` and at least
 * `minInner` characters. This is what the global expression `/<[^>]+>/g` (open "<", close ">",
 * minInner 1) or `/\([^)]*\)/g` (open "(", close ")", minInner 0) matches. Each span is
 * `[start, end)` with `end` just past the closing character.
 */
export function delimitedSpans(
  s: string,
  open: string,
  close: string,
  minInner: 0 | 1,
): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  while (i < s.length) {
    const start = s.indexOf(open, i);
    if (start < 0) break;
    const end = s.indexOf(close, start + 1);
    // No closing character after this opening one means no later one can close either.
    if (end < 0) break;
    if (end - start - 1 < minInner) {
      i = start + 1;
      continue;
    }
    out.push([start, end + 1]);
    i = end + 1;
  }
  return out;
}

/** Replace each span with `replacement`. */
export function replaceSpans(s: string, spans: [number, number][], replacement: string): string {
  let out = "";
  let i = 0;
  for (const [start, end] of spans) {
    out += s.slice(i, start) + replacement;
    i = end;
  }
  return out + s.slice(i);
}

/**
 * `s.replace(/<[^>]+>/g, replacement)`, or `/<[^>]*>/g` with `allowEmpty`: every tag replaced.
 */
export function replaceTags(s: string, replacement: string, allowEmpty = false): string {
  return replaceSpans(s, delimitedSpans(s, "<", ">", allowEmpty ? 0 : 1), replacement);
}

/** The run of characters in `chars` removed from the start and the end of `s`. */
export function trimChars(s: string, chars: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && chars.includes(s[start]!)) start++;
  while (end > start && chars.includes(s[end - 1]!)) end--;
  return s.slice(start, end);
}

/** The run of `ch` removed from the end of `s` (`s.replace(/ch+$/, "")`). */
export function trimTrailing(s: string, ch: string): string {
  let end = s.length;
  while (end > 0 && s[end - 1] === ch) end--;
  return s.slice(0, end);
}

/** Index of the first character at or after `i` that is not `\s`. */
export function skipSpace(s: string, i: number): number {
  while (i < s.length && isSpace(s[i])) i++;
  return i;
}

/** Index where the run of `\s` that ends just before `i` starts, not going below `floor`. */
export function spaceRunStart(s: string, i: number, floor = 0): number {
  while (i > floor && isSpace(s[i - 1])) i--;
  return i;
}

/**
 * A global `\s*X\s*` replacement: `matchAt(s, p)` returns the end of an `X` that starts at `p`
 * (or -1), and only positions holding one of `firstChars` are tried. The whitespace before and
 * after each `X` is replaced with it, as `s.replace(/\s*X\s*\/g, replacement)` does.
 */
export function replaceSpaced(
  s: string,
  firstChars: string,
  matchAt: (s: string, p: number) => number,
  replacement: string,
): string {
  let out = "";
  let from = 0;
  for (let p = from; p < s.length; p++) {
    if (!firstChars.includes(s[p]!)) continue;
    const end = matchAt(s, p);
    if (end < 0) continue;
    out += s.slice(from, spaceRunStart(s, p, from)) + replacement;
    from = skipSpace(s, end);
    p = from - 1;
  }
  return out + s.slice(from);
}

export type Anchor = { index: number; end: number; href: string; inner: string };

/** True when `s[i]` is a regular-expression word character (`\w`). */
function isWord(ch: string | undefined): boolean {
  return ch !== undefined && /\w/.test(ch);
}

/**
 * The links in an HTML string, exactly as the global, case-insensitive expression
 * `/<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi` finds them (`href` is the second
 * group, `inner` the third). With `hrefBoundary`, `href` must start a word (`\bhref`).
 *
 * The expression restarts at every `<a` and, when a link is never closed, scans to the end of
 * the page each time. Here each `href` attribute is read once: the expression's greedy
 * `[^>]*` tries the last `href` in the tag first, its value ends at the first matching quote on
 * the same line, the tag ends at the next `>`, and the link at the next `</a>`. When no `</a>`
 * follows, a later value end cannot help, so that `href` fails and the one before it is tried.
 */
export function findAnchors(html: string, hrefBoundary = false): Anchor[] {
  const n = html.length;
  // ASCII-only lowercase keeps every index in place (the "i" flag folds ASCII letters only).
  const lower = asciiLower(html);
  const closes = positions(lower, "</a>");
  const gts = positions(html, ">");
  const memo = new Map<number, Anchor | null>();
  /** The link an `href` at `h` produces, or null. It depends on `h` alone. */
  const fromHref = (h: number): Anchor | null => {
    if (memo.has(h)) return memo.get(h)!;
    let result: Anchor | null = null;
    let p = skipSpace(html, h + 4);
    const q = html[p] === "=" ? html[(p = skipSpace(html, p + 1))] : undefined;
    if (q === '"' || q === "'") {
      let k = p + 1;
      while (k < n && html[k] !== q && !isLineTerminator(html[k])) k++;
      const gt = k < n && html[k] === q ? firstAtOrAfter(gts, k + 1) : -1;
      const close = gt < 0 ? -1 : firstAtOrAfter(closes, gt + 1);
      if (close >= 0)
        result = {
          index: -1,
          end: close + 4,
          href: html.slice(p + 1, k),
          inner: html.slice(gt + 1, close),
        };
    }
    memo.set(h, result);
    return result;
  };
  const out: Anchor[] = [];
  let from = 0;
  while (from < n) {
    const i = lower.indexOf("<a", from);
    if (i < 0) break;
    if (isWord(html[i + 2])) {
      from = i + 1;
      continue;
    }
    const tagEnd = firstAtOrAfter(gts, i + 2);
    if (tagEnd < 0) break;
    let found: Anchor | null = null;
    for (
      let h = lower.lastIndexOf("href", tagEnd - 4);
      h > i + 2;
      h = lower.lastIndexOf("href", h - 1)
    ) {
      if (hrefBoundary && isWord(html[h - 1])) continue;
      found = fromHref(h);
      if (found) break;
    }
    if (found) {
      out.push({ ...found, index: i });
      from = found.end;
    } else {
      // Every "<a" before this tag's ">" sees the same, already failed, href attributes.
      from = tagEnd + 1;
    }
  }
  return out;
}

/** Every index where `needle` occurs in `s`, ascending. */
function positions(s: string, needle: string): number[] {
  const out: number[] = [];
  for (let i = s.indexOf(needle); i >= 0; i = s.indexOf(needle, i + 1)) out.push(i);
  return out;
}

/** The first value in the ascending list `sorted` that is at least `p`, or -1. */
function firstAtOrAfter(sorted: number[], p: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < p) lo = mid + 1;
    else hi = mid;
  }
  return lo < sorted.length ? sorted[lo]! : -1;
}

/** True when `s[from, to)` holds four digits in a row. */
function hasFourDigits(s: string, from: number, to: number): boolean {
  let run = 0;
  for (let i = from; i < to; i++) {
    const c = s.charCodeAt(i);
    run = c >= 48 && c <= 57 ? run + 1 : 0;
    if (run >= 4) return true;
  }
  return false;
}

/**
 * The first parenthesized group that holds a four-digit year: `[open, close]` indexes of the
 * parentheses, as `/\(([^)]*\d{4}[^)]*)\)/.exec(s)` finds it, or null.
 */
export function yearGroup(s: string): [number, number] | null {
  let close = -1;
  for (let p = s.indexOf("("); p >= 0; p = s.indexOf("(", p + 1)) {
    if (close < p) close = s.indexOf(")", p + 1);
    if (close < 0) return null;
    if (hasFourDigits(s, p + 1, close)) return [p, close];
    // Every "(" before this ")" sees a part of the same group, which holds no year.
    p = close;
  }
  return null;
}

/**
 * `s.replace(/\s*\([^)]*\)\s*$/, "")`: a final parenthesized group and the space around it.
 * With `accept`, only a group whose inside `s[from, to)` it accepts is removed, as when the
 * group's inside is a narrower pattern (`/\s*\((fall|spring)[^)]*\)\s*$/`).
 */
export function stripTrailingParenGroup(
  s: string,
  accept: (s: string, from: number, to: number) => boolean = () => true,
): string {
  const end = spaceRunStart(s, s.length);
  if (s[end - 1] !== ")") return s;
  const close = end - 1;
  // The group cannot hold a ")", so it opens after the one before the last.
  const prevClose = close > 0 ? s.lastIndexOf(")", close - 1) : -1;
  for (
    let open = s.indexOf("(", prevClose + 1);
    open >= 0 && open < close;
    open = s.indexOf("(", open + 1)
  ) {
    if (accept(s, open + 1, close)) return s.slice(0, spaceRunStart(s, open));
  }
  return s;
}

/** `s` without the characters `strip` accepts at its start and its end. */
export function trimWhere(s: string, strip: (ch: string) => boolean): string {
  let start = 0;
  let end = s.length;
  while (start < end && strip(s[start]!)) start++;
  while (end > start && strip(s[end - 1]!)) end--;
  return s.slice(start, end);
}
