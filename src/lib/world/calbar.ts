import type { StateBarCategory } from "@/db/schema";

export const CALBAR_URL = "https://www.calbar.ca.gov/admissions/law-schools/law-schools-directory";

export type CalBarSchool = {
  name: string;
  category: StateBarCategory;
  branchNote: string | null;
  markerNote: string | null;
  address: string | null;
  city: string | null;
  websiteUrl: string | null;
};

/** The directory's blocks that list schools outside the ABA list. The ABA block is ignored. */
const BLOCKS: Record<string, StateBarCategory> = {
  jointly_accredited_block: "jointly_accredited",
  committee_schools_block: "state_accredited",
  registered_unaccredited_correspondence_block: "unaccredited_correspondence",
  registered_unaccredited_distance_block: "unaccredited_distance",
  fixed_facility_block: "unaccredited_fixed_facility",
};

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&nbsp;": " ",
  "&quot;": '"',
  "&#039;": "'",
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
};
const text = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:amp|nbsp|quot|#0?39|lt|gt);/g, (m) => ENTITIES[m] ?? m)
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

/** The footnote the page attaches to "*" or "**", found in the page's own text. */
function footnotes(html: string): Map<string, string> {
  const out = new Map<string, string>();
  const plain = text(html).join(" ");
  const one = /\*This law school (is not accepting[^*]*?\.)/.exec(plain);
  const two = /\*\*This law school (was previously[^*]*?\.\s*Its California[^*]*?\.)/.exec(plain);
  if (one) out.set("*", `This law school ${one[1]}`);
  if (two) out.set("**", `This law school ${two[1]}`);
  return out;
}

export function parseCalBarSchools(html: string): CalBarSchool[] {
  const notes = footnotes(html);
  const starts = [...html.matchAll(/view-display-id-([a-z_]+)/g)].map((m) => ({
    id: m[1]!,
    at: m.index!,
  }));
  const rows: CalBarSchool[] = [];
  starts.forEach((s, i) => {
    const category = BLOCKS[s.id];
    if (!category) return;
    const block = html.slice(s.at, starts[i + 1]?.at ?? html.length);
    for (const art of block.matchAll(/<article[\s\S]*?<\/article>/g)) {
      const a = art[0];
      const rawName = /field--name-title[^>]*>([\s\S]*?)<\/span>/.exec(a)?.[1];
      if (!rawName) continue;
      const nameText = text(rawName).join(" ");
      const marks = /(\*+)$/.exec(nameText)?.[1] ?? "";
      const name = nameText.replace(/\*+$/, "").trim();
      const addr = /field--name-field-school-address[^>]*>([\s\S]*?)<\/div>/.exec(a)?.[1];
      const lines = addr ? text(addr) : [];
      const branchNote = lines.find((l) => /^\(.*\)$/.test(l)) ?? null;
      const rest = lines.filter((l) => l !== branchNote);
      const cityLine = rest.at(-1) ?? "";
      const city = /^(.+),\s*CA\b/.exec(cityLine)?.[1] ?? null;
      const site = /field--name-field-website[\s\S]*?href="([^"]+)"/.exec(a)?.[1] ?? null;
      rows.push({
        name,
        category,
        branchNote,
        markerNote: marks ? (notes.get(marks) ?? null) : null,
        address: rest.length ? rest.join(", ") : null,
        city,
        websiteUrl: site && /^https?:\/\//i.test(site) ? site.replace(/&amp;/g, "&") : null,
      });
    }
  });
  return rows;
}
