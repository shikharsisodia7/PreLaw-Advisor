/**
 * Developer sanity check: run the ABA parsers over a directory of downloaded compilation
 * files and report reconciliation failures. Usage:
 *   tsx scripts/dev/sanity-parse.ts <dir>
 */
import fs from "node:fs";
import path from "node:path";
import { readWorkbook } from "@/ingest/aba/workbook";
import {
  parseFirstYearClass,
  parseTuition,
  parseGrants,
  parseBasics,
  parseEnrollment,
  parseAttrition,
  parseTransfers,
  parseFaculty,
  parseCurricular,
} from "@/ingest/aba/parse509";
import {
  classifyBarSheets,
  parseEmploymentSheet,
  parseFirstTimeBarSheet,
  parseJurisdictionSheet,
  parseUltimateBarSheet,
  STATUS_CATEGORIES_FOR_TOTAL,
} from "@/ingest/aba/parseOutcomes";
import { checkPassRate, checkSum, gpaChecks, lsatChecks } from "@/ingest/validate";

const dir = process.argv[2]!;

async function main() {
  const files = fs
    .readdirSync(dir) // NOSONAR: local CLI; the path is the operator's own argument
    .filter((f) => f.endsWith(".xlsx"))
    .sort();
  for (const f of files) {
    const buf = fs.readFileSync(path.join(dir, f));
    const sheets = await readWorkbook(buf);
    const year = Number(/_(\d{4})/.exec(f)?.[1]);
    try {
      if (f.startsWith("eq_")) {
        const rows = parseEmploymentSheet(sheets[0]!);
        let bad = 0;
        for (const { schoolName, record } of rows) {
          const parts = STATUS_CATEGORIES_FOR_TOTAL.map(
            (cat) => record.outcomes.find((o) => o.category === cat)?.total ?? null,
          );
          const present = parts.filter((p) => p !== null) as number[];
          const res = checkSum("status_sum", present, record.totalGraduates);
          if (!res.passed) {
            bad++;
            if (bad <= 2) console.log(`  ${f} ${schoolName}: ${res.message}`);
          }
        }
        const cats = new Set(rows.flatMap((r) => r.record.outcomes.map((o) => o.category)));
        console.log(
          `${f}: ${rows.length} schools, ${cats.size} categories, ${bad} status-sum mismatches`,
        );
      } else if (f.startsWith("bar_")) {
        const { firstTime, jurisdiction, ultimate } = classifyBarSheets(sheets);
        for (const s of firstTime) {
          const rows = parseFirstTimeBarSheet(s);
          const bad = rows.filter(
            (r) => !checkPassRate("p", r.record.takers, r.record.passers, r.record.passPct).passed,
          );
          console.log(
            `${f} [${s.name}] first-time: ${rows.length} schools, grad ${rows[0]?.record.graduationYear}, ${bad.length} rate mismatches`,
          );
          bad
            .slice(0, 2)
            .forEach((b) =>
              console.log("   ", b.schoolName, b.record.takers, b.record.passers, b.record.passPct),
            );
        }
        for (const s of jurisdiction)
          console.log(`${f} [${s.name}] jurisdictions: ${parseJurisdictionSheet(s).length}`);
        for (const s of ultimate) {
          const rows = parseUltimateBarSheet(s);
          const bad = rows.filter(
            (r) => !checkPassRate("p", r.record.takers, r.record.passers, r.record.passPct).passed,
          );
          console.log(
            `${f} [${s.name}] ultimate: ${rows.length} schools, grad ${rows[0]?.record.graduationYear}, ${bad.length} rate mismatches`,
          );
        }
      } else if (f.startsWith("509_") && year >= 2017) {
        const s = sheets[0]!;
        const pick = <T>(rows: { schoolName: string; record: T }[]) =>
          rows.find((r) => /akron/i.test(r.schoolName))?.record;
        if (f.includes("First_Year")) {
          const rows = parseFirstYearClass(s);
          const bad = rows.flatMap((r) =>
            r.record.flatMap((c) =>
              [...lsatChecks(c.lsat25, c.lsat50, c.lsat75), ...gpaChecks(c.gpa25, c.gpa50, c.gpa75)]
                .filter((x) => !x.passed)
                .map((x) => `${r.schoolName}/${c.cohort}: ${x.rule} ${x.message}`),
            ),
          );
          const withLsat = rows.filter((r) => r.record[0]?.lsat50).length;
          const withGre = rows.filter((r) => r.record[0]?.greVerbal50).length;
          const withPt = rows.filter((r) => r.record.some((c) => c.cohort === "part_time")).length;
          console.log(
            `${f}: ${rows.length} schools, lsat50 ${withLsat}, greV50 ${withGre}, pt ${withPt}, ${bad.length} check failures`,
            JSON.stringify(pick(rows)?.[0] ?? null).slice(0, 260),
          );
          bad.slice(0, 3).forEach((b) => console.log("   ", b));
        } else if (f.includes("Tuition")) {
          const rows = parseTuition(s, year);
          console.log(`${f}: ${rows.length}`, JSON.stringify(pick(rows)).slice(0, 400));
        } else if (f.includes("Grants")) {
          const rows = parseGrants(s);
          console.log(`${f}: ${rows.length}`, JSON.stringify(pick(rows)?.[0]).slice(0, 300));
        } else if (f.includes("Basics")) {
          console.log(`${f}:`, JSON.stringify(pick(parseBasics(s))).slice(0, 300));
        } else if (f.includes("Enrollment")) {
          console.log(`${f}:`, JSON.stringify(pick(parseEnrollment(s))));
        } else if (f.includes("Attrition")) {
          console.log(`${f}:`, JSON.stringify(pick(parseAttrition(s))).slice(0, 300));
        } else if (f.includes("Transfers")) {
          console.log(`${f}:`, JSON.stringify(pick(parseTransfers(s))));
        } else if (f.includes("Faculty")) {
          console.log(`${f}:`, JSON.stringify(pick(parseFaculty(s))));
        } else if (f.includes("Curricular")) {
          console.log(`${f}:`, JSON.stringify(pick(parseCurricular(s))));
        }
      }
    } catch (err) {
      console.log(`${f}: ERROR ${err instanceof Error ? err.message : err}`);
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
