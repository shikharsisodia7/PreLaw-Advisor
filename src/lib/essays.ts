import { trimChars } from "@/lib/linear-text";
export const ESSAY_KINDS = [
  "personal_statement",
  "diversity",
  "why_school",
  "addendum",
  "optional",
  "supplemental",
  "character_fitness",
  "other",
] as const;

export const ESSAY_KIND_LABELS: Record<string, string> = {
  personal_statement: "Personal statement",
  diversity: "Diversity / perspective statement",
  why_school: "“Why this school” essay",
  addendum: "Addendum",
  optional: "Optional essay",
  supplemental: "Supplemental essay",
  character_fitness: "Character & fitness explanation",
  other: "Other",
};

const pagesText = (n: number) => (n === 1 ? "1 page" : `${n} pages`);

/** "650 words · 2 pages" from the limits the student recorded, or null when none were. */
export function essayLimitsText(e: {
  wordLimit: number | null;
  characterLimit: number | null;
  pageLimit: number | null;
}): string | null {
  const parts = [
    e.wordLimit ? `${e.wordLimit.toLocaleString("en-US")} words` : null,
    e.characterLimit ? `${e.characterLimit.toLocaleString("en-US")} characters` : null,
    e.pageLimit ? pagesText(e.pageLimit) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/** A safe download name: "personal-statement-v3.txt". */
export function essayFileName(title: string, version: number | null): string {
  const dashed = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  const slug = trimChars(dashed, "-").slice(0, 60) || "essay";
  const suffix = version ? `-v${version}` : "";
  return `${slug}${suffix}.txt`;
}

/**
 * Plain-text export of one essay version: a short header (title, kind, prompt, limits, version)
 * and the text exactly as saved. Line endings are CRLF so the file opens cleanly everywhere.
 */
export function essayPlainText(e: {
  title: string;
  kindLabel: string;
  promptText: string | null;
  limits: string | null;
  version: { number: number; savedOn: string; wordCount: number; content: string } | null;
}): string {
  const lines = [
    e.title,
    e.kindLabel,
    ...(e.promptText ? ["", `Prompt: ${e.promptText}`] : []),
    ...(e.limits ? [`Limit: ${e.limits}`] : []),
    e.version
      ? `Version ${e.version.number}, saved ${e.version.savedOn} · ${e.version.wordCount} words`
      : "No saved version yet",
    "",
    e.version?.content ?? "",
  ];
  return `${lines.join("\n").replace(/\r?\n/g, "\r\n")}\r\n`;
}

/** `?v=3` → 3; anything else → null (latest). */
export function parseVersion(v: string | undefined | null): number | null {
  if (!v || !/^\d{1,3}$/.test(v)) return null;
  const n = Number(v);
  return n >= 1 && n <= 500 ? n : null;
}
