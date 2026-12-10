/**
 * Reads the headline figures from an individual Standard 509 PDF (text extracted with
 * `pdfText`) so they can be compared with the values imported from the ABA's compilation
 * files. Deterministic: a figure is returned only when its printed label is found, and the
 * reconciler never changes stored data. No language model is used.
 */
export const PARSER_VERSION_RECONCILE = "aba509-pdf-reconcile-v1";

export type PdfFigures = {
  applications: number | null;
  offers: number | null;
  acceptanceRate: number | null;
  firstYearAll: number | null;
  gpa75: number | null;
  gpa50: number | null;
  gpa25: number | null;
  lsat75: number | null;
  lsat50: number | null;
  lsat25: number | null;
  livingOffCampus: number | null;
};

export const FIGURE_LABELS: Record<keyof PdfFigures, string> = {
  applications: "Completed applications",
  offers: "Offers of admission",
  acceptanceRate: "Acceptance rate",
  firstYearAll: "Total in first-year class",
  gpa75: "UGPA 75th percentile",
  gpa50: "UGPA 50th percentile",
  gpa25: "UGPA 25th percentile",
  lsat75: "LSAT 75th percentile",
  lsat50: "LSAT 50th percentile",
  lsat25: "LSAT 25th percentile",
  livingOffCampus: "Living off campus",
};

const num = (s: string | undefined) => {
  if (s === undefined) return null;
  const n = Number(s.replace(/[$,%\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};

function line(text: string, re: RegExp): string | undefined {
  return re.exec(text)?.[1];
}

/** The "All" column of a percentile row inside the block that starts with `header`. */
function percentile(text: string, header: RegExp, pct: 25 | 50 | 75): number | null {
  const m = header.exec(text);
  if (!m) return null;
  const block = text.slice(m.index, m.index + 900);
  const row = new RegExp(String.raw`^${pct}th Percentile\s+([\d.]+)`, "m").exec(block);
  return num(row?.[1]);
}

export function parse509PdfFigures(text: string): PdfFigures {
  return {
    applications: num(line(text, /^Completed Applications\s+([\d,]+)\s*$/m)),
    offers: num(line(text, /^Offers of Admission\s+([\d,]+)\s*$/m)),
    acceptanceRate: num(line(text, /^Acceptance Rate \(Percent\)\s+([\d.]+)%/m)),
    firstYearAll: num(line(text, /^Total in First-year class\s+([\d,]+)/m)),
    gpa75: percentile(text, /^UGPA All\b/m, 75),
    gpa50: percentile(text, /^UGPA All\b/m, 50),
    gpa25: percentile(text, /^UGPA All\b/m, 25),
    lsat75: percentile(text, /^LSAT All\b/m, 75),
    lsat50: percentile(text, /^LSAT All\b/m, 50),
    lsat25: percentile(text, /^LSAT All\b/m, 25),
    livingOffCampus: num(line(text, /^Living Off Campus\s+\$([\d,]+)/m)),
  };
}

export type Comparison = {
  field: keyof PdfFigures;
  pdf: number | null;
  stored: number | null;
  verdict: "match" | "mismatch" | "pdf_missing" | "stored_missing";
};

/** Values match when equal within rounding (two decimals for GPA and percentages). */
export function compareFigures(
  pdf: PdfFigures,
  stored: Partial<Record<keyof PdfFigures, number | null>>,
): Comparison[] {
  return (Object.keys(FIGURE_LABELS) as (keyof PdfFigures)[]).map((field) => {
    const p = pdf[field];
    const s = stored[field] ?? null;
    if (p === null && s === null) return { field, pdf: p, stored: s, verdict: "match" };
    if (p === null) return { field, pdf: p, stored: s, verdict: "pdf_missing" };
    if (s === null) return { field, pdf: p, stored: s, verdict: "stored_missing" };
    const tol = /gpa|acceptance/i.test(field) ? 0.006 : 0.5;
    return { field, pdf: p, stored: s, verdict: Math.abs(p - s) <= tol ? "match" : "mismatch" };
  });
}
