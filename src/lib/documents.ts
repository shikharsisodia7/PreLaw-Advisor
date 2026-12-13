/** Kinds of private documents, with their labels (shared by the uploader, API and actions). */
export const DOCUMENT_KINDS = [
  "resume",
  "personal_statement",
  "supplemental_essay",
  "addendum",
  "transcript_unofficial",
  "scholarship_letter",
  "decision_letter",
  "other",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  resume: "Résumé",
  personal_statement: "Personal statement",
  supplemental_essay: "Supplemental essay",
  addendum: "Addendum",
  transcript_unofficial: "Unofficial transcript (planning copy)",
  scholarship_letter: "Scholarship letter",
  decision_letter: "Decision letter",
  other: "Other",
};
