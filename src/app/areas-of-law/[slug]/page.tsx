import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getArea } from "@/server/taxonomy";
import { EVIDENCE_KINDS } from "@/lib/taxonomy/area-match";
import { ButtonLink } from "@/components/ui/button";
import { ArrowLink, Band, PageMasthead } from "@/components/editorial/layout";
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

export default async function AreaPage({ params }: { params: Params }) {
  const { slug } = await params;
  const data = await getArea(slug);
  if (!data) notFound();
  const { area, parent, children, related, aliases, sources, evidence } = data;
  const schools = new Set(evidence.map((e) => e.school_slug)).size;
  const byKind = KIND_ORDER.map((k) => ({
    kind: k,
    n: evidence.filter((e) => e.relationship_type === k).length,
  })).filter((k) => k.n > 0);

  const sections = [
    { id: "covers", label: "What it covers" },
    { id: "work", label: "Typical work" },
    ...(children.length ? [{ id: "subareas", label: "Subareas" }] : []),
    { id: "settings", label: "Where lawyers work" },
    ...(related.length ? [{ id: "related", label: "Related areas" }] : []),
    { id: "schools", label: "School programs" },
    { id: "sources", label: "Sources" },
  ];

  return (
    <div>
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
      />

      <Band flush innerClassName="py-10 sm:py-14">
        <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav
            aria-label="On this page"
            className="hidden lg:sticky lg:top-28 lg:block lg:self-start"
          >
            <p className="t-eyebrow text-fg border-rule border-b pb-2">On this page</p>
            <ul className="mt-3 space-y-2 text-[0.9375rem]">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-fg-muted hover:text-primary">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <article className="min-w-0 space-y-14">
            <section id="covers" aria-labelledby="covers-h" className="max-w-[44rem]">
              <h2 id="covers-h" className="t-h2">
                What this area covers
              </h2>
              <p className="mt-5 text-[1.125rem] leading-[1.7]">{area.overview}</p>
              {aliases.length ? (
                <p className="t-meta mt-4">Also called: {aliases.join(", ")}.</p>
              ) : null}
            </section>

            <section id="work" aria-labelledby="work-h" className="max-w-[44rem]">
              <h2 id="work-h" className="t-h2">
                Typical legal work
              </h2>
              <ul className="rule-top mt-5">
                {area.typical_work.map((w) => (
                  <li key={w} className="border-border border-b py-3 text-[1.0625rem]">
                    {w}
                  </li>
                ))}
              </ul>
            </section>

            {children.length ? (
              <section id="subareas" aria-labelledby="subareas-h">
                <h2 id="subareas-h" className="t-h2">
                  Common subareas
                </h2>
                <div className="mt-5 grid gap-x-10 sm:grid-cols-2">
                  {children.map((c) => (
                    <PracticeAreaLink
                      key={c.slug}
                      slug={c.slug}
                      name={c.name}
                      description={c.short_description}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            <section id="settings" aria-labelledby="settings-h" className="max-w-[44rem]">
              <h2 id="settings-h" className="t-h2">
                Where lawyers work
              </h2>
              <ul className="mt-5 grid gap-x-10 sm:grid-cols-2">
                {area.work_settings.map((w) => (
                  <li key={w} className="border-border border-t py-3 text-[1.0625rem]">
                    {w}
                  </li>
                ))}
              </ul>
              <p className="t-meta mt-4">
                A setting is where you work; an area is what the work is about. The same area is
                practised in very different settings.
              </p>
            </section>

            {related.length ? (
              <section id="related" aria-labelledby="related-h">
                <h2 id="related-h" className="t-h2">
                  Related areas
                </h2>
                <div className="mt-5 grid gap-x-10 sm:grid-cols-2">
                  {related.map((c) => (
                    <PracticeAreaLink
                      key={c.slug}
                      slug={c.slug}
                      name={c.name}
                      description={c.short_description}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            <section id="schools" aria-labelledby="schools-h">
              <h2 id="schools-h" className="t-h2">
                Schools with verified programs
              </h2>
              <p className="text-fg-muted mt-4 max-w-[44rem] text-[1.0625rem]">
                A school is listed here only when its own website names a concentration,
                certificate, clinic, center or field placement in {area.name}
                {children.length ? " or one of its subareas" : ""}. Schools are in alphabetical
                order. The list is not a ranking, and a school that is absent may still teach the
                subject.
              </p>
              {evidence.length ? (
                <>
                  <p className="t-meta num mt-4">
                    {schools} {schools === 1 ? "school" : "schools"} ·{" "}
                    {byKind
                      .map((k) => `${k.n} ${programTypeName(k.kind, k.n !== 1).toLowerCase()}`)
                      .join(" · ")}
                  </p>
                  <div className="mt-5">
                    <SchoolEvidenceTable evidence={evidence} />
                  </div>
                  <ArrowLink href={`/schools?area=${area.slug}`} className="mt-6">
                    Filter these schools in the directory
                  </ArrowLink>
                </>
              ) : (
                <div className="border-border bg-band-warm mt-6 max-w-[44rem] rounded-lg border px-6 py-6">
                  <p className="t-h3">No verified programs yet</p>
                  <p className="text-fg-muted mt-2 text-[0.9375rem]">
                    No school program has been verified under this area so far. That reflects what
                    has been reviewed, not what schools offer.{" "}
                    <Link href="/methodology" className="link">
                      How programs are verified
                    </Link>
                  </p>
                </div>
              )}
              <p className="t-meta mt-6 max-w-[44rem]">
                Program types counted as evidence:{" "}
                {[...EVIDENCE_KINDS].map((k) => programTypeName(k, true).toLowerCase()).join(", ")}.
                Joint degrees and advanced degrees are described under{" "}
                <Link href="/degrees" className="link">
                  Degrees &amp; program types
                </Link>
                .
              </p>
            </section>

            <div className="max-w-[44rem]">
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
      </Band>
    </div>
  );
}
