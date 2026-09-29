import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { applicantPracticeInterests, savedSchools } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDateOnly, relativeLabel, todayIn, urgency } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { humanize } from "@/lib/status";
import { dashboardData, listApplications } from "@/server/workspace-queries";
import type { AreaEvidence } from "@/server/taxonomy";
import { ButtonLink } from "@/components/ui/button";
import { ArrowLink } from "@/components/editorial/layout";
import { EvidenceList } from "@/components/editorial/programs";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

function Section({
  id,
  title,
  href,
  linkText,
  children,
  className,
}: {
  id: string;
  title: string;
  href: string;
  linkText: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={`${id}-h`} className={className}>
      <div className="border-rule flex flex-wrap items-end justify-between gap-3 border-b pb-2.5">
        <h2 id={`${id}-h`} className="t-h3">
          {title}
        </h2>
        <ArrowLink href={href} className="text-sm">
          {linkText}
        </ArrowLink>
      </div>
      <div className="pt-1">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-fg-muted py-4 text-[0.9375rem]">{children}</p>;
}

/** Verified programs at the applicant's saved schools, in the areas they chose. */
async function interestEvidence(userId: string) {
  const { areaIds, schoolIds } = await withUserScope(userId, async (tx) => ({
    areaIds: (
      await tx
        .select({ id: applicantPracticeInterests.practiceAreaId })
        .from(applicantPracticeInterests)
    ).map((r) => r.id),
    schoolIds: (await tx.select({ id: savedSchools.lawSchoolId }).from(savedSchools)).map(
      (r) => r.id,
    ),
  }));
  if (!areaIds.length) return { hasInterests: false, rows: [] as AreaEvidence[] };
  if (!schoolIds.length) return { hasInterests: true, rows: [] as AreaEvidence[] };
  const uuids = (ids: string[]) =>
    sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    );
  const r = await getDb().execute<AreaEvidence>(sql`
    select e.link_id, s.slug as school_slug, s.name as school_name, s.city, s.state,
      a.slug as area_slug, a.name as area_name, e.relationship_type, e.evidence_title,
      e.program_url, e.source_url, e.verified_at::text
    from school_practice_area_evidence e
    join practice_areas a on a.id = e.practice_area_id
    join law_schools s on s.id = e.law_school_id
    where e.law_school_id in (${uuids(schoolIds)})
      and (a.id in (${uuids(areaIds)}) or a.parent_id in (${uuids(areaIds)}))
    order by s.name, a.name, e.evidence_title
    limit 60`);
  return { hasInterests: true, rows: r.rows };
}

/** What a change to each kind of record means to an applicant. */
const CHANGE_LABELS: Record<string, string> = {
  programs: "Programs",
  program_practice_area_links: "Areas of law",
  admissions_requirements: "Application requirements",
  application_deadlines: "Deadlines",
  essay_prompts: "Essays and statements",
  test_policies: "Admission tests",
  recommendation_requirements: "Recommendation letters",
  admissions_statistics: "Admissions statistics",
  tuition_costs: "Tuition",
  employment_reports: "Employment outcomes",
  bar_passage_reports: "Bar passage",
  law_schools: "School details",
};

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const today = todayIn();
  const [d, apps, interest] = await Promise.all([
    dashboardData(user.id, today),
    listApplications(user.id),
    interestEvidence(user.id),
  ]);
  const incomplete = apps.filter((a) => ["planning", "in_progress"].includes(a.status));
  const next = d.deadlines[0] ?? null;
  const nextItem = d.openItems[0] ?? null;
  const firstName = (user.name || "").split(" ")[0];
  const soon = next ? ["today", "this_week"].includes(urgency(next.dueDate, today)) : false;
  const bySchool = new Map<string, AreaEvidence[]>();
  for (const e of interest.rows)
    bySchool.set(e.school_slug, [...(bySchool.get(e.school_slug) ?? []), e]);

  return (
    <div className="space-y-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-eyebrow text-primary">My workspace</p>
          <h1 className="t-h2 mt-2">
            {firstName ? `Welcome back, ${firstName}` : "Your dashboard"}
          </h1>
        </div>
        <ButtonLink href="/schools" variant="secondary">
          Browse schools
        </ButtonLink>
      </header>

      <section aria-labelledby="attention-h" className="bg-band-warm border-rule border-t-2">
        <h2 id="attention-h" className="sr-only">
          What needs attention
        </h2>
        <dl className="grid sm:grid-cols-3">
          <div className="border-border border-b px-5 py-5 sm:border-r sm:border-b-0">
            <dt className="t-eyebrow text-fg-muted">Next deadline</dt>
            {next ? (
              <dd className="mt-2">
                <span className="num block font-serif text-[1.625rem] leading-tight">
                  {formatDateOnly(next.dueDate, { short: true })}
                </span>
                <span className="mt-1 block text-[0.9375rem]">
                  {next.title}
                  {next.schoolName ? `, ${next.schoolName}` : ""}
                </span>
                <span className="t-meta mt-1 block">
                  {soon ? <strong className="text-fg font-semibold">Soon: </strong> : null}
                  {relativeLabel(next.dueDate, today)}
                </span>
              </dd>
            ) : (
              <dd className="text-fg-muted mt-2 text-[0.9375rem]">No upcoming deadlines.</dd>
            )}
          </div>
          <div className="border-border border-b px-5 py-5 sm:border-r sm:border-b-0">
            <dt className="t-eyebrow text-fg-muted">Next task</dt>
            {nextItem ? (
              <dd className="mt-2">
                <Link
                  href={`/applications/${nextItem.applicationId}`}
                  className="hover:text-primary block font-serif text-[1.25rem] leading-snug"
                >
                  {nextItem.title}
                </Link>
                <span className="t-meta mt-1 block">
                  {nextItem.schoolName} · {humanize(nextItem.status)}
                </span>
              </dd>
            ) : (
              <dd className="text-fg-muted mt-2 text-[0.9375rem]">
                Nothing open.{" "}
                <Link className="link" href="/schools">
                  Save a school
                </Link>{" "}
                and start an application.
              </dd>
            )}
          </div>
          <div className="px-5 py-5">
            <dt className="t-eyebrow text-fg-muted">Still outstanding</dt>
            <dd className="mt-2 space-y-1 text-[0.9375rem]">
              <span className="block">
                <span className="num font-serif text-[1.25rem]">{incomplete.length}</span>{" "}
                {incomplete.length === 1 ? "application" : "applications"} in progress
              </span>
              <span className="block">
                <span className="num font-serif text-[1.25rem]">{d.essays.length}</span>{" "}
                {d.essays.length === 1 ? "essay" : "essays"} in draft
              </span>
              <span className="block">
                <span className="num font-serif text-[1.25rem]">{d.recs.length}</span>{" "}
                {d.recs.length === 1 ? "letter" : "letters"} to collect
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <Section id="deadlines" title="Upcoming deadlines" href="/deadlines" linkText="Calendar">
          {d.deadlines.length ? (
            <ul className="divide-border divide-y text-[0.9375rem]">
              {d.deadlines.map((x) => (
                <li key={x.id} className="flex items-baseline justify-between gap-4 py-3">
                  <span className="min-w-0">
                    <span className="block truncate">{x.title}</span>
                    {x.schoolName ? (
                      <span className="t-meta block truncate">{x.schoolName}</span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="num block">{formatDateOnly(x.dueDate, { short: true })}</span>
                    <span className="t-meta">{relativeLabel(x.dueDate, today)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Add your own deadlines, or import official ones from an application.</Empty>
          )}
          <p className="t-meta mt-3">
            Official deadlines without a published time show the date only.
          </p>
        </Section>

        <Section
          id="applications"
          title="Applications in progress"
          href="/applications"
          linkText="All applications"
        >
          {incomplete.length ? (
            <ul className="divide-border divide-y text-[0.9375rem]">
              {incomplete.map((a) => (
                <li key={a.id} className="py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/applications/${a.id}`} className="hover:text-primary truncate">
                      {a.schoolName}
                    </Link>
                    <span className="t-meta num shrink-0">{a.progress.label}</span>
                  </div>
                  <div
                    className="bg-fog mt-2 h-1.5"
                    role="progressbar"
                    aria-valuenow={a.progress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${a.schoolName} checklist completion`}
                  >
                    <div className="bg-slate h-1.5" style={{ width: `${a.progress.percent}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Open any school page and choose “Add to my applications”.</Empty>
          )}
        </Section>

        <Section
          id="recs"
          title="Outstanding recommendations"
          href="/recommenders"
          linkText="Recommenders"
        >
          {d.recs.length ? (
            <ul className="divide-border divide-y text-[0.9375rem]">
              {d.recs.map((r) => (
                <li key={r.id} className="flex items-baseline justify-between gap-3 py-3">
                  <span className="min-w-0 truncate">
                    {r.name}
                    <span className="t-meta">
                      {" "}
                      · {r.schools} school{r.schools === 1 ? "" : "s"}
                    </span>
                  </span>
                  <span className="t-meta shrink-0 text-right">
                    {humanize(r.status)}
                    {r.targetDate
                      ? ` · target ${formatDateOnly(r.targetDate, { short: true })}`
                      : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Recommenders marked planned, requested or confirmed appear here.</Empty>
          )}
        </Section>

        <Section id="essays" title="Essays in progress" href="/essays" linkText="Essays">
          {d.essays.length ? (
            <ul className="divide-border divide-y text-[0.9375rem]">
              {d.essays.map((e) => (
                <li key={e.id} className="flex items-baseline justify-between gap-3 py-3">
                  <Link href={`/essays/${e.id}`} className="hover:text-primary truncate">
                    {e.title}
                  </Link>
                  <span className="t-meta shrink-0">{humanize(e.status)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Start your personal statement in the essay workspace.</Empty>
          )}
        </Section>

        <Section id="saved" title="Saved schools" href="/saved" linkText="Manage list">
          {d.saved.length ? (
            <ul className="divide-border divide-y text-[0.9375rem]">
              {d.saved.slice(0, 10).map((s) => (
                <li key={s.id} className="flex items-baseline justify-between gap-3 py-3">
                  <Link href={`/schools/${s.slug}`} className="hover:text-primary truncate">
                    {s.name}
                  </Link>
                  <span className="t-meta shrink-0">{humanize(s.status)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Use “Save” in the directory or on any school page.</Empty>
          )}
        </Section>

        <Section
          id="changes"
          title="What changed at your schools"
          href="/saved"
          linkText="Saved schools"
        >
          {d.changes.length ? (
            <ul className="divide-border divide-y text-[0.9375rem]">
              {d.changes.map((c) => (
                <li
                  key={`${c.slug}-${c.entityTable}-${c.on}`}
                  className="flex items-baseline justify-between gap-3 py-3"
                >
                  <Link href={`/schools/${c.slug}`} className="hover:text-primary min-w-0">
                    {c.schoolName}
                    <span className="text-fg-muted">
                      {" · "}
                      {CHANGE_LABELS[c.entityTable] ?? humanize(c.entityTable)}
                      {c.count > 1 ? ` (${c.count} updates)` : ""}
                    </span>
                  </Link>
                  <span className="t-meta num shrink-0">
                    {formatDateOnly(c.on, { short: true })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>
              No verified changes to official data for your saved schools since you added them.
            </Empty>
          )}
        </Section>
      </div>

      <Section
        id="interests"
        title="Your areas of interest at your saved schools"
        href="/profile#areas-h"
        linkText="Edit interests"
      >
        {!interest.hasInterests ? (
          <Empty>
            Choose areas of law on your profile to see the verified programs your saved schools
            publish in them.
          </Empty>
        ) : bySchool.size ? (
          <>
            <ul className="divide-border divide-y">
              {[...bySchool.entries()].map(([slug, list]) => (
                <li
                  key={slug}
                  className="grid gap-x-10 gap-y-2 py-4 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"
                >
                  <Link
                    href={`/schools/${slug}?tab=areas`}
                    className="hover:text-primary font-serif text-[1.125rem] leading-snug"
                  >
                    {list[0]!.school_name}
                  </Link>
                  <EvidenceList evidence={list.slice(0, 6)} showArea />
                </li>
              ))}
            </ul>
            <p className="t-meta mt-3">
              Listed for your information only, in alphabetical order. This is not a recommendation
              and says nothing about admission.
            </p>
          </>
        ) : (
          <Empty>
            None of your saved schools has a verified program in the areas you chose yet. A school
            may still teach the subject.
          </Empty>
        )}
      </Section>
    </div>
  );
}
