import { eq, inArray, sql } from "drizzle-orm";
import {
  barPassageOutcomes,
  barPassageReports,
  employmentOutcomes,
  employmentReports,
} from "@/db/schema";
import {
  barCompilationUrl,
  BAR_SECTIONS,
  employmentCompilationUrl,
  fetchBarCompilation,
  fetchEmploymentCompilation,
} from "../aba/api";
import {
  classifyBarSheets,
  parseEmploymentSheet,
  parseFirstTimeBarSheet,
  parseJurisdictionSheet,
  parseUltimateBarSheet,
  PARSER_VERSION_BAR,
  PARSER_VERSION_EMPLOYMENT,
  STATUS_CATEGORIES_FOR_TOTAL,
} from "../aba/parseOutcomes";
import { fieldCoverageProblems } from "../aba/schema-guard";
import { readWorkbook, type Sheet } from "../aba/workbook";
import { SOURCES } from "../sources";
import {
  applyRecord,
  ensureDataSource,
  fetchFailureToError,
  flush,
  preload,
  recordError,
  saveSnapshot,
  type RunContext,
} from "../store";
import { checkPassRate, checkSum, nonNegative, percentCheck, type CheckResult } from "../validate";
import { schoolResolver } from "./aba509";
import { latestYearWithSchools } from "./schools";

export type OutcomeOptions = { years: number[]; school?: string };

// ── Employment ──────────────────────────────────────────────────────────────

export async function runEmploymentJob(ctx: RunContext, opts: OutcomeOptions) {
  const src = await ensureDataSource(ctx.db, SOURCES.abaEmployment);
  let years = opts.years;
  if (years.length === 0) {
    const latest = await latestYearWithSchools("employment", new Date().getFullYear());
    if (!latest) {
      await recordError(ctx, {
        stage: "fetch",
        code: "no_school_list",
        message: "No ABA employment school list available",
      });
      return {};
    }
    years = [latest.year];
  }
  const summary: Record<string, unknown> = {};
  for (const year of years) {
    const res = await fetchEmploymentCompilation(year);
    if (!res.ok) {
      await recordError(ctx, fetchFailureToError(res));
      continue;
    }
    const snapshotId = await saveSnapshot(ctx, {
      dataSourceId: src,
      fetched: res,
      title: `ABA Employment Outcomes compilation — class of ${year}`,
      effectiveYear: year,
      parserVersion: PARSER_VERSION_EMPLOYMENT,
    });
    let rows: ReturnType<typeof parseEmploymentSheet>;
    try {
      const sheets = await readWorkbook(res.body);
      rows = parseEmploymentSheet(sheets[0]!);
    } catch (err) {
      await recordError(ctx, {
        stage: "parse",
        code: "employment_sheet",
        message: String(err),
        sourceUrl: employmentCompilationUrl(year),
      });
      continue;
    }
    const employmentProblems = fieldCoverageProblems(rows, [
      { field: "total graduates", present: (r) => r.record.totalGraduates !== null },
      {
        field: "bar-passage-required employment",
        present: (r) => r.record.outcomes.some((o) => o.category === "bar_passage_required"),
      },
    ]);
    if (employmentProblems.length) {
      await recordError(ctx, {
        stage: "parse",
        code: "schema_changed",
        message: `Employment ${year}: ${employmentProblems.join("; ")}. Year not imported; published data unchanged.`,
        sourceUrl: employmentCompilationUrl(year),
        details: { year, problems: employmentProblems },
      });
      summary[String(year)] = { schemaChanged: employmentProblems };
      continue;
    }
    const resolver = await schoolResolver(ctx, "employment", year, opts.school);
    await preload(
      ctx,
      employmentReports,
      ["lawSchoolId", "reportYear"],
      eq(employmentReports.reportYear, year),
    );
    await preload(
      ctx,
      employmentOutcomes,
      ["reportId", "dimension", "category"],
      inArray(
        employmentOutcomes.reportId,
        sql`(select id from employment_reports where report_year = ${year})`,
      ),
    );
    let imported = 0;
    for (const { schoolName, record } of rows) {
      const s = resolver.resolve(schoolName);
      if (!s) continue;
      const statusParts = STATUS_CATEGORIES_FOR_TOTAL.map(
        (c) => record.outcomes.find((o) => o.category === c)?.total,
      ).filter((v): v is number => v !== undefined && v !== null);
      const checks: CheckResult[] = [
        checkSum("status_sum_equals_graduates", statusParts, record.totalGraduates),
        nonNegative("total_graduates", record.totalGraduates),
        ...record.outcomes.map((o) =>
          checkSum(
            `${o.category}_breakdown`,
            [o.ftLt, o.ftSt, o.ptLt, o.ptSt],
            o.dimension === "location" ? null : o.total,
            // Some schools report a category total without the FT/PT × LT/ST breakdown.
            { breakdownOptional: true },
          ),
        ),
      ];
      // ABA employment report year N describes the class that graduated in year N
      // (measured roughly ten months after graduation).
      const report = await applyRecord(ctx, {
        table: employmentReports,
        tableName: "employment_reports",
        key: { lawSchoolId: s.id, reportYear: year },
        values: {
          graduationYear: year,
          totalGraduates: record.totalGraduates,
          employedInForeignCountries: record.employedInForeignCountries,
        },
        lawSchoolId: s.id,
        snapshotId,
        parserVersion: PARSER_VERSION_EMPLOYMENT,
        checks,
        children: {
          table: "employment_outcomes",
          foreignKey: "reportId",
          rows: record.outcomes.map((o) => ({ ...o })),
        },
      });
      if (!report.id) continue; // dry run, or pending review (children kept on the candidate)
      for (const o of record.outcomes) {
        const { dimension, category, ...values } = o;
        await applyRecord(ctx, {
          table: employmentOutcomes,
          tableName: "employment_outcomes",
          key: { reportId: report.id, dimension, category },
          values,
          lawSchoolId: s.id,
          snapshotId,
          provenance: false,
        });
      }
      imported++;
    }
    await flush(ctx);
    const st = resolver.stats();
    summary[String(year)] = {
      imported,
      schoolsNotInCurrentDirectory: st.notInDirectory,
      unresolvedNames: st.unknownNames,
    };
    ctx.log(`employment ${year}: ${imported} schools`);
  }
  return summary;
}

// ── Bar passage ─────────────────────────────────────────────────────────────

function sheetSuffixYear(sheet: Sheet): number | null {
  const m = /_(\d{4})$/.exec(sheet.name);
  return m ? Number(m[1]) : null;
}

export async function runBarJob(ctx: RunContext, opts: OutcomeOptions) {
  const src = await ensureDataSource(ctx.db, SOURCES.abaBar);
  let years = opts.years;
  if (years.length === 0) {
    const latest = await latestYearWithSchools("bar", new Date().getFullYear());
    if (!latest) {
      await recordError(ctx, {
        stage: "fetch",
        code: "no_school_list",
        message: "No ABA bar-passage school list available",
      });
      return {};
    }
    years = [latest.year];
  }
  const summary: Record<string, unknown> = {};
  for (const year of years) {
    const resolver = await schoolResolver(ctx, "bar", year, opts.school);
    await preload(
      ctx,
      barPassageReports,
      ["lawSchoolId", "reportYear", "kind"],
      eq(barPassageReports.reportYear, year),
    );
    await preload(
      ctx,
      barPassageOutcomes,
      ["reportId", "jurisdiction"],
      inArray(
        barPassageOutcomes.reportId,
        sql`(select id from bar_passage_reports where report_year = ${year})`,
      ),
    );
    const yearSummary: Record<string, number> = {};

    // First-time passage + jurisdiction detail.
    const ft = await fetchBarCompilation(year, BAR_SECTIONS.firstTime);
    if (!ft.ok) await recordError(ctx, fetchFailureToError(ft));
    else {
      const snapshotId = await saveSnapshot(ctx, {
        dataSourceId: src,
        fetched: ft,
        title: `ABA Bar Passage compilation — first-time takers (${year} report)`,
        effectiveYear: year,
        parserVersion: PARSER_VERSION_BAR,
      });
      try {
        const { firstTime, jurisdiction } = classifyBarSheets(await readWorkbook(ft.body));
        // A report year describes the previous calendar year's graduates. Older workbooks
        // bundle an earlier cohort as an extra sheet; only the matching cohort is imported so
        // no cohort is attributed to the wrong report year.
        const main =
          firstTime.find((s) => sheetSuffixYear(s) === year - 1) ??
          (firstTime.length === 1 ? firstTime[0] : undefined);
        if (!main) throw new Error(`No first-time sheet for graduates of ${year - 1}`);
        const juris =
          jurisdiction.find((s) => sheetSuffixYear(s) === sheetSuffixYear(main)) ?? jurisdiction[0];
        const jurRows = juris ? parseJurisdictionSheet(juris) : [];
        const firstTimeRows = parseFirstTimeBarSheet(main);
        const barProblems = fieldCoverageProblems(firstTimeRows, [
          { field: "first-time takers", present: (r) => r.record.takers !== null },
          { field: "first-time pass rate", present: (r) => r.record.passPct !== null },
        ]);
        if (barProblems.length) {
          await recordError(ctx, {
            stage: "parse",
            code: "schema_changed",
            message: `Bar ${year} first-time: ${barProblems.join("; ")}. Not imported; published data unchanged.`,
            sourceUrl: barCompilationUrl(year, BAR_SECTIONS.firstTime),
            details: { year, problems: barProblems },
          });
          throw new SchemaChanged();
        }
        let n = 0;
        for (const { schoolName, record } of firstTimeRows) {
          const s = resolver.resolve(schoolName);
          if (!s) continue;
          const jr = jurRows.filter((j) => j.schoolName === schoolName).map((j) => j.record);
          const checks: CheckResult[] = [
            checkPassRate("first_time_rate", record.takers, record.passers, record.passPct),
            percentCheck("pass_pct", record.passPct),
            percentCheck("jurisdiction_pct", record.weightedJurisdictionPct),
            ...(jr.length
              ? [
                  checkSum(
                    "jurisdiction_takers",
                    jr.map((j) => j.takers),
                    record.takers,
                  ),
                  checkSum(
                    "jurisdiction_passers",
                    jr.map((j) => j.passers),
                    record.passers,
                  ),
                ]
              : []),
          ];
          const { graduationYear, ...values } = record;
          const report = await applyRecord(ctx, {
            table: barPassageReports,
            tableName: "bar_passage_reports",
            key: { lawSchoolId: s.id, reportYear: year, kind: "first_time" },
            values: { graduationYear, ...values, measurementPeriod: null },
            lawSchoolId: s.id,
            snapshotId,
            parserVersion: PARSER_VERSION_BAR,
            checks,
            children: {
              table: "bar_passage_outcomes",
              foreignKey: "reportId",
              rows: jr.map((j) => ({ ...j })),
            },
          });
          if (report.id) {
            for (const j of jr) {
              const { jurisdiction: name, ...jv } = j;
              await applyRecord(ctx, {
                table: barPassageOutcomes,
                tableName: "bar_passage_outcomes",
                key: { reportId: report.id, jurisdiction: name },
                values: jv,
                lawSchoolId: s.id,
                snapshotId,
                provenance: false,
              });
            }
          }
          n++;
        }
        yearSummary.firstTime = n;
      } catch (err) {
        if (err instanceof SchemaChanged) yearSummary.firstTimeSchemaChanged = 1;
        else
          await recordError(ctx, {
            stage: "parse",
            code: "bar_first_time",
            message: String(err),
            sourceUrl: barCompilationUrl(year, BAR_SECTIONS.firstTime),
          });
      }
    }

    // Two-year ultimate passage.
    const ul = await fetchBarCompilation(year, BAR_SECTIONS.ultimate);
    if (!ul.ok) await recordError(ctx, fetchFailureToError(ul));
    else {
      const snapshotId = await saveSnapshot(ctx, {
        dataSourceId: src,
        fetched: ul,
        title: `ABA Bar Passage compilation — two-year ultimate (${year} report)`,
        effectiveYear: year,
        parserVersion: PARSER_VERSION_BAR,
      });
      try {
        const { ultimate } = classifyBarSheets(await readWorkbook(ul.body));
        let n = 0;
        for (const sheet of ultimate.slice(0, 1)) {
          for (const { schoolName, record } of parseUltimateBarSheet(sheet)) {
            const s = resolver.resolve(schoolName);
            if (!s) continue;
            const { graduationYear, ...values } = record;
            await applyRecord(ctx, {
              table: barPassageReports,
              tableName: "bar_passage_reports",
              key: { lawSchoolId: s.id, reportYear: year, kind: "ultimate" },
              values: {
                graduationYear,
                ...values,
                measurementPeriod: "Within two years of graduation",
              },
              lawSchoolId: s.id,
              snapshotId,
              parserVersion: PARSER_VERSION_BAR,
              checks: [
                checkPassRate("ultimate_rate", record.takers, record.passers, record.passPct),
                percentCheck("pass_pct", record.passPct),
              ],
            });
            n++;
          }
        }
        yearSummary.ultimate = n;
      } catch (err) {
        await recordError(ctx, {
          stage: "parse",
          code: "bar_ultimate",
          message: String(err),
          sourceUrl: barCompilationUrl(year, BAR_SECTIONS.ultimate),
        });
      }
    }
    await flush(ctx);
    const st = resolver.stats();
    summary[String(year)] = {
      ...yearSummary,
      schoolsNotInCurrentDirectory: st.notInDirectory,
      unresolvedNames: st.unknownNames,
    };
    ctx.log(`bar ${year}: ${JSON.stringify(yearSummary)}`);
  }
  return summary;
}

/** Thrown after a `schema_changed` error has been recorded, to skip the rest of a section. */
class SchemaChanged extends Error {}
