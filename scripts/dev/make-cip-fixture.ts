/**
 * Build tests/fixtures/cip2020-sample.csv from the official NCES file.
 *   npx tsx scripts/dev/make-cip-fixture.ts <path-to-CIPCode2020.csv>
 * The sample keeps the header, three series, and one code the 2020 edition moved, so the
 * parser's handling of inactive codes is exercised on real rows.
 */
import fs from "node:fs";

const src = process.argv[2];
if (!src) throw new Error("Pass the path to CIPCode2020.csv");
const lines = fs.readFileSync(src, "utf8").split(/\r?\n/); // NOSONAR: local CLI; the path is the operator's own argument
const wanted = new Set([
  "45",
  "45.10",
  "45.1001",
  "45.1002",
  "45.06",
  "45.0601",
  "22",
  "22.00",
  "22.0000",
  "22.0001",
  "01",
  "01.03",
  "01.0309",
  "01.10",
  "01.1004",
  "21",
]);
const keep = lines.filter((l, i) => {
  if (i === 0) return true;
  const m = /^="\d\d",="([^"]+)"/.exec(l);
  return !!m && wanted.has(m[1]!);
});
fs.writeFileSync("tests/fixtures/cip2020-sample.csv", keep.join("\n") + "\n");
console.info(`${keep.length - 1} rows written`);
