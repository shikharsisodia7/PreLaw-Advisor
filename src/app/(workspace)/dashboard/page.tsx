import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { eq } from "drizzle-orm";
import {
  admissionsCycles,
  applicantPracticeInterests,
  applicantProfiles,
  savedSchools,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDateOnly, relativeLabel, todayIn, urgency } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { humanize, PREPARING_STATUSES } from "@/lib/status";
import { dashboardData, dashboardExtras, listApplications } from "@/server/workspace-queries";
import { highestOfficial, nextSteps } from "@/lib/dashboard/next-steps";
import { listingClosure } from "@/lib/opportunities/availability";
import type { AreaEvidence } from "@/server/taxonomy";
import { currentCycle } from "@/lib/cycles";
import { toneForStatus } from "@/lib/status";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import {
  CompletionMark,
  FactList,
  Panel,
  ProgressBar,
  type Completion,
} from "@/components/ui/panel";
import { DataTable, Td, Th } from "@/components/ui/table";
import { EvidenceList } from "@/components/editorial/programs";

export const metadata: Metadata = { title: "Dashboard" };

/** "Closed" or "Deadline passed" for a saved listing that is no longer open, else null. */
function closureLabel(
  o: Parameters<typeof listingClosure>[0],
  today: string,
): "Closed" | "Deadline passed" | null {
  const c = listingClosure(o, today);
  return c ? (c.kind === "expired" ? "Deadline passed" : "Closed") : null;
}
export const dynamic = "force-dynamic";

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-fg-muted py-1 text-[0.9375rem]">{children}</p>;
}

/** The applicant's own academic record, for the welcome band and the academic panel. */
async function academicProfile(userId: string) {
  return withUserScope(userId, async (tx) => {
    const [p] = await tx
      .select({
        casGpa: applicantProfiles.casGpa,
        selfGpa: applicantProfiles.selfReportedGpa,
        institution: applicantProfiles.undergraduateInstitution,
        major: applicantProfiles.undergraduateMajor,
        graduationYear: applicantProfiles.graduationYear,
        startYear: applicantProfiles.desiredStartYear,
        cycleLabel: admissionsCycles.label,
      })
      .from(applicantProfiles)
      .leftJoin(admissionsCycles, eq(admissionsCycles.id, applicantProfiles.cycleId))
      .limit(1);
    const [a] = await tx
      .execute<{ n: number; legal: number }>(
        sql`select count(*)::int as n,
          count(*) filter (where category = 'legal_internship')::int as legal
          from applicant_activities`,
      )
      .then((r) => r.rows);
    return { profile: p ?? null, activities: a ?? { n: 0, legal: 0 } };
  });
}

/** One row of the "Your application sections" list. */
type SectionRow = { label: string; href: string; state: Completion; detail: string };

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
  const [d, apps, interest, x, academic] = await Promise.all([
    dashboardData(user.id, today),
    listApplications(user.id),
    interestEvidence(user.id),
    dashboardExtras(user.id, today),
    academicProfile(user.id),
  ]);
  const { profile, activities } = academic;
  const best = highestOfficial(x.lsat.officialScores);
  const steps = nextSteps({
    hasProfile: x.counts.profile,
    practiceAreaInterests: x.counts.interests,
    officialLsatCount: x.lsat.officialCount,
    practiceLsatCount: x.lsat.practiceCount,
    plannedLsatDate: x.lsat.plannedDate,
    hasLsatTarget: x.lsat.targetScore !== null,
    savedSchools: x.counts.saved_schools,
    applications: x.counts.applications,
    essays: x.counts.essays,
    recommenders: x.counts.recommenders,
    savedOpportunities: x.counts.saved_opps,
    upcomingDeadlines: d.deadlines.length,
  });
  const incomplete = apps.filter((a) =>
    (PREPARING_STATUSES as readonly string[]).includes(a.status),
  );
  const nextItem = d.openItems[0] ?? null;
  const firstName = (user.name || "").split(" ")[0];
  const bySchool = new Map<string, AreaEvidence[]>();
  for (const e of interest.rows)
    bySchool.set(e.school_slug, [...(bySchool.get(e.school_slug) ?? []), e]);

  const cycle = profile?.cycleLabel ?? currentCycle().label;
  const gpa = profile?.casGpa ?? profile?.selfGpa ?? null;
  const lsatAny = x.lsat.officialCount + x.lsat.practiceCount > 0 || !!x.lsat.plannedDate;
  const profileState: Completion =
    gpa && profile?.institution && profile?.graduationYear
      ? "complete"
      : x.counts.profile
        ? "started"
        : "empty";
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const sections: SectionRow[] = [
    {
      label: "Applicant profile",
      href: "/profile",
      state: profileState,
      detail:
        profileState === "complete"
          ? "GPA, school and graduation year entered"
          : profileState === "started"
            ? "Add your GPA, school and graduation year"
            : "Not started",
    },
    {
      label: "LSAT record",
      href: "/lsat",
      state:
        x.lsat.officialCount && x.lsat.targetScore !== null
          ? "complete"
          : lsatAny
            ? "started"
            : "empty",
      detail: lsatAny
        ? `${plural(x.lsat.officialCount, "official score")}, ${plural(x.lsat.practiceCount, "practice test")}`
        : "Not started",
    },
    {
      label: "Activities & experience",
      href: "/activities",
      state: activities.n ? "complete" : "empty",
      detail: activities.n
        ? `${plural(activities.n, "activity", "activities")}, ${activities.legal} legal`
        : "No activities yet",
    },
    {
      label: "Law schools",
      href: "/saved",
      state: x.counts.saved_schools ? "complete" : "empty",
      detail: x.counts.saved_schools
        ? `${plural(x.counts.saved_schools, "school")} saved`
        : "No schools saved",
    },
    {
      label: "Applications",
      href: "/applications",
      state: !apps.length
        ? "empty"
        : apps.every((a) => a.progress.label === "Complete")
          ? "complete"
          : "started",
      detail: apps.length
        ? `${plural(apps.length, "application")}, ${incomplete.length} in preparation`
        : "No applications yet",
    },
    {
      label: "Essays & statements",
      href: "/essays",
      state: x.counts.essays ? (d.essays.length ? "started" : "complete") : "empty",
      detail: x.counts.essays
        ? `${plural(x.counts.essays, "essay")}, ${d.essays.length} still in draft`
        : "No essays yet",
    },
    {
      label: "Recommendations",
      href: "/recommenders",
      state: x.counts.recommenders ? (d.recs.length ? "started" : "complete") : "empty",
      detail: x.counts.recommenders
        ? `${plural(x.counts.recommenders, "recommender")}, ${plural(d.recs.length, "letter")} outstanding`
        : "No recommenders yet",
    },
  ];
  const started = sections.filter((s) => s.state !== "empty").length;
  const completeCount = sections.filter((s) => s.state === "complete").length;

  return (
    <div className="space-y-6">
      {/* Welcome band */}
      <section
        aria-labelledby="welcome-h"
        className="bg-surface border-border border-t-primary grid gap-6 rounded-lg border border-t-4 px-5 py-6 sm:px-7 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center"
      >
        <div className="min-w-0">
          <p className="t-eyebrow text-primary">{cycle.replace("-", "–")} application cycle</p>
          <h1 id="welcome-h" className="t-h2 mt-2">
            {firstName ? `Welcome back, ${firstName}` : "Your dashboard"}
          </h1>
          <ul className="text-fg-muted mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem]">
            <li>
              {profile?.graduationYear
                ? `Undergraduate class of ${profile.graduationYear}`
                : "Graduation year not entered"}
            </li>
            <li>
              {profile?.startYear
                ? `Planning to start law school in fall ${profile.startYear}`
                : "Start year not entered"}
            </li>
            {x.lsat.targetDate ? (
              <li>LSAT target date {formatDateOnly(x.lsat.targetDate, { short: true })}</li>
            ) : null}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <ButtonLink href={nextItem ? `/applications/${nextItem.applicationId}` : "/schools"}>
              {nextItem ? "Continue your application" : "Find law schools"}
            </ButtonLink>
            <ButtonLink href="/profile" variant="secondary">
              Edit profile
            </ButtonLink>
          </div>
        </div>
        <div className="bg-band rounded-lg px-5 py-4">
          <p className="text-sm font-semibold">My progress</p>
          <p className="mt-1 text-[0.9375rem]">
            <span className="num text-[1.75rem] leading-none font-bold">{completeCount}</span>
            <span className="text-fg-muted"> of {sections.length} sections complete</span>
          </p>
          <ProgressBar
            className="mt-3"
            value={(completeCount / sections.length) * 100}
            label="Application sections complete"
            tone="success"
          />
          <p className="t-meta mt-2">
            {started} started · counted from what you have entered, never estimated
          </p>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem] [&>*]:min-w-0">
        <div className="min-w-0 space-y-6">
          <Panel
            id="applications"
            title="My applications"
            description="Every school you are applying to, with its checklist and status."
            action={{ href: "/applications", label: "All applications" }}
            flush
          >
            {apps.length ? (
              <DataTable caption="Your applications" captionHidden className="border-y-0">
                <thead>
                  <tr>
                    <Th className="pl-5 sm:pl-6">School</Th>
                    <Th>Cycle</Th>
                    <Th>Checklist</Th>
                    <Th className="pr-5 sm:pr-6">Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {apps.map((a) => (
                    <tr key={a.id} className="hover:bg-surface-muted">
                      <Td className="pl-5 sm:pl-6">
                        <Link
                          href={`/applications/${a.id}`}
                          className="hover:text-primary font-semibold hover:underline"
                        >
                          {a.schoolName}
                        </Link>
                        <span className="t-meta block">
                          {humanize(a.track)}
                          {a.earlyDecision ? " · Early decision" : ""}
                        </span>
                      </Td>
                      <Td className="num whitespace-nowrap">{a.cycleLabel.replace("-", "–")}</Td>
                      <Td className="min-w-40">
                        <span className="num text-sm font-semibold">
                          {a.progress.applicable
                            ? `${a.progress.done} of ${a.progress.applicable}`
                            : "No checklist"}
                        </span>
                        {a.progress.applicable ? (
                          <ProgressBar
                            className="mt-1.5"
                            value={a.progress.percent}
                            label={`${a.schoolName} checklist completion`}
                            tone={a.progress.label === "Complete" ? "success" : "primary"}
                          />
                        ) : null}
                      </Td>
                      <Td className="pr-5 sm:pr-6">
                        <Badge tone={toneForStatus(a.status)}>{humanize(a.status)}</Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            ) : (
              <div className="px-5 py-6 sm:px-6">
                <p className="font-semibold">No applications yet</p>
                <p className="text-fg-muted mt-1 max-w-xl text-[0.9375rem]">
                  Open any school&rsquo;s profile and choose &ldquo;Add to my applications&rdquo;.
                  Each application gets a checklist built from that school&rsquo;s verified
                  requirements.
                </p>
                <ButtonLink href="/schools" variant="secondary" size="sm" className="mt-4">
                  Explore law schools
                </ButtonLink>
              </div>
            )}
          </Panel>

          <Panel
            id="sections"
            title="Your application sections"
            description="Complete each section once; it carries across every school."
            flush
          >
            <ul className="divide-border divide-y">
              {sections.map((s) => (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    className="group hover:bg-surface-muted flex items-center gap-3 px-5 py-3 sm:px-6"
                  >
                    <CompletionMark state={s.state} />
                    <span className="min-w-0 flex-1">
                      <span className="group-hover:text-primary block font-semibold">
                        {s.label}
                      </span>
                      <span className="t-meta block">{s.detail}</span>
                    </span>
                    <span className="text-primary text-sm font-semibold">
                      {s.state === "empty"
                        ? "Start"
                        : s.state === "started"
                          ? "Continue"
                          : "Review"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <Panel id="lsat" title="LSAT progress" action={{ href: "/lsat", label: "LSAT Center" }}>
              {lsatAny || x.lsat.targetScore ? (
                <FactList
                  items={[
                    {
                      label: "Highest official score",
                      value: best ?? (
                        <span className="text-fg-muted font-normal">None entered</span>
                      ),
                    },
                    {
                      label: "Latest practice test",
                      value:
                        x.lsat.latestPractice !== null ? (
                          <span className="num">{x.lsat.latestPractice}</span>
                        ) : (
                          <span className="text-fg-muted font-normal">None logged</span>
                        ),
                      note: x.lsat.latestPracticeDate
                        ? `${formatDateOnly(x.lsat.latestPracticeDate, { short: true })} · ${plural(x.lsat.practiceCount, "practice test")}`
                        : undefined,
                    },
                    {
                      label: "Target score",
                      value:
                        x.lsat.targetScore !== null ? (
                          <span className="num">{x.lsat.targetScore}</span>
                        ) : (
                          <Link href="/lsat/target" className="link font-normal">
                            Set a target
                          </Link>
                        ),
                    },
                    {
                      label: "Next planned test",
                      value: x.lsat.plannedDate ? (
                        formatDateOnly(x.lsat.plannedDate, { short: true })
                      ) : (
                        <span className="text-fg-muted font-normal">None planned</span>
                      ),
                      note: x.lsat.plannedDate
                        ? relativeLabel(x.lsat.plannedDate, today)
                        : undefined,
                    },
                  ]}
                />
              ) : (
                <Empty>
                  Log a diagnostic, practice or official score to start tracking. Practice scores
                  are never mixed with official ones.
                </Empty>
              )}
            </Panel>
            <Panel
              id="academics"
              title="Academic record"
              description="As you entered it on your profile."
              action={{ href: "/profile", label: "Edit" }}
            >
              <FactList
                items={[
                  {
                    label: profile?.casGpa ? "LSAC GPA" : "GPA (self-reported)",
                    value: gpa ?? <span className="text-fg-muted font-normal">Not entered</span>,
                  },
                  {
                    label: "Undergraduate school",
                    value: profile?.institution ?? (
                      <span className="text-fg-muted font-normal">Not entered</span>
                    ),
                  },
                  {
                    label: "Field of study",
                    value: profile?.major ?? (
                      <span className="text-fg-muted font-normal">Not entered</span>
                    ),
                  },
                  {
                    label: "Areas of law of interest",
                    value: x.counts.interests ? (
                      plural(x.counts.interests, "area")
                    ) : (
                      <span className="text-fg-muted font-normal">None chosen</span>
                    ),
                  },
                ]}
              />
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <Panel
              id="essays"
              title="Essays in progress"
              action={{ href: "/essays", label: "Essays" }}
            >
              {d.essays.length ? (
                <ul className="divide-border -my-1 divide-y text-[0.9375rem]">
                  {d.essays.map((e) => (
                    <li key={e.id} className="flex items-baseline justify-between gap-3 py-2.5">
                      <Link
                        href={`/essays/${e.id}`}
                        className="hover:text-primary min-w-0 truncate"
                      >
                        {e.title}
                      </Link>
                      <Badge tone={toneForStatus(e.status)}>{humanize(e.status)}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Start your personal statement in the essay workspace.</Empty>
              )}
            </Panel>
            <Panel
              id="recs"
              title="Outstanding recommendations"
              action={{ href: "/recommenders", label: "Recommenders" }}
            >
              {d.recs.length ? (
                <ul className="divide-border -my-1 divide-y text-[0.9375rem]">
                  {d.recs.map((r) => (
                    <li key={r.id} className="flex items-baseline justify-between gap-3 py-2.5">
                      <span className="min-w-0 truncate">
                        {r.name}
                        <span className="t-meta"> · {plural(r.schools, "school")}</span>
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
            </Panel>
            <Panel
              id="saved"
              title="Saved schools"
              action={{ href: "/saved", label: "Manage list" }}
            >
              {d.saved.length ? (
                <ul className="divide-border -my-1 divide-y text-[0.9375rem]">
                  {d.saved.slice(0, 8).map((s) => (
                    <li key={s.id} className="flex items-baseline justify-between gap-3 py-2.5">
                      <Link
                        href={`/schools/${s.slug}`}
                        className="hover:text-primary min-w-0 truncate"
                      >
                        {s.name}
                      </Link>
                      <span className="t-meta shrink-0">{humanize(s.status)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Use &ldquo;Save&rdquo; in the directory or on any school profile.</Empty>
              )}
            </Panel>
            <Panel
              id="changes"
              title="What changed at your schools"
              description="Verified changes to official data since you saved each school."
            >
              {d.changes.length ? (
                <ul className="divide-border -my-1 divide-y text-[0.9375rem]">
                  {d.changes.map((c) => (
                    <li
                      key={`${c.slug}-${c.entityTable}-${c.on}`}
                      className="flex items-baseline justify-between gap-3 py-2.5"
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
                <Empty>No verified changes since you saved your schools.</Empty>
              )}
            </Panel>
          </div>

          <Panel
            id="interests"
            title="Your areas of interest at your saved schools"
            action={{ href: "/profile#areas-h", label: "Edit interests" }}
          >
            {!interest.hasInterests ? (
              <Empty>
                Choose areas of law on your profile to see the verified programs your saved schools
                publish in them.
              </Empty>
            ) : bySchool.size ? (
              <>
                <ul className="divide-border -my-1 divide-y">
                  {[...bySchool.entries()].map(([slug, list]) => (
                    <li
                      key={slug}
                      className="grid gap-x-10 gap-y-2 py-3 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"
                    >
                      <Link
                        href={`/schools/${slug}?tab=areas`}
                        className="hover:text-primary leading-snug font-semibold"
                      >
                        {list[0]!.school_name}
                      </Link>
                      <EvidenceList evidence={list.slice(0, 6)} showArea />
                    </li>
                  ))}
                </ul>
                <p className="t-meta mt-3">
                  Listed for your information only, in alphabetical order. This is not a
                  recommendation and says nothing about admission.
                </p>
              </>
            ) : (
              <Empty>
                None of your saved schools has a verified program in the areas you chose yet. A
                school may still teach the subject.
              </Empty>
            )}
          </Panel>
        </div>

        {/* Right rail */}
        <aside aria-label="Next steps and deadlines" className="min-w-0 space-y-6">
          <Panel
            id="steps"
            title="Recommended next steps"
            description="Based only on what you have entered. Nothing here predicts admission."
            flush
          >
            {steps.length || nextItem ? (
              <ol className="divide-border divide-y">
                {nextItem ? (
                  <li className="px-5 py-3.5 sm:px-6">
                    <span className="t-eyebrow text-fg-muted text-[0.6875rem]">
                      Next checklist item
                    </span>
                    <Link
                      href={`/applications/${nextItem.applicationId}#checklist`}
                      className="hover:text-primary mt-1 block font-semibold hover:underline"
                    >
                      {nextItem.title}
                    </Link>
                    <p className="t-meta mt-0.5">
                      {nextItem.schoolName} · {humanize(nextItem.status)}
                    </p>
                  </li>
                ) : null}
                {steps.map((s, i) => (
                  <li key={s.key} className="flex gap-3 px-5 py-3.5 sm:px-6">
                    <span
                      aria-hidden
                      className="border-primary text-primary num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold"
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <Link
                        href={s.href}
                        className="hover:text-primary font-semibold hover:underline"
                      >
                        {s.title}
                      </Link>
                      <p className="t-meta mt-0.5">{s.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-fg-muted px-5 py-4 text-[0.9375rem] sm:px-6">
                Nothing suggested right now. Every section you have started is on track.
              </p>
            )}
          </Panel>

          <Panel
            id="deadlines"
            title="Upcoming deadlines"
            action={{ href: "/deadlines", label: "Calendar" }}
            flush
          >
            {d.deadlines.length || x.lsat.plannedDate ? (
              <ul className="divide-border divide-y">
                {[
                  ...d.deadlines.map((dl) => ({
                    key: dl.id,
                    date: dl.dueDate,
                    title: dl.title,
                    sub: dl.schoolName,
                  })),
                  ...(x.lsat.plannedDate
                    ? [
                        {
                          key: "lsat",
                          date: x.lsat.plannedDate,
                          title: "Planned LSAT",
                          sub: "LSAT Center",
                        },
                      ]
                    : []),
                ]
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .slice(0, 8)
                  .map((it) => {
                    const [, m, day] = it.date.split("-");
                    const soon = ["today", "this_week"].includes(urgency(it.date, today));
                    return (
                      <li key={it.key} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                        <span
                          className={`num flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-md border text-center leading-none ${soon ? "border-primary bg-primary-soft" : "border-border bg-surface-muted"}`}
                        >
                          <span className="text-[0.6875rem] font-bold uppercase">
                            {new Date(Date.UTC(2000, Number(m) - 1, 1)).toLocaleString("en-US", {
                              month: "short",
                              timeZone: "UTC",
                            })}
                          </span>
                          <span className="text-lg font-bold">{Number(day)}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{it.title}</span>
                          <span className="t-meta block truncate">
                            {it.sub ? `${it.sub} · ` : ""}
                            {soon ? <strong className="text-fg">Soon: </strong> : null}
                            {relativeLabel(it.date, today)}
                          </span>
                        </span>
                      </li>
                    );
                  })}
              </ul>
            ) : (
              <p className="text-fg-muted px-5 py-4 text-[0.9375rem] sm:px-6">
                No upcoming deadlines. Add your own, or import official ones from an application.
              </p>
            )}
            <p className="t-meta border-border border-t px-5 py-2.5 sm:px-6">
              Official deadlines without a published time show the date only.
            </p>
          </Panel>

          <Panel
            id="opps"
            title="Saved opportunities"
            action={{ href: "/saved-opportunities", label: "All saved" }}
          >
            {x.opportunities.length ? (
              <ul className="divide-border -my-1 divide-y text-[0.9375rem]">
                {x.opportunities.map((o) => (
                  <li key={o.id} className="py-2.5">
                    <Link
                      href={`/experience/${o.slug}`}
                      className="hover:text-primary block font-semibold"
                    >
                      {o.title}
                    </Link>
                    <span className="t-meta block">
                      {o.organization} · {humanize(o.status)}
                      {closureLabel(o, today) ? ` · ${closureLabel(o, today)}` : ""}
                      {o.deadline
                        ? ` · due ${formatDateOnly(o.deadline, { short: true })}`
                        : o.deadlineKind === "rolling"
                          ? " · Rolling"
                          : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>
                Save verified internships, research and volunteer roles from the{" "}
                <Link href="/experience" className="link">
                  Experience Finder
                </Link>
                .
              </Empty>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
