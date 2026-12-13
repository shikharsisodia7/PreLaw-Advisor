/**
 * The expressions replaced by linear-time code (Sonar S8786), side by side with what replaced
 * them. `tests/fixtures/regex-before.json` holds each old expression exactly as it was written;
 * `compare` runs the old one and the new code on the same input and returns both results, which
 * must be equal. Used by `tests/unit/linear-regex.test.ts` (fixtures and generated input) and
 * `scripts/dev/regex-equivalence.ts` (every stored HTML snapshot).
 */
import before from "../fixtures/regex-before.json";
import { envAssignment } from "../../scripts/lib/load-env";
import { replaceSeparators, pageAddresses } from "@/ingest/aba/locate";
import { phoneLineParts, reportTitle, websiteIn } from "@/ingest/aba/parseIdentity";
import { AID_PAIR, emailsInText } from "@/ingest/admissions/contacts";
import { REQUIRED_LETTERS, STATEMENT_PAGES } from "@/ingest/admissions/extract";
import { withoutComment } from "@/ingest/http";
import { withoutNameNotes } from "@/ingest/jobs/schools";
import { splitAtComma } from "@/ingest/normalize";
import {
  stripAdvancedSuffix,
  stripDecoration,
  stripOnlineSuffix,
  stripTermNote,
  stripTrailingAcronym,
  textAfterLabel,
  trimEdgePunctuation,
} from "@/ingest/programs/extract";
import { unitDurations } from "@/ingest/bar/requirements-extract";
import { collapseLineBreaks } from "@/ingest/scholarships/page-text";
import {
  delimitedSpans,
  findAnchors,
  replaceSpans,
  replaceTags,
  splitSpaced,
  stripTrailingParenGroup,
  trimChars,
  trimTrailing,
  yearGroup,
} from "@/lib/linear-text";
import { withoutPageNote } from "@/server/review-replay";

export type Case = {
  id: string;
  /** Run over a whole page ("page") or over each of its lines ("line"). */
  scope: "page" | "line";
  /** Pieces the generated inputs are built from. */
  tokens: string[];
  compare: (old: RegExp, input: string) => { old: unknown; new: unknown };
};

const OLD = new Map(before.map((e) => [e.id, new RegExp(e.source, e.flags)]));

/** The old expression for `id`, compiled from the fixture. */
export function oldExpression(id: string): RegExp {
  const re = OLD.get(id);
  if (!re) throw new Error(`No old expression for ${id}`);
  return new RegExp(re.source, re.flags);
}

const MARK = "\u0000";
const SPACE = [" ", "  ", "\t", "\n", "\r", " ", " "];
const HTML = ["<", ">", "</", "/", "=", '"', "'", "a", "A", "b", "x", "<b>", "</b>", "<br>"];
const PARENS = ["(", ")", "1937", "19", "+", "*", ",", "Law", "x"];
const replaced = (old: RegExp, s: string, by: string) => s.replace(old, by);
const groups = (m: RegExpExecArray | RegExpMatchArray | null) => (m ? [...m] : null);
/** Council link text is normalized before the entry pattern reads it. */
const linkText = (s: string) => s.replace(/\s+/g, " ").trim();

export const CASES: Case[] = [
  {
    id: "anchors",
    scope: "page",
    tokens: [
      ...HTML,
      ...SPACE,
      "<a",
      "<a ",
      "<A ",
      "<ab",
      "href",
      "HREF",
      " href=",
      "</a>",
      "</A>",
    ],
    compare: (old, s) => ({
      old: [...s.matchAll(old)].map((m) => [m.index, m[2], m[3], m.index + m[0].length]),
      new: findAnchors(s).map((a) => [a.index, a.href, a.inner, a.end]),
    }),
  },
  {
    id: "anchorsBoundary",
    scope: "page",
    tokens: [...HTML, ...SPACE, "<a", "<a ", "href", "xhref", "_href", " href=", "</a>"],
    compare: (old, s) => ({
      old: [...s.matchAll(old)].map((m) => [m.index, m[2], m[3], m.index + m[0].length]),
      new: findAnchors(s, true).map((a) => [a.index, a.href, a.inner, a.end]),
    }),
  },
  {
    id: "tags",
    scope: "page",
    tokens: [...HTML, ...SPACE, "<>", "<<", ">>"],
    compare: (old, s) => ({ old: replaced(old, s, MARK), new: replaceTags(s, MARK) }),
  },
  {
    id: "tagsOrEmpty",
    scope: "page",
    tokens: [...HTML, ...SPACE, "<>", "<<", ">>"],
    compare: (old, s) => ({ old: replaced(old, s, MARK), new: replaceTags(s, MARK, true) }),
  },
  {
    id: "councilEntry",
    scope: "line",
    tokens: [...PARENS, ...SPACE, "2024", "12345"],
    compare: (old, raw) => {
      const s = linkText(raw);
      const m = old.exec(s);
      const g = yearGroup(s);
      return {
        old: m ? m[1]!.replace(/[+*]/g, "").trim() : null,
        new: g ? s.slice(0, g[0]).replace(/[+*]/g, "").trim() : null,
      };
    },
  },
  {
    id: "yearGroup",
    scope: "line",
    tokens: [...PARENS, ...SPACE, "2024", "12345", "1", "9"],
    compare: (old, s) => {
      const m = old.exec(s);
      return { old: m ? [m.index, m.index + m[0].length - 1] : null, new: yearGroup(s) };
    },
  },
  {
    id: "parenGroups",
    scope: "line",
    tokens: [...PARENS, ...SPACE, "()", ")("],
    compare: (old, s) => ({
      old: replaced(old, s, MARK),
      new: replaceSpans(s, delimitedSpans(s, "(", ")", 0), MARK),
    }),
  },
  {
    id: "parenGroupInsides",
    scope: "line",
    tokens: [...PARENS, ...SPACE, "()", ")("],
    compare: (old, s) => ({
      old: [...s.matchAll(old)].map((m) => m[1]),
      new: delimitedSpans(s, "(", ")", 0).map(([open, close]) => s.slice(open + 1, close - 1)),
    }),
  },
  {
    id: "trailingParenGroup",
    scope: "line",
    tokens: [...PARENS, ...SPACE, "()", ")("],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: stripTrailingParenGroup(s) }),
  },
  {
    id: "separators",
    scope: "line",
    tokens: [...SPACE, "|", "•", "·", "a", "Main St", ","],
    compare: (old, s) => ({ old: replaced(old, s, ", "), new: replaceSeparators(s) }),
  },
  {
    id: "pageAddress",
    scope: "page",
    tokens: [
      ...SPACE,
      "Santa",
      "Clara",
      "McDonald",
      "aB",
      "Ab",
      "B",
      ",",
      ", ",
      "CA",
      "C",
      "95053",
      "-1234",
      "12",
      ".",
      "'",
      "’",
      "-",
      "x",
    ],
    compare: (old, s) => ({
      old: [...s.matchAll(old)].map((m) => [m.index, ...m]),
      new: pageAddresses(s).map((m) => [m.index, ...m]),
    }),
  },
  {
    id: "phoneLine",
    scope: "line",
    tokens: [...SPACE, "(408)", "408", "554", "4767", ".", "-", "(", ")", "www.x.edu", "a"],
    compare: (old, s) => ({ old: groups(old.exec(s))?.slice(1) ?? null, new: phoneLineParts(s) }),
  },
  {
    id: "website",
    scope: "line",
    tokens: [
      ...SPACE,
      "http",
      "https",
      "://",
      "HTTP",
      "www",
      ".",
      "-",
      "law",
      "edu",
      "e",
      "1",
      "/",
      "/x",
      "a",
      "_",
    ],
    compare: (old, s) => ({ old: old.exec(s)?.[1], new: websiteIn(s) }),
  },
  {
    id: "reportTitle",
    scope: "page",
    tokens: [...SPACE, "-", " - ", "2025", "Standard", "509", "Information", "Report", "Law", "x"],
    compare: (old, s) => {
      const m = old.exec(s);
      return {
        old: m ? { name: m[1], year: m[2], end: m.index + m[0].length } : null,
        new: reportTitle(s),
      };
    },
  },
  {
    id: "requiredLetters",
    scope: "line",
    tokens: [
      ...SPACE,
      "at least",
      "submit",
      "two",
      "one",
      "2",
      "(",
      ")",
      "(2)",
      "letters of recommendation",
      "letter of reference",
      "x",
    ],
    compare: (old, s) => {
      const a = old.exec(s);
      const b = REQUIRED_LETTERS.exec(s);
      return { old: a ? (a[1] ?? null) : "none", new: b ? (b[1] ?? null) : "none" };
    },
  },
  {
    id: "statementPages",
    scope: "line",
    tokens: [
      ...SPACE,
      "no more than",
      "up to",
      "two",
      "2",
      "3",
      "-",
      "–",
      "to",
      "(2)",
      "double-spaced",
      "pages",
      "page",
      "x",
    ],
    compare: (old, s) => {
      const a = old.exec(s);
      const b = STATEMENT_PAGES.exec(s);
      return {
        old: a ? [a[1], a[2] ?? null] : "none",
        new: b ? [b[1], b[2] ?? null] : "none",
      };
    },
  },
  {
    id: "robotsComment",
    scope: "line",
    tokens: [...SPACE, "#", "Disallow: /", "x"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: withoutComment(s) }),
  },
  {
    id: "nameNotes",
    scope: "line",
    tokens: [
      ...SPACE,
      "(",
      ")",
      "provisional",
      "Previously",
      "formerly x",
      "name changed",
      "Law",
      "x",
    ],
    compare: (old, s) => ({ old: replaced(old, s, " "), new: withoutNameNotes(s) }),
  },
  {
    id: "commaSplit",
    scope: "line",
    tokens: [...SPACE, ",", ", ", "Smith", "J", "x"],
    compare: (old, s) => ({ old: groups(old.exec(s))?.slice(1) ?? null, new: splitAtComma(s) }),
  },
  {
    id: "decoration",
    scope: "line",
    tokens: [
      ...SPACE,
      "(opens in a new tab)",
      "opens in new window",
      "(",
      ")",
      "open_in_new",
      "keyboard_arrow_",
      "down",
      "add",
      "Link",
      "_",
      "learn more",
      "»",
      "→",
      "x",
    ],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: stripDecoration(s) }),
  },
  {
    id: "edgePunctuation",
    scope: "line",
    tokens: [...SPACE, "•", "·", "-", "–", "—", ":", "|", ">", "»", ",", "x"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: trimEdgePunctuation(s) }),
  },
  {
    id: "labelColon",
    scope: "line",
    tokens: [...SPACE, ":", "abc", "Hybrid Clinic", "x"],
    compare: (old, s) => ({ old: old.exec(s)?.[1] ?? null, new: textAfterLabel(s) }),
  },
  {
    id: "termNote",
    scope: "line",
    tokens: [...SPACE, "(", ")", "Fall", "spring 2026", "year-long", "offered", "x"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: stripTermNote(s) }),
  },
  {
    id: "trailingAcronym",
    scope: "line",
    tokens: [...SPACE, "(", ")", "C", "LEO", "&", "®", ".", "-", "a", "x"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: stripTrailingAcronym(s) }),
  },
  {
    id: "advancedSuffix",
    scope: "line",
    tokens: [...SPACE, "-", "–", "advanced", "Advanced", "x"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: stripAdvancedSuffix(s) }),
  },
  {
    id: "onlineSuffix",
    scope: "line",
    tokens: [...SPACE, "online", "ONLINE", "x"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: stripOnlineSuffix(s) }),
  },
  {
    id: "lineBreaks",
    scope: "page",
    tokens: [...SPACE, "x"],
    compare: (old, s) => ({ old: replaced(old, s, "\n"), new: collapseLineBreaks(s) }),
  },
  {
    id: "edgeDashes",
    scope: "line",
    tokens: ["-", "--", "a", "1"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: trimChars(s, "-") }),
  },
  {
    id: "trailingSlashes",
    scope: "line",
    tokens: ["/", "//", "a", "x"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: trimTrailing(s, "/") }),
  },
  {
    id: "envLine",
    scope: "line",
    tokens: [...SPACE, "KEY", "_a1", "1", "=", "value", "#", "x"],
    compare: (old, s) => ({ old: groups(old.exec(s))?.slice(1) ?? null, new: envAssignment(s) }),
  },
  {
    id: "unitDurations",
    scope: "line",
    tokens: [...SPACE, "3", "36", "0", "month", "Months", "YEAR", "years", "s", "/", "x", "y"],
    compare: (old, s) => ({
      old: [...s.matchAll(old)].map((m) => Number(m[1]) * (/^y/i.test(m[2]!) ? 12 : 1)),
      new: unitDurations(s),
    }),
  },
  {
    id: "emailInText",
    scope: "line",
    tokens: [
      ...SPACE,
      "@",
      ".",
      "..",
      "-",
      "_",
      "'",
      "%",
      "+",
      "a",
      "Law",
      "admissions",
      "1",
      "edu",
      "COM",
      "e",
      "x1",
      ",",
      "<",
      "ſ",
      "K",
      "a@b",
      "@law",
      ".edu",
      ".c",
      "x@y.co",
      "Admissions@Law.Example.EDU",
    ],
    compare: (old, s) => ({
      old: [...s.matchAll(old)].map((m) => [m.index, m[0]]),
      new: emailsInText(s).map((m) => [m.index, m.text]),
    }),
  },
  {
    id: "trailingPunctuation",
    scope: "line",
    tokens: [...SPACE, ".", ",", ";", ":", "a@b.edu", "x"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: trimTrailing(s, ".,;:") }),
  },
  {
    id: "trailingDigits",
    scope: "line",
    tokens: ["1", "0", "99", "a", "smith", "٣", "x"],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: trimTrailing(s, "0123456789") }),
  },
  {
    id: "aidPair",
    scope: "line",
    tokens: [
      ...SPACE,
      "-",
      "_",
      "&",
      "and",
      "an",
      "tuition",
      "Tuition",
      "financial",
      "aid",
      "AID",
      "scholarship",
      "scholarships",
      "cost",
      "/",
      "x",
    ],
    compare: (old, s) => ({ old: old.test(s), new: AID_PAIR.test(s) }),
  },
  {
    id: "pageNote",
    scope: "line",
    tokens: [
      ...SPACE,
      "—",
      " — ",
      "on",
      "On",
      "o",
      "“",
      "”",
      "“Admissions”",
      "(",
      ")",
      "(https://x.edu)",
      "x",
      " — on “",
      " on ",
      "” (",
      "” (u)",
      "” (u) ",
    ],
    compare: (old, s) => ({ old: replaced(old, s, ""), new: withoutPageNote(s) }),
  },
  {
    id: "spacedDash",
    scope: "line",
    tokens: [...SPACE, "—", " — ", "-", "a", "March 1"],
    compare: (old, s) => ({ old: s.split(old), new: splitSpaced(s, "—") }),
  },
];

/** A seeded generator, so a failing input can be reproduced. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random string of up to `maxTokens` pieces drawn from `tokens`. */
export function generated(tokens: string[], random: () => number, maxTokens = 24): string {
  const n = Math.floor(random() * (maxTokens + 1));
  let s = "";
  for (let i = 0; i < n; i++) s += tokens[Math.floor(random() * tokens.length)]!;
  return s;
}
