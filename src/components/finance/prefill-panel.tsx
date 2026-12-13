import type { Prefill, SchoolOption } from "@/server/finance";
import { SourceCitation } from "@/components/data/source";
import { fmt } from "@/components/data/value";
import { PrefillForm } from "./scenario-form";

const FIELD_LABELS: Record<string, string> = {
  tuitionAnnual: "Tuition",
  feesAnnual: "Fees",
  housingAnnual: "Housing",
  foodPersonalAnnual: "Food & personal",
  transportationAnnual: "Transportation",
  booksAnnual: "Books & supplies",
  healthInsuranceAnnual: "Health insurance",
  otherAnnual: "Other costs",
};

/** "Prefill from a school": picker plus a report of what was filled and what was not. */
export function PrefillPanel({
  path,
  schools,
  prefill,
  requested,
  residency,
  living,
  track,
}: Readonly<{
  path: string;
  schools: SchoolOption[];
  prefill: Prefill | null;
  requested: boolean;
  residency: string;
  living: string;
  track: string;
}>) {
  const filled = prefill ? Object.entries(prefill.values) : [];
  return (
    <div className="border-border bg-surface-muted space-y-4 rounded-lg border px-4 py-4 sm:px-5">
      <div>
        <h2 className="t-h3 text-lg">Prefill from a school</h2>
        <p className="t-meta mt-1">
          Fills tuition, fees and cost-of-attendance lines from the school&rsquo;s latest verified
          ABA Standard 509 figures. Choose part-time to use the school&rsquo;s published part-time
          tuition; the full-time figure is never used in its place. Anything the school did not
          publish stays blank.
        </p>
      </div>
      {schools.length ? (
        <PrefillForm
          path={path}
          schools={schools}
          selected={prefill?.schoolId}
          residency={residency}
          living={living}
          track={track}
        />
      ) : (
        <p className="text-fg-muted text-sm">
          No schools are loaded yet, so prefill is unavailable.
        </p>
      )}
      {requested && !prefill ? (
        <p role="alert" className="text-danger text-sm">
          That school was not found.
        </p>
      ) : null}
      {prefill ? (
        <output className="block space-y-2 text-sm">
          {filled.length ? (
            <>
              {/* A div, not a p: the citation is a <details>, which a paragraph cannot hold. */}
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  Filled from <span className="font-semibold">{prefill.schoolName}</span>,{" "}
                  {prefill.academicYear} {prefill.track === "part_time" ? "part-time" : "full-time"}{" "}
                  figures (ABA Standard 509, {prefill.reportYear} report).
                </span>
                <SourceCitation source={prefill.source} />
              </div>
              <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {filled.map(([k, val]) => (
                  <li key={k} className="flex justify-between gap-3">
                    <span className="text-fg-muted">{FIELD_LABELS[k] ?? k}</span>
                    <span className="num">{fmt.usd(val as number)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              {prefill.schoolName} has no verified published cost figures on file, so nothing was
              filled.
            </p>
          )}
          {prefill.notes.map((n) => (
            <p key={n} className="t-meta">
              {n}
            </p>
          ))}
          {prefill.missing.length && (filled.length || prefill.track === "part_time") ? (
            <p className="t-meta">Not published, left blank: {prefill.missing.join("; ")}.</p>
          ) : null}
          <p className="t-meta">
            Published figures describe one academic year. Your annual increase assumption, not the
            school, sets later years.
          </p>
        </output>
      ) : null}
    </div>
  );
}
