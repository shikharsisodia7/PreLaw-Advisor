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
/**
 * Remove every `<...>` tag (at least one character inside); a linear-time equivalent of
 * `s.replace(/<[^>]+>/g, "")`.
 */
function stripTags(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf("<", i);
    if (lt < 0) break;
    const gt = s.indexOf(">", lt + 1);
    // No ">" after this "<" means no later "<" can close a tag either.
    if (gt < 0) break;
    if (gt === lt + 1) {
      // "<>" is not a tag: keep the "<" and look again from the ">".
      out += s.slice(i, lt + 1);
      i = lt + 1;
      continue;
    }
    out += s.slice(i, lt);
    i = gt + 1;
  }
  return out + s.slice(i);
}

/** Length of the run of `ch` at the end of `s`. */
function trailingRun(s: string, ch: string): number {
  let n = 0;
  while (n < s.length && s[s.length - 1 - n] === ch) n++;
  return n;
}

const text = (s: string) =>
  stripTags(s.replace(/<br\s*\/?>/gi, "\n"))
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
      const stars = trailingRun(nameText, "*");
      const marks = nameText.slice(nameText.length - stars);
      const name = nameText.slice(0, nameText.length - stars).trim();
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
        websiteUrl: site && /^https?:\/\//i.test(site) ? site.replaceAll("&amp;", "&") : null,
      });
    }
  });
  return rows;
}
