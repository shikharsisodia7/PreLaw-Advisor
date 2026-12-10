import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { programType } from "@/lib/taxonomy/program-types";
import { stateName } from "@/lib/geo";
import { safeExternalUrl } from "@/components/data/source";
import { ReportIssueLink } from "@/components/data/report-issue";
import type { AreaEvidence } from "@/server/taxonomy";

/** "clinic" → "Clinic". Falls back to the key for a type added after this build. */
export function programTypeName(key: string, plural = false): string {
  const t = programType(key);
  if (!t) return key.replaceAll("_", " ");
  return plural ? t.pluralName : t.name;
}

export type ProgramItem = {
  id: string;
  kind: string;
  name: string;
  url: string | null;
  sourceUrl: string | null;
  degreePairing?: string | null;
};

/** A plain list of programs of one kind, each linking to the school's own page. */
export function ProgramList({
  items,
  schoolSlug,
}: Readonly<{
  items: ProgramItem[];
  /** When set, each row offers a prefilled "Report" link for that program. */
  schoolSlug?: string;
}>) {
  return (
    <ul className="divide-border border-border divide-y border-y">
      {items.map((p) => {
        const href = safeExternalUrl(p.url) ?? safeExternalUrl(p.sourceUrl);
        return (
          <li key={p.id} className="flex items-baseline justify-between gap-4 py-2.5">
            <span className="text-[0.9375rem]">{p.name}</span>
            <span className="flex shrink-0 items-baseline gap-4">
              {href ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className="link t-meta">
                  School page
                  <ExternalLink className="ml-1 inline h-3 w-3" aria-hidden />
                  <span className="sr-only"> for {p.name} (opens in a new tab)</span>
                </a>
              ) : null}
              {schoolSlug ? (
                <ReportIssueLink
                  school={schoolSlug}
                  section="programs"
                  field={p.name}
                  category="incorrect_program"
                  label="Report"
                  srContext={`a problem with ${p.name}`}
                />
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The evidence behind a school's appearance under an area of law: the named program, its
 * type and a link to the school's page. Shown wherever a school is matched to an area, so a
 * reader can always see why.
 */
export function EvidenceList({
  evidence,
  showArea = false,
  compact = false,
}: Readonly<{
  evidence: AreaEvidence[];
  showArea?: boolean;
  compact?: boolean;
}>) {
  return (
    <ul className={compact ? "space-y-1" : "space-y-1.5"}>
      {evidence.map((e) => {
        const href = safeExternalUrl(e.program_url) ?? safeExternalUrl(e.source_url);
        return (
          <li key={e.link_id} className="text-[0.9375rem] leading-snug">
            <span className="t-meta mr-2">{programTypeName(e.relationship_type)}</span>
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer" className="link">
                {e.evidence_title}
                <span className="sr-only"> (school page, opens in a new tab)</span>
              </a>
            ) : (
              <span>{e.evidence_title}</span>
            )}
            {showArea ? (
              <>
                {" "}
                <span className="t-meta">
                  in{" "}
                  <Link href={`/areas-of-law/${e.area_slug}`} className="link">
                    {e.area_name}
                  </Link>
                </span>
              </>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Evidence grouped by school, for an area page. Schools are in alphabetical order. */
export function SchoolEvidenceTable({ evidence }: Readonly<{ evidence: AreaEvidence[] }>) {
  const bySchool = new Map<string, AreaEvidence[]>();
  for (const e of evidence)
    bySchool.set(e.school_slug, [...(bySchool.get(e.school_slug) ?? []), e]);
  return (
    <ul className="rule-top">
      {[...bySchool.entries()].map(([slug, list]) => {
        const s = list[0]!;
        return (
          <li
            key={slug}
            className="border-border grid gap-x-10 gap-y-2 border-b py-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
          >
            <div>
              <Link
                href={`/schools/${slug}?tab=programs`}
                className="hover:text-primary text-[1.0625rem] leading-snug font-bold"
              >
                {s.school_name}
              </Link>
              <p className="t-meta mt-0.5">
                {[s.city, stateName(s.state)].filter(Boolean).join(", ")}
              </p>
            </div>
            <EvidenceList evidence={list} />
          </li>
        );
      })}
    </ul>
  );
}
