import { describe, expect, it } from "vitest";
import { parseCalBarSchools } from "@/lib/world/calbar";

const article = (name: string, addr: string, site: string) => `
<article class="node"><h2><span class="field field--name-title">${name}</span></h2>
<div class="field field--name-field-school-address"><p>${addr}</p></div>
<div class="field field--name-field-website"><a href="${site}" target="_blank">${site}</a></div></article>`;

const page = `
<div class="view-display-id-aba_approved_block">${article("Stanford Law School", "559 Nathan Abbott Way<br>Stanford, CA 94305", "https://law.stanford.edu")}</div>
<div class="view-display-id-committee_schools_block">
${article("Empire College of Law", "(A branch campus of Monterey College of Law)<br>3035 Cleveland Avenue<br>Santa Rosa, CA 95403", "https://www.empirecollegeoflaw.org")}
${article("St. Francis School of Law*", "1 Main St<br>Newport Beach, CA 92660", "javascript:alert(1)")}
</div>
<div class="view-display-id-registered_unaccredited_distance_block">${article("Example &amp; Sons School of Law", "5 Way<br>Ventura, CA 93003", "https://www.example.com")}</div>
<p>*This law school is not accepting new students and will close permanently in 2027.</p>`;

describe("parseCalBarSchools", () => {
  const rows = parseCalBarSchools(page);
  it("ignores the ABA block and groups the rest as the State Bar does", () => {
    expect(rows.map((r) => [r.name, r.category])).toEqual([
      ["Empire College of Law", "state_accredited"],
      ["St. Francis School of Law", "state_accredited"],
      ["Example & Sons School of Law", "unaccredited_distance"],
    ]);
  });
  it("keeps the branch note, city and the page's own footnote", () => {
    expect(rows[0]).toMatchObject({
      branchNote: "(A branch campus of Monterey College of Law)",
      city: "Santa Rosa",
    });
    expect(rows[1]!.markerNote).toBe(
      "This law school is not accepting new students and will close permanently in 2027.",
    );
  });
  it("drops a website that is not http(s)", () => {
    expect(rows[1]!.websiteUrl).toBeNull();
    expect(rows[0]!.websiteUrl).toBe("https://www.empirecollegeoflaw.org");
  });
});
