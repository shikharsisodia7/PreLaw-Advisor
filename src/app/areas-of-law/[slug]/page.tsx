import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getArea } from "@/server/taxonomy";
import { careersForArea } from "@/server/area-careers";
import { REQUIRES_JD_LABELS } from "@/lib/careers/labels";
import { EVIDENCE_KINDS } from "@/lib/taxonomy/area-match";
import { ButtonLink } from "@/components/ui/button";
import { ArrowLink, PageMasthead } from "@/components/editorial/layout";
import { Panel } from "@/components/ui/panel";
import { KeyFacts, OnThisPage } from "@/components/explore/explore";
import {
  DataFreshness,
  formatMonthYear,
  PracticeAreaLink,
  SourceBlock,
} from "@/components/editorial/data";
import { programTypeName, SchoolEvidenceTable } from "@/components/editorial/programs";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getArea(slug);
  // Runs before streaming starts, so unknown slugs get a real 404 status.
  if (!data) notFound();
  return {
    title: `${data.area.name} — areas of law`,
    description: `${data.area.short_description} What the work involves, where lawyers do it, and law school programs in ${data.area.name}.`,
  };
}

const KIND_ORDER = ["concentration", "certificate", "clinic", "center_institute", "externship"];

type ByKind = { kind: string; n: number }[];

function programsSummary(schools: number, byKind: ByKind): string {
  const kinds = byKind
    .map((k) => `${k.n} ${programTypeName(k.kind, k.n !== 1).toLowerCase()}`)
    .join(" · ");
  return `${schools} ${schools === 1 ? "school" : "schools"} · ${kinds}`;
}

function areaSections(has: { children: boolean; related: boolean; careers: boolean }) {
  return [
    { id: "covers", label: "What it covers" },
    { id: "work", label: "Typical work" },
    ...(has.children ? [{ id: "subareas", label: "Subareas" }] : []),
    { id: "settings", label: "Where lawyers work" },
    ...(has.related ? [{ id: "related", label: "Related areas" }] : []),
    { id: "schools", label: "School programs" },
    ...(has.careers ? [{ id: "careers", label: "Legal careers" }] : []),
    { id: "sources", label: "Sources" },
  ];
}

function areaFacts(
  verified: number | string,
  byKind: ByKind,
  counts: { children: number; careers: number },
) {
  return [
    {
      label: "Schools with verified programs",
      value: verified,
    },
    ...byKind.map((k) => ({
      label: programTypeName(k.kind, true),
      value: k.n,
    })),
    ...(counts.children ? [{ label: "Subareas", value: counts.children }] : []),
    ...(counts.careers ? [{ label: "Linked legal careers", value: counts.careers }] : []),
  ];
}

export default async function AreaPage({ params }: Readonly<{ params: Params }>) {
  const { slug } = await params;
  const [data, careers] = await Promise.all([getArea(slug), careersForArea(slug)]);
  if (!data) notFound();
  const { area, parent, children, related, aliases, sources, evidence } = data;
  const schools = new Set(evidence.map((e) => e.school_slug)).size;
  const byKind = KIND_ORDER.map((k) => ({
    kind: k,
    n: evidence.filter((e) => e.relationship_type === k).length,
  })).filter((k) => k.n > 0);

  const sections = areaSections({
    children: children.length > 0,
    related: related.length > 0,
    careers: careers.length > 0,
  });

  return (
    <div className="bg-band pb-20">
      <PageMasthead
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/areas-of-law", label: "Areas of law" },
          ...(parent ? [{ href: `/areas-of-law/${parent.slug}`, label: parent.name }] : []),
          { label: area.name },
        ]}
        eyebrow={parent ? `Part of ${parent.name}` : "Area of law"}
        title={area.name}
        lead={area.short_description}
        actions={
          <>
            <ButtonLink href={`/schools?area=${area.slug}`}>Find schools with programs</ButtonLink>
            <ButtonLink href="/areas-of-law" variant="secondary">
              All areas of law
            </ButtonLink>
          </>
        }
        aside={
          <KeyFacts
            title="At a glance"
            items={areaFacts(evidence.length ? schools : "None verified yet", byKind, {
              children: children.length,
              careers: careers.length,
            })}
            footer={<span className="text-fg-muted">Areas are described here, never ranked.</span>}
          />
        }
      />

      <div className="page-x grid gap-x-10 gap-y-6 pt-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <OnThisPage sections={sections} />

        <article className="min-w-0 space-y-6">
          <Panel id="covers" title="What this area covers">
            <p className="max-w-[46rem] text-[1.0625rem] leading-[1.7]">{area.overview}</p>
            {aliases.length ? (
              <p className="t-meta mt-3">Also called: {aliases.join(", ")}.</p>
            ) : null}
          </Panel>

          <Panel id="work" title="Typical legal work">
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {area.typical_work.map((w) => (
                <li key={w} className="border-border border-b py-2.5 text-[0.9375rem]">
                  {w}
                </li>
              ))}
            </ul>
          </Panel>

          {children.length ? (
            <Panel id="subareas" title="Common subareas">
              <div className="grid gap-x-10 sm:grid-cols-2">
                {children.map((c) => (
                  <PracticeAreaLink
                    key={c.slug}
                    slug={c.slug}
                    name={c.name}
                    description={c.short_description}
                  />
                ))}
              </div>
            </Panel>
          ) : null}

          <Panel id="settings" title="Where lawyers work">
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {area.work_settings.map((w) => (
                <li key={w} className="border-border border-b py-2.5 text-[0.9375rem]">
                  {w}
                </li>
              ))}
            </ul>
            <p className="t-meta mt-4">
              A setting is where you work; an area is what the work is about. The same area is
              practised in very different settings.
            </p>
          </Panel>

          {related.length ? (
            <Panel id="related" title="Related areas">
              <div className="grid gap-x-10 sm:grid-cols-2">
                {related.map((c) => (
                  <PracticeAreaLink
                    key={c.slug}
                    slug={c.slug}
                    name={c.name}
                    description={c.short_description}
                  />
                ))}
              </div>
            </Panel>
          ) : null}

          <Panel
            id="schools"
            title="Schools with verified programs"
            description={evidence.length ? programsSummary(schools, byKind) : undefined}
          >
            <p className="text-fg-muted max-w-[46rem] text-[0.9375rem]">
              A school is listed here only when its own website names a concentration, certificate,
              clinic, center or field placement in {area.name}
              {children.length ? " or one of its subareas" : ""}. Schools are in alphabetical order.
              The list is not a ranking, and a school that is absent may still teach the subject.
            </p>
            {evidence.length ? (
              <>
                <div className="mt-5">
                  <SchoolEvidenceTable evidence={evidence} />
                </div>
                <ArrowLink href={`/schools?area=${area.slug}`} className="mt-6">
                  Filter these schools in the directory
                </ArrowLink>
              </>
            ) : (
              <div className="border-border bg-surface-muted mt-5 max-w-[46rem] rounded-lg border px-5 py-5">
                <p className="t-h3">No verified programs yet</p>
                <p className="text-fg-muted mt-2 text-[0.9375rem]">
                  No school program has been verified under this area so far. That reflects what has
                  been reviewed, not what schools offer.{" "}
                  <Link href="/methodology" className="link">
                    How programs are verified
                  </Link>
                </p>
              </div>
            )}
            <p className="t-meta mt-6 max-w-[46rem]">
              Program types counted as evidence:{" "}
              {[...EVIDENCE_KINDS].map((k) => programTypeName(k, true).toLowerCase()).join(", ")}.
              Joint degrees and advanced degrees are described under{" "}
              <Link href="/degrees" className="link">
                Degrees &amp; program types
              </Link>
              .
            </p>
          </Panel>

          {careers.length ? (
            <Panel
              id="careers"
              title="Legal careers in this area"
              description="Roles whose profiles name this area. Alphabetical, not a ranking."
              action={{ href: `/careers?area=${area.slug}`, label: "Explore these careers" }}
            >
              <ul className="grid gap-x-8 sm:grid-cols-2">
                {careers.map((c) => (
                  <li
                    key={c.slug}
                    className="border-border flex items-baseline justify-between gap-4 border-b py-2.5"
                  >
                    <Link href={`/careers/${c.slug}`} className="link font-semibold">
                      {c.title}
                    </Link>
                    <span className="t-meta shrink-0">{REQUIRES_JD_LABELS[c.requires_jd]}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <div id="sources" className="scroll-mt-44 pt-4">
            <SourceBlock
              sources={sources.map((s) => ({
                organization: s.organization,
                title: s.title,
                url: s.url,
                retrieved: s.retrieved_on,
              }))}
            >
              These references informed what the area covers. The description above is PreLaw
              Advisor&rsquo;s own and does not reproduce their text.
            </SourceBlock>
            <DataFreshness className="mt-6">
              Description reviewed {formatMonthYear(sources[0]?.retrieved_on ?? area.updated_at)}.
              Each school program links to the page it was verified against.
            </DataFreshness>
          </div>
        </article>
      </div>
    </div>
  );
}
