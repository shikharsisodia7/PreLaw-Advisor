import { and, eq, isNotNull } from "drizzle-orm";
import { admissionsStatistics, costOfAttendanceComponents, lawSchools } from "@/db/schema";
import { fetchIndividual509Pdf, individual509Url } from "../aba/api";
import { pdfText } from "../aba/parseIdentity";
import {
  compareFigures,
  FIGURE_LABELS,
  parse509PdfFigures,
  PARSER_VERSION_RECONCILE,
} from "../aba/reconcile509";
import { SOURCES } from "../sources";
import {
  ensureDataSource,
  fetchFailureToError,
  recordError,
  saveSnapshot,
  type RunContext,
} from "../store";

export type ReconcileOptions = { year: number; school?: string; limit?: number };

/**
 * Cross-checks imported compilation values against each school's individual Standard 509 PDF
 * (`npm run data:reconcile509 -- --year 2025`). The PDF is stored as a snapshot. A disagreement
 * is recorded as a `pdf_compilation_mismatch` error for a reviewer; nothing is changed, because
 * the compilation and the PDF are both official and only a person can say which is current.
 */
export async function runReconcile509Job(ctx: RunContext, opts: ReconcileOptions) {
  const src = await ensureDataSource(ctx.db, SOURCES.aba509);
  const f = opts.school?.toLowerCase();
  const schools = (
    await ctx.db
      .select({
        id: lawSchools.id,
        slug: lawSchools.slug,
        name: lawSchools.name,
        code: lawSchools.abaSchoolCode,
      })
      .from(lawSchools)
      .where(and(isNotNull(lawSchools.abaSchoolCode), eq(lawSchools.directoryStatus, "active")))
  ).filter((s) => !f || s.slug.includes(f) || String(s.code) === f);
  const list = opts.limit ? schools.slice(0, opts.limit) : schools;
  const tally = {
    schools: 0,
    matched: 0,
    mismatched: 0,
    unreadable: 0,
    fetchFailed: 0,
    noStoredRow: 0,
  };
  const fieldTally = { match: 0, mismatch: 0, pdf_missing: 0, stored_missing: 0 };
  const mismatches: { school: string; field: string; pdf: number | null; stored: number | null }[] =
    [];

  for (const s of list) {
    ctx.counters.seen++;
    const [all] = await ctx.db
      .select()
      .from(admissionsStatistics)
      .where(
        and(
          eq(admissionsStatistics.lawSchoolId, s.id),
          eq(admissionsStatistics.reportYear, opts.year),
          eq(admissionsStatistics.cohort, "all"),
          eq(admissionsStatistics.verificationStatus, "verified"),
        ),
      )
      .limit(1);
    if (!all) {
      tally.noStoredRow++;
      continue;
    }
    const res = await fetchIndividual509Pdf(s.code!, opts.year);
    if (!res.ok) {
      tally.fetchFailed++;
      await recordError(ctx, { ...fetchFailureToError(res), lawSchoolId: s.id });
      continue;
    }
    await saveSnapshot(ctx, {
      dataSourceId: src,
      fetched: res,
      title: `${s.name} — ${opts.year} Standard 509 Information Report`,
      effectiveYear: opts.year,
      parserVersion: PARSER_VERSION_RECONCILE,
      lawSchoolId: s.id,
    });
    let text: string;
    try {
      text = await pdfText(res.body);
    } catch (err) {
      tally.unreadable++;
      await recordError(ctx, {
        stage: "parse",
        code: "pdf_unreadable",
        message: String(err).slice(0, 300),
        lawSchoolId: s.id,
        sourceUrl: individual509Url(s.code!, opts.year),
      });
      continue;
    }
    const pdf = parse509PdfFigures(text);
    if (pdf.applications === null && pdf.lsat50 === null && pdf.gpa50 === null) {
      tally.unreadable++;
      await recordError(ctx, {
        stage: "parse",
        code: "pdf_layout_unrecognized",
        message: `${opts.year} 509 PDF for ${s.name}: no labelled first-year figures found`,
        lawSchoolId: s.id,
        sourceUrl: individual509Url(s.code!, opts.year),
      });
      continue;
    }
    const [living] = await ctx.db
      .select({ amount: costOfAttendanceComponents.amount })
      .from(costOfAttendanceComponents)
      .where(
        and(
          eq(costOfAttendanceComponents.lawSchoolId, s.id),
          eq(costOfAttendanceComponents.academicYear, `${opts.year}-${opts.year + 1}`),
          eq(costOfAttendanceComponents.component, "living_off_campus"),
          eq(costOfAttendanceComponents.verificationStatus, "verified"),
        ),
      )
      .limit(1);
    const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    const results = compareFigures(pdf, {
      applications: all.applications,
      offers: all.offers,
      acceptanceRate: n(all.acceptanceRate),
      firstYearAll: all.firstYearEnrollment,
      gpa75: n(all.gpa75),
      gpa50: n(all.gpa50),
      gpa25: n(all.gpa25),
      lsat75: all.lsat75,
      lsat50: all.lsat50,
      lsat25: all.lsat25,
      livingOffCampus: n(living?.amount),
    });
    tally.schools++;
    for (const r of results) fieldTally[r.verdict]++;
    const bad = results.filter((r) => r.verdict === "mismatch");
    if (!bad.length) tally.matched++;
    else {
      tally.mismatched++;
      for (const b of bad) {
        mismatches.push({ school: s.slug, field: b.field, pdf: b.pdf, stored: b.stored });
        await recordError(ctx, {
          stage: "validate",
          code: "pdf_compilation_mismatch",
          message: `${s.name} ${opts.year}: ${FIGURE_LABELS[b.field]} is ${b.pdf} in the school's 509 PDF and ${b.stored} in the ABA compilation`,
          lawSchoolId: s.id,
          sourceUrl: individual509Url(s.code!, opts.year),
          details: { field: b.field, pdf: b.pdf, stored: b.stored, year: opts.year },
        });
      }
    }
  }
  return { year: opts.year, ...tally, fields: fieldTally, mismatches: mismatches.slice(0, 200) };
}
