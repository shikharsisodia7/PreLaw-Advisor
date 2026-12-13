/**
 * CSV and JSON download helpers shared by every admin export.
 *
 * Every cell is quoted, inner quotes are doubled, and commas and line breaks stay inside the
 * quotes. A cell that a spreadsheet would read as a formula (it starts with `=`, `+`, `-`, `@`,
 * a tab or a carriage return) gets a leading `'` so it opens as text.
 */

const FORMULA_START = /^[=+\-@\t\r]/;

/** Text for one cell: null and undefined are empty, objects are JSON, dates are ISO strings. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value as string | number | boolean | bigint);
}

/** One quoted, formula-safe CSV cell. */
export function csvCell(value: unknown): string {
  const text = cellText(value);
  const safe = FORMULA_START.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** A CSV document with a header row, CRLF line endings and a trailing line break. */
export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) lines.push(row.map(csvCell).join(","));
  return lines.join("\r\n") + "\r\n";
}

const NO_STORE = { "cache-control": "no-store" } as const;

/** A CSV file download. */
export function csvDownload(filename: string, csv: string): Response {
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      ...NO_STORE,
    },
  });
}

/** A JSON file download. */
export function jsonDownload(filename: string, data: unknown): Response {
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      ...NO_STORE,
    },
  });
}
