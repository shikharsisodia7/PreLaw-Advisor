import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { externalScholarships } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { publicQuery } from "@/lib/public-cache";

/**
 * Where to look for money beyond a school's own grants. Links only: no provider's database is
 * copied. Specific outside scholarships are listed in the Scholarship Finder (`/scholarships`)
 * only after a reviewer read the provider's own page (`external_scholarships`, verified).
 */
export const AID_RESOURCES: { name: string; href: string; what: string }[] = [
  {
    name: "AccessLex Institute",
    href: "https://www.accesslex.org/aspiring-law-students",
    what: "Free guides for aspiring law students on paying for law school, plus its scholarship databank.",
  },
  {
    name: "AccessLex scholarship databank",
    href: "https://www.accesslex.org/databank",
    what: "A searchable list of outside law school scholarships kept by AccessLex. Search it there; PreLaw Advisor does not copy it.",
  },
  {
    name: "Federal Student Aid (FAFSA)",
    href: "https://studentaid.gov/",
    what: "The U.S. Department of Education site for the FAFSA and federal graduate loans. Many schools also use the FAFSA for need-based grants.",
  },
  {
    name: "ABA Standard 509 reports",
    href: "https://www.abarequireddisclosures.org/requiredDisclosure",
    what: "Each school’s official report, including grant distributions and conditional-scholarship retention, as shown on PreLaw Advisor’s school pages.",
  },
];

/** The guidance links as a list (also used on /scholarships). */
export function AidResourceList() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {AID_RESOURCES.map((r) => (
        <li key={r.href} className="border-border bg-surface rounded-lg border p-4">
          <a href={r.href} target="_blank" rel="noopener noreferrer" className="link font-semibold">
            {r.name}
            <ExternalLink className="ml-1 inline h-3.5 w-3.5" aria-hidden />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <p className="text-fg-muted mt-1 text-sm">{r.what}</p>
        </li>
      ))}
    </ul>
  );
}

export async function ScholarshipResources({
  headingLevel = 2,
}: Readonly<{ headingLevel?: 2 | 3 }>) {
  const [row] = await publicQuery(
    getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(externalScholarships)
      .where(eq(externalScholarships.verificationStatus, "verified")),
  );
  const verified = row?.n ?? 0;
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby="aid-resources-h" className="space-y-4">
      <H id="aid-resources-h" className="t-h3 text-[1.375rem]">
        Outside scholarships and aid resources
      </H>
      <p className="text-fg-muted max-w-3xl text-sm">
        A school&rsquo;s grant figures describe awards to past students. Your own aid offer comes
        from each school after you apply, and outside scholarships are applied for separately.
      </p>
      <AidResourceList />
      {verified > 0 ? (
        <p className="text-sm">
          <Link className="link font-semibold" href="/scholarships">
            Search {verified.toLocaleString("en-US")} outside scholarships in the Scholarship Finder
          </Link>
          <span className="text-fg-muted">
            {" "}
            — each one checked on the provider&rsquo;s own page.
          </span>
        </p>
      ) : null}
    </section>
  );
}
