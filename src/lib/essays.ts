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
