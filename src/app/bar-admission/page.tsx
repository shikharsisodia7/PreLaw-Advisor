import type { Metadata } from "next";
import Link from "next/link";
import { formatDateOnly } from "@/lib/deadlines";
import {
  BAR_RETRIEVED_ON,
  KIND_LABELS,
  MPRE_LABELS,
  NCBE_URLS,
  NEXTGEN_WAVES,
  type JurisdictionKind,
} from "@/lib/bar/catalog";
import { listJurisdictions, type JurisdictionRow } from "@/server/bar";
import { Band, PageMasthead, SectionIntro } from "@/components/editorial/layout";
import { MpreFacts, NextgenFacts } from "@/components/planning/bar-facts";
import { Field, Select } from "@/components/ui/form";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { safeExternalUrl } from "@/components/data/source";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Bar admission & the MPRE",
  description:
    "The MPRE, the NextGen bar exam transition, and a directory of all 56 U.S. bar admission jurisdictions linking each official admitting authority.",
};

const NEXTGEN_FILTERS: Record<string, string> = {
  ...Object.fromEntries(NEXTGEN_WAVES.map((w) => [w.toLowerCase().replace(" ", "-"), w])),
  not_adopted: "Not adopted (per NCBE)",
  not_verified: "Not verified / TBA",
};

function matches(r: JurisdictionRow, kind: string, nextgen: string, mpre: string) {
  if (kind && r.kind !== kind) return false;
  if (mpre && r.mpreRequired !== mpre) return false;
  if (nextgen) {
    if (nextgen === "not_adopted" || nextgen === "not_verified") {
      if (r.nextgenStatus !== nextgen) return false;
    } else if (r.nextgenFirst !== NEXTGEN_FILTERS[nextgen]) return false;
  }
  return true;
}

export default async function BarAdmissionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const kind = sp.kind && sp.kind in KIND_LABELS ? sp.kind : "";
  const nextgen = sp.nextgen && sp.nextgen in NEXTGEN_FILTERS ? sp.nextgen : "";
  const mpre = sp.mpre === "yes" || sp.mpre === "no" ? sp.mpre : "";
  let rows: JurisdictionRow[] | null = null;
  try {
    rows = await listJurisdictions();
  } catch {
    rows = null;
  }
  const shown = rows?.filter((r) => matches(r, kind, nextgen, mpre)) ?? [];

  return (
    <>
      <PageMasthead
        eyebrow="After law school"
        title="Bar admission & the MPRE"
        lead="Every U.S. jurisdiction sets its own rules for admission to practice. This page gathers what the National Conference of Bar Examiners (NCBE) publishes about the MPRE and the NextGen bar exam, and links each jurisdiction's official admitting authority."
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Bar admission" }]}
      />

      <Band>
        <div className="grid gap-12 lg:grid-cols-2">
          <section aria-labelledby="mpre-h" className="space-y-4">
            <h2 id="mpre-h" className="t-h2">
              The MPRE
            </h2>
            <MpreFacts />
          </section>
          <section aria-labelledby="nextgen-h" className="space-y-4">
            <h2 id="nextgen-h" className="t-h2">
              The NextGen bar exam transition
            </h2>
            <NextgenFacts />
          </section>
        </div>
      </Band>

      <Band tone="fog" id="directory" labelledBy="dir-h">
        <SectionIntro id="dir-h" title="Jurisdiction directory">
          All 56 jurisdictions NCBE lists. MPRE minimums and NextGen dates come from NCBE&rsquo;s
          pages, read {formatDateOnly(BAR_RETRIEVED_ON)}. NCBE &ldquo;strongly advises consulting
          the jurisdiction&rsquo;s bar admission agency directly for the most current
          information.&rdquo;
        </SectionIntro>

        <form
          method="get"
          action="/bar-admission#directory"
          className="mt-8 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
        >
          <Field label="Kind" htmlFor="kind">
            <Select id="kind" name="kind" defaultValue={kind}>
              <option value="">All</option>
              {(Object.keys(KIND_LABELS) as JurisdictionKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="First NextGen UBE" htmlFor="nextgen">
            <Select id="nextgen" name="nextgen" defaultValue={nextgen}>
              <option value="">Any</option>
              {Object.entries(NEXTGEN_FILTERS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="MPRE" htmlFor="mpre">
            <Select id="mpre" name="mpre" defaultValue={mpre}>
              <option value="">Any</option>
              <option value="yes">Required</option>
              <option value="no">Not required</option>
            </Select>
          </Field>
          <SubmitButton variant="secondary" pendingText="Filtering…">
            Filter
          </SubmitButton>
        </form>

        <div className="mt-6">
          {rows === null ? (
            <ErrorState title="The directory could not be loaded">
              Please try again later, or use{" "}
              <a href={NCBE_URLS.jurisdictions} className="link">
                NCBE&rsquo;s jurisdiction directory
              </a>
              .
            </ErrorState>
          ) : rows.length === 0 ? (
            <EmptyState title="The directory has not been published yet">
              Until it is, use{" "}
              <a href={NCBE_URLS.jurisdictions} className="link">
                NCBE&rsquo;s jurisdiction directory
              </a>
              .
            </EmptyState>
          ) : shown.length === 0 ? (
            <EmptyState
              title="No jurisdictions match these filters"
              action={
                <Link href="/bar-admission#directory" className="link">
                  Clear filters
                </Link>
              }
            />
          ) : (
            <DataTable
              caption={`${shown.length} of ${rows.length} jurisdictions. Source: NCBE jurisdiction pages and NextGen decisions table.`}
            >
              <thead>
                <tr>
                  <Th>Jurisdiction</Th>
                  <Th>Official admitting authority</Th>
                  <Th>MPRE</Th>
                  <Th className="text-right">MPRE minimum</Th>
                  <Th>First NextGen UBE</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const href = safeExternalUrl(r.authorityUrl);
                  return (
                    <tr key={r.code}>
                      <Td>
                        <Link
                          href={`/bar-admission/${r.code.toLowerCase()}`}
                          className="font-semibold hover:underline"
                        >
                          {r.name}
                        </Link>
                        <div className="t-meta">{r.code}</div>
                      </Td>
                      <Td>
                        {href ? (
                          <a href={href} className="link" target="_blank" rel="noopener noreferrer">
                            {r.authorityName ?? "Official site"}
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        ) : (
                          (r.authorityName ?? "Not verified")
                        )}
                      </Td>
                      <Td>{MPRE_LABELS[r.mpreRequired]}</Td>
                      <TdNum>
                        {r.mpreMinimumScore ?? (
                          <span className="text-fg-muted italic">
                            {r.mpreRequired === "no" ? "Not applicable" : "Not verified"}
                          </span>
                        )}
                      </TdNum>
                      <Td>
                        {r.nextgenFirst ??
                          (r.nextgenStatus === "not_adopted" ? (
                            "Not adopted (per NCBE map)"
                          ) : (
                            <span className="text-fg-muted italic">Not verified / TBA</span>
                          ))}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          )}
        </div>
        <p className="t-meta mt-4">
          Character and fitness, education requirements, application deadlines, fees and exam
          components are not listed here because they differ by jurisdiction. Open a jurisdiction
          for links, or see NCBE&rsquo;s{" "}
          <a href={NCBE_URLS.compGuide} className="link" target="_blank" rel="noopener noreferrer">
            Comprehensive Guide to Bar Admission Requirements
          </a>
          .
        </p>
      </Band>
    </>
  );
}
