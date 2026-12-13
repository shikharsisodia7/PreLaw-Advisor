/**
 * Turn a reviewer's reading of an exported queue into decisions for `admin:review apply`.
 *
 *   npx tsx scripts/admin/review-decide.ts <entity_table> <dir> <out.json>
 *
 * Reads, from <dir>:
 *   <table>.index.json          numbers → candidate ids (from review-export)
 *   <table>.duplicates.json     exact duplicates found at export
 *   <table>.rejects.*.json      { "<reason>": [numbers…] } written by the reviewer
 *
 * Every numbered candidate the reviewer did not reject is approved. Each decision carries a
 * note stating the ground, because a decision without a reason cannot be audited.
 */
import fs from "node:fs";
import path from "node:path";

const [table, dir, out] = process.argv.slice(2);
if (!table || !dir || !out) {
  console.error("Usage: npx tsx scripts/admin/review-decide.ts <entity_table> <dir> <out.json>");
  process.exit(2);
}

const REASONS: Record<string, string> = {
  generic: "A category heading or generic label, not the name of a specific program.",
  not_a_program: "Navigation, news, logistics or a page about a program, not a program itself.",
  external_or_unclear_owner:
    "Belongs to another organization or another part of the university, is not an offering for J.D. students, or its owner cannot be told from the school's page.",
  duplicate: "Duplicate or variant wording of a program approved under another name.",
  course_or_competition:
    "A course title, a list entry that is not a formal concentration, or an outside competition, not a structured program of the school.",
  wrong_program_kind:
    "Filed under the wrong kind of program (for example a center filed as a moot court team), so it would be listed in the wrong place.",
  mangled_name:
    "The extracted name includes text that is not part of the program's name, so it would be published inaccurately.",
  wrong_area: "The program's name does not show that it belongs to this area of law.",
  too_broad:
    "The match rests on a general word; the program is not specifically about this area of law.",
  wrong_page:
    "The source page is about another program or applicant group (LL.M., S.J.D., master's, transfer, visiting, undergraduate or a named pathway), not first-year J.D. admission.",
  worse_source:
    "The proposed link is a less specific or less stable page than the one already recorded.",
  out_of_cycle: "The evidence refers to an earlier admission cycle, not the current one.",
  wrong_kind:
    "The quoted text is about something other than the field it was filed under (a test date, deposit, aid form, decision date or another deadline).",
  unsupported:
    "The quoted text does not establish the value: it is conditional, applies to some applicants only, contradicts the value or does not state it.",
};

const APPROVE: Record<string, string> = {
  programs:
    "Named on the school's own site as a specific program of this type; name and type checked against the listing.",
  program_practice_area_links:
    "The program's name states this area of law, and the program is verified from the school's own site.",
  admissions:
    "Stated on the school's own J.D. admissions page for the current cycle; value checked against the quoted text.",
};

const index = JSON.parse(fs.readFileSync(path.join(dir, `${table}.index.json`), "utf8")) as {
  n: number;
  id: string;
}[];
const duplicatesFile = path.join(dir, `${table}.duplicates.json`);
const duplicates = (
  fs.existsSync(duplicatesFile) ? JSON.parse(fs.readFileSync(duplicatesFile, "utf8")) : []
) as { id: string; of: string }[];

const rejected = new Map<number, string>();
for (const f of fs.readdirSync(dir)) {
  if (!f.startsWith(`${table}.rejects.`) || !f.endsWith(".json")) continue;
  const data = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as Record<string, number[]>;
  for (const [reason, numbers] of Object.entries(data)) {
    if (!REASONS[reason]) throw new Error(`Unknown reason "${reason}" in ${f}`);
    for (const n of numbers) if (!rejected.has(n)) rejected.set(n, reason);
  }
}

const known = new Set(index.map((i) => i.n));
for (const n of rejected.keys()) if (!known.has(n)) throw new Error(`No candidate numbered ${n}`);

const decisions = [
  ...index.map(({ n, id }) =>
    rejected.has(n)
      ? { id, decision: "reject" as const, note: REASONS[rejected.get(n)!]! }
      : {
          id,
          decision: "approve" as const,
          note: APPROVE[table] ?? "Checked against the evidence.",
        },
  ),
  ...duplicates.map((d) => ({
    id: d.id,
    decision: "reject" as const,
    note: `Duplicate of “${d.of}” at the same school.`,
  })),
];
fs.writeFileSync(out, JSON.stringify(decisions));
const approved = decisions.filter((d) => d.decision === "approve").length;
console.log(
  `${decisions.length} decisions: ${approved} approve, ${decisions.length - approved} reject`,
);
const tally: Record<string, number> = {};
for (const r of rejected.values()) tally[r] = (tally[r] ?? 0) + 1;
console.log(JSON.stringify({ ...tally, exact_duplicates: duplicates.length }));
