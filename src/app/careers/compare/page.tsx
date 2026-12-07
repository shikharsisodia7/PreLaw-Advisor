import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getCareersForCompare, listCareers, type CompareCareer } from "@/server/careers";
import { findCareer } from "@/lib/careers/catalog";
import { formatOutlook, formatWage } from "@/lib/careers/format";
import {
  EDUCATION_LABELS,
  familyLabel,
  NOT_REPORTED,
  PATHWAY_LABELS,
  REQUIRES_JD_LABELS,
  REQUIRES_LICENSE_LABELS,
} from "@/lib/careers/labels";
import { compareHref, MAX_COMPARE, parseCompareSlugs } from "@/lib/careers/search";
import { careerSettingLabel } from "@/lib/taxonomy/career-settings";
import { safeExternalUrl } from "@/components/data/source";
import { Band, PageMasthead } from "@/components/editorial/layout";
import { formatMonthYear } from "@/components/editorial/data";
import { DataTable, Td, Th } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { Select } from "@/components/ui/form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Compare legal careers",
  description:
    "Up to four legal careers side by side: J.D. and license requirements, education, settings and verified official figures. No career is ranked.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

type RowDef = { label: string; cell: (x: CompareCareer) => ReactNode };

const ROWS: RowDef[] = [
  { label: "Family", cell: (x) => familyLabel(x.career.family) },
  { label: "Pathway", cell: (x) => PATHWAY_LABELS[x.career.pathway] },
  { label: "J.D.", cell: (x) => REQUIRES_JD_LABELS[x.career.requires_jd] },
  {
    label: "Law license (bar admission)",
    cell: (x) => REQUIRES_LICENSE_LABELS[x.career.requires_license],
  },
  {
    label: "Typical minimum education",
    cell: (x) => EDUCATION_LABELS[x.career.education_minimum],
  },
  { label: "Other credential", cell: (x) => x.career.certification ?? "None listed" },
  { label: "Education notes", cell: (x) => x.career.education_notes ?? "Not described" },
  {
    label: "Career settings",
    cell: (x) =>
      x.career.career_settings.length
        ? x.career.career_settings.map(careerSettingLabel).join(", ")
        : "Not described",
  },
  {
    label: "Areas of law",
    cell: (x) =>
      x.areas.length ? (
        <ul className="space-y-1">
          {x.areas.map((a) => (
            <li key={a.slug}>
              <Link href={`/areas-of-law/${a.slug}`} className="link">
                {a.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        "None linked"
      ),
  },
  {
    label: "Median annual wage (verified)",
    cell: (x) =>
      x.labor && x.labor.median_annual_wage ? (
        <>
          <span className="num font-semibold">{formatWage(x.labor.median_annual_wage)}</span>
          <span className="t-meta block">
            {x.labor.occupation_title} (SOC {x.labor.soc_code}), {x.labor.reference_period}
          </span>
        </>
      ) : (
        NOT_REPORTED
      ),
  },
  {
    label: "Projected employment change",
    cell: (x) => (x.labor ? formatOutlook(x.labor) : NOT_REPORTED),
  },
  {
    label: "Figure source",
    cell: (x) => {
      const href = safeExternalUrl(x.labor?.source_url);
      return x.labor && href ? (
        <>
          <a href={href} target="_blank" rel="noopener noreferrer" className="link">
            {x.labor.source_organization}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <span className="t-meta block">Retrieved {formatMonthYear(x.labor.retrieved_on)}</span>
        </>
      ) : (
        "None"
      );
    },
  },
];

export default async function CompareCareersPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { slugs, dropped } = parseCompareSlugs(sp.c);
  const [items, all] = await Promise.all([getCareersForCompare(slugs), listCareers()]);
  const shown = items.map((x) => x.career.slug);
  const unknown = slugs.filter((s) => !shown.includes(s));
  const addable = all.filter((c) => !shown.includes(c.slug));
  const sharedOccupation =
    items.length > 1 &&
    items.every((x) => x.labor) &&
    new Set(items.map((x) => `${x.labor!.soc_code}|${x.labor!.occupation_title}`)).size === 1;

  return (
    <div>
      <PageMasthead
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/careers", label: "Legal careers" },
          { label: "Compare" },
        ]}
        eyebrow="Legal careers"
        title="Compare careers"
        lead={`Up to ${MAX_COMPARE} careers side by side. Requirements and verified official figures only; no career is ranked or called better than another.`}
      />

      <Band flush innerClassName="py-10 sm:py-14">
        {dropped > 0 ? (
          <p role="status" className="border-border bg-band-warm mb-6 rounded-lg border px-4 py-3">
            Only {MAX_COMPARE} careers can be compared at once, so {dropped}{" "}
            {dropped === 1 ? "was" : "were"} left out.
          </p>
        ) : null}
        {unknown.length ? (
          <p role="status" className="border-border bg-band-warm mb-6 rounded-lg border px-4 py-3">
            Not found: {unknown.join(", ")}.
          </p>
        ) : null}

        {items.length ? (
          <DataTable caption="Selected careers compared side by side. Columns are in the order you chose.">
            <thead>
              <tr>
                <Th className="w-48">
                  <span className="sr-only">Attribute</span>
                </Th>
                {items.map((x) => (
                  <Th key={x.career.slug} className="normal-case">
                    <Link
                      href={`/careers/${x.career.slug}`}
                      className="link text-fg text-sm font-bold tracking-normal"
                    >
                      {x.career.title}
                    </Link>
                    <Link
                      href={compareHref(shown, x.career.slug)}
                      className="link ml-2 text-xs font-normal tracking-normal"
                    >
                      Remove<span className="sr-only"> {x.career.title}</span>
                    </Link>
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.label}>
                  <th
                    scope="row"
                    className="border-border text-fg-muted border-b px-3 py-2.5 text-left align-top text-sm font-medium"
                  >
                    {r.label}
                  </th>
                  {items.map((x) => (
                    <Td key={x.career.slug} className="min-w-[12rem]">
                      {r.cell(x)}
                    </Td>
                  ))}
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <EmptyState
            title="No careers selected"
            action={
              <Link href="/careers" className="link text-sm">
                Browse legal careers
              </Link>
            }
          >
            Choose a career below, or tick careers on the career list and press Compare.
          </EmptyState>
        )}

        {items.length ? (
          <div className="text-fg-muted mt-4 max-w-3xl space-y-2 text-sm">
            {sharedOccupation ? (
              <p>
                These careers share one official occupation, so their figures are identical. BLS
                does not publish separate figures for them.
              </p>
            ) : null}
            <p>
              Wages are medians for a whole occupation nationwide, not starting salaries. &ldquo;
              {NOT_REPORTED}&rdquo; means no official occupation corresponds to the role
              {items.some((x) => !x.labor && findCareer(x.career.slug)?.soc)
                ? " or its figure has not been verified yet"
                : ""}
              ; nothing is estimated.
            </p>
          </div>
        ) : null}

        {shown.length < MAX_COMPARE && addable.length ? (
          <form method="get" action="/careers/compare" className="mt-10 max-w-xl">
            {shown.length ? <input type="hidden" name="c" value={shown.join(",")} /> : null}
            <label htmlFor="add-career" className="text-fg block text-sm font-medium">
              Add a career ({shown.length} of {MAX_COMPARE} chosen)
            </label>
            <div className="mt-1.5 flex gap-2">
              <Select id="add-career" name="c" defaultValue="" required>
                <option value="" disabled>
                  Choose a career
                </option>
                {addable.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.title}
                  </option>
                ))}
              </Select>
              <button
                type="submit"
                className="bg-primary text-on-primary hover:bg-primary-strong h-10 shrink-0 rounded-md px-5 text-sm font-semibold"
              >
                Add
              </button>
            </div>
          </form>
        ) : null}
      </Band>
    </div>
  );
}
