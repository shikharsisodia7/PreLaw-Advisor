/** Offline evaluation of Council-list ↔ disclosure matching using archived snapshots. */
import { loadEnv } from "../lib/load-env";
import { unpackSnapshotBytes } from "@/ingest/snapshot-bytes";
loadEnv();
const { getDb, getPool } = await import("@/lib/db/client");
const { sourceSnapshots, lawSchools } = await import("@/db/schema");
const { like, isNotNull } = await import("drizzle-orm");
const L = await import("@/ingest/aba/councilList");
const { parseIdentity, pdfText } = await import("@/ingest/aba/parseIdentity");
const db = getDb();
const snap = async (t: string) =>
  L.htmlToLines(
    unpackSnapshotBytes(
      (
        await db
          .select()
          .from(sourceSnapshots)
          .where(like(sourceSnapshots.title, `%${t}%`))
      )[0]!.rawContent!,
    ).toString("utf8"),
  );
const entries = L.parseAlphabeticalList(await snap("— alphabetical"));
const schools = await db.select().from(lawSchools).where(isNotNull(lawSchools.abaSchoolCode));
const pdfs = await db
  .select()
  .from(sourceSnapshots)
  .where(like(sourceSnapshots.title, "%509 Information Report"));
const idByName = new Map<string, Awaited<ReturnType<typeof parseIdentity>>>();
for (const p of pdfs) {
  if (!p.rawContent) continue;
  const idn = parseIdentity(await pdfText(unpackSnapshotBytes(p.rawContent)));
  if (idn) idByName.set(idn.officialName, idn);
}
const cands = schools.map((s) => ({
  key: s.abaSchoolCode!,
  names: [s.abaDisclosureName!, s.name],
  approvalYear: idByName.get(s.name)?.approvalYear ?? null,
}));
const noYear = cands.filter((c) => !c.approvalYear).map((c) => c.names[0]);
console.log("identities parsed", idByName.size, "candidates without approval year:", noYear);
const assigned = L.assignEntries(
  entries.map((e) => ({ name: e.listName, approvalYear: e.approvalYear })),
  cands,
);
const byCode = new Map(cands.map((c) => [c.key, c]));
const show = process.argv.includes("--all");
entries.forEach((e, i) => {
  const k = assigned.get(i);
  if (k === undefined) console.log("UNMATCHED", e.listName, e.approvalYear, e.status);
  else if (show)
    console.log(
      `${e.listName} (${e.approvalYear}) -> ${byCode.get(k)!.names[1]} (${byCode.get(k)!.approvalYear})`,
    );
});
const usedCodes = new Set(assigned.values());
console.log(
  "disclosure schools with no Council entry:",
  cands.filter((c) => !usedCodes.has(c.key)).map((c) => `${c.names[1]} (${c.approvalYear})`),
);
const pt = L.parsePartTimeList(await snap("partTime"));
const dj = L.parseDistanceJdList(await snap("distanceJd"));
const ptA = L.assignEntries(
  pt.map((n) => ({ name: n })),
  cands,
);
console.log(
  "part-time",
  pt.length,
  "assigned",
  ptA.size,
  "unmatched:",
  pt.filter((_, i) => !ptA.has(i)),
);
const djA = L.assignEntries(
  dj.map((d) => ({ name: d.name })),
  cands,
  0.6,
);
console.log(
  "distance",
  dj.length,
  "assigned",
  djA.size,
  "unmatched:",
  dj.filter((_, i) => !djA.has(i)).map((d) => d.name),
);
if (process.argv.includes("--pt"))
  pt.forEach((n, i) => console.log("PT", n, "->", byCode.get(ptA.get(i)!)?.names[1]));
if (process.argv.includes("--dj"))
  dj.forEach((d, i) => console.log("DJ", d.name, "->", byCode.get(djA.get(i)!)?.names[1]));
await getPool().end();
