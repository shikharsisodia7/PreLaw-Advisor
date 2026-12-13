import { and, eq } from "drizzle-orm";
import { aba509Basics } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { testLabel } from "@/lib/lsat/official";
import { currentCycle, cycleForAba509Report, parseCycleLabel } from "@/lib/cycles";
import { formatDateOnly, formatDeadlineTime } from "@/lib/deadlines";
import { humanize } from "@/lib/status";
import { loadRequirements, sourcesFor, withVerification } from "@/server/school";
import { SourceCitation, safeExternalUrl } from "@/components/data/source";
import { Missing } from "@/components/data/value";
import { COVERAGE_STATE_LABELS, isCoverageState } from "@/ingest/coverage-states";
import { Badge } from "@/components/ui/badge";
import type { ReactNode } from "react";
import { KeyValue, Note, SectionHeading, YearPicker, type TabProps } from "./shared";

type Requirements = Awaited<ReturnType<typeof loadRequirements>>;

/** "Yes"/"No"-style text for a published boolean, or Missing when the school did not say. */
function yesNo(value: boolean | null, yes: string, no: string): ReactNode {
  if (value === null) return <Missing />;
  return value ? yes : no;
}

function feeText(fee: number | null): ReactNode {
  if (fee === null) return <Missing />;
  return fee === 0 ? "No fee" : `$${fee}`;
}

function requirementItems(req: Requirements["requirements"][number]) {
  return [
    { k: "Application fee", v: feeText(req.applicationFee) },
    { k: "Fee waivers", v: req.feeWaiverInfo ?? <Missing /> },
    { k: "LSAC CAS required", v: yesNo(req.casRequired, "Yes", "No") },
    { k: "Résumé", v: yesNo(req.resumeRequired, "Required", "Not required") },
    { k: "Interviews", v: req.interviewPolicy ?? <Missing /> },
    { k: "Rolling admissions", v: yesNo(req.rollingAdmissions, "Yes", "No") },
    { k: "International applicants", v: req.internationalRequirements ?? <Missing /> },
    { k: "Transfer applicants", v: req.transferInfo ?? <Missing /> },
  ];
}

function PendingNotice({ count }: Readonly<{ count: number }>) {
  return (
    <p className="border-warning/30 bg-warning-soft text-warning mb-3 rounded-lg border px-4 py-2 text-sm">
      {count} item{count === 1 ? " was" : "s were"} extracted from the school&rsquo;s website and{" "}
      {count === 1 ? "is" : "are"} waiting for verification. Unverified items are not shown.
    </p>
  );
}

function NoVerifiedRequirements({
  school,
  cycleLabel,
}: Readonly<{ school: TabProps["school"]; cycleLabel: string }>) {
  return (
    <div className="border-border bg-band-warm text-fg-muted rounded-lg border px-6 py-6 text-sm">
      No {cycleLabel} requirements from {school.name}&rsquo;s own website have been verified yet.
      Always confirm requirements on the school&rsquo;s official admissions site and in LSAC before
      applying.
      {safeExternalUrl(school.admissionsUrl ?? school.websiteUrl) ? (
        <>
          {" "}
          <a
            className="link"
            href={safeExternalUrl(school.admissionsUrl ?? school.websiteUrl)!}
            target="_blank"
            rel="noopener noreferrer"
          >
            Visit the school&rsquo;s website
          </a>
          .
        </>
      ) : null}
    </div>
  );
}

function BindingBadge({ binding }: Readonly<{ binding: boolean | null }>) {
  if (binding === true) {
    return (
      <Badge className="ml-2" tone="warning">
        Binding
      </Badge>
    );
  }
  if (binding === false) return <Badge className="ml-2">Non-binding</Badge>;
  return null;
}

function DeadlineList({
  deadlines,
  sources,
}: Readonly<{ deadlines: Requirements["deadlines"]; sources: Requirements["sources"] }>) {
  return (
    <div>
      <h3 className="mb-2 font-semibold">Deadlines</h3>
      <ul className="divide-border border-border bg-surface divide-y rounded-xl border text-sm">
        {deadlines.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
            <span>
              {d.label}
              <BindingBadge binding={d.binding} />
            </span>
            <span className="flex items-center gap-2">
              <span className="num font-medium">{formatDateOnly(d.deadlineDate)}</span>
              <span className="text-fg-muted text-xs">
                {formatDeadlineTime(d.deadlineTime, d.timeZone) ?? "No time published"}
              </span>
              <SourceCitation source={withVerification(d, sources)} label="" align="right" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AdmissionTests({ tests }: Readonly<{ tests: Requirements["tests"] }>) {
  return (
    <div>
      <h3 className="mb-2 font-semibold">Admission tests</h3>
      <ul className="flex flex-wrap gap-2">
        {tests.map((t) => (
          <li key={t.id}>
            <Badge tone={t.accepted ? "success" : "neutral"}>
              {testLabel(t.test)}: {t.accepted ? "accepted" : "not accepted"}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EssayList({
  essays,
  sources,
}: Readonly<{ essays: Requirements["essays"]; sources: Requirements["sources"] }>) {
  return (
    <div>
      <h3 className="mb-2 font-semibold">Essays &amp; statements</h3>
      <ul className="space-y-3">
        {essays.map((e) => (
          <li key={e.id} className="border-border bg-surface rounded-xl border p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{e.title}</span>
              <Badge tone={e.requirement === "required" ? "primary" : "neutral"}>
                {humanize(e.requirement)}
              </Badge>
              {e.pageLimit ? <Badge>{e.pageLimit} page limit</Badge> : null}
              {e.wordLimit ? <Badge>{e.wordLimit} words</Badge> : null}
              <SourceCitation source={withVerification(e, sources)} align="right" />
            </div>
            {e.promptText ? (
              <p className="text-fg-muted mt-2 text-sm whitespace-pre-line">{e.promptText}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Everything verified from the school's own admissions pages for one cycle. */
function VerifiedRequirements({
  r,
  req,
  cycleLabel,
}: Readonly<{
  r: Requirements;
  req: Requirements["requirements"][number] | null;
  cycleLabel: string;
}>) {
  return (
    <div className="space-y-6">
      {!r.deadlines.length ? (
        <DeadlineAbsence state={r.states.applicationDeadline} cycleLabel={cycleLabel} />
      ) : null}
      {r.deadlines.length ? <DeadlineList deadlines={r.deadlines} sources={r.sources} /> : null}
      {req ? <KeyValue items={requirementItems(req)} /> : null}
      {r.tests.length ? <AdmissionTests tests={r.tests} /> : null}
      {r.recs ? (
        <p className="text-sm">
          <span className="font-semibold">Letters of recommendation:</span>{" "}
          {recommendationSummary(r.recs)} {r.recs.preferredRecommenders ?? ""}
        </p>
      ) : null}
      {r.essays.length ? <EssayList essays={r.essays} sources={r.sources} /> : null}
    </div>
  );
}

export async function RequirementsTab({ school, sp }: Readonly<TabProps>) {
  const current = currentCycle();
  const options = [current.entryYear, current.entryYear - 1, current.entryYear - 2].map(
    (y) => `${y - 1}-${y}`,
  );
  const cycleLabel = sp.cycle && parseCycleLabel(sp.cycle) ? sp.cycle : current.label;
  const cycle = parseCycleLabel(cycleLabel)!;
  const r = await loadRequirements(school.id, cycleLabel);

  // What the school reported to the ABA for this cycle (the 509 report of the prior fall).
  const reportYear = cycle.entryYear - 1;
  const basics = (
    await getDb()
      .select()
      .from(aba509Basics)
      .where(
        and(
          eq(aba509Basics.lawSchoolId, school.id),
          eq(aba509Basics.reportYear, reportYear),
          eq(aba509Basics.verificationStatus, "verified"),
        ),
      )
      .limit(1)
  )[0];
  const basicsSources = await sourcesFor([basics?.snapshotId]);
  const req = r.requirements.find((x) => x.track === "full_time") ?? r.requirements[0] ?? null;
  const isCurrent = cycleLabel === current.label;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <YearPicker
          school={school}
          tab="requirements"
          param="cycle"
          years={options}
          selected={cycleLabel}
          label="Application cycle"
        />
        <Badge tone={isCurrent ? "success" : "warning"}>
          {isCurrent ? `Current cycle (${cycleLabel})` : `Past cycle (${cycleLabel})`}
        </Badge>
      </div>
      <p className="text-fg-muted text-sm">
        Requirements are recorded per application cycle, so a new cycle never overwrites an older
        one. The {cycleLabel} cycle is for students starting law school in fall {cycle.entryYear}.
      </p>

      <section aria-labelledby="school-req-h">
        <SectionHeading
          id="school-req-h"
          source={<SourceCitation source={withVerification(req, r.sources)} align="right" />}
        >
          From the school&rsquo;s official admissions pages
        </SectionHeading>
        {r.pendingCount > 0 ? <PendingNotice count={r.pendingCount} /> : null}
        {!req &&
        r.deadlines.length === 0 &&
        r.essays.length === 0 &&
        r.tests.length === 0 &&
        !r.recs ? (
          <NoVerifiedRequirements school={school} cycleLabel={cycleLabel} />
        ) : (
          <VerifiedRequirements r={r} req={req} cycleLabel={cycleLabel} />
        )}
      </section>

      <section aria-labelledby="aba-req-h">
        <SectionHeading
          id="aba-req-h"
          source={
            <SourceCitation
              source={basics ? withVerification(basics, basicsSources) : null}
              align="right"
            />
          }
        >
          As reported to the ABA
        </SectionHeading>
        {basics ? (
          <>
            <KeyValue
              items={[
                {
                  k: "Application deadline (as written)",
                  v: basics.applicationDeadlineText ?? <Missing reason="not_reported" />,
                },
                {
                  k: "Application fee (as written)",
                  v: basics.applicationFeeText ?? <Missing reason="not_reported" />,
                },
                {
                  k: "Financial aid deadline",
                  v: basics.financialAidDeadlineText ?? <Missing reason="not_reported" />,
                },
                { k: "Academic calendar", v: basics.term ?? <Missing /> },
                { k: "Students may begin in", v: basics.beginningMonths ?? <Missing /> },
                {
                  k: "Credits required for the J.D.",
                  v: basics.creditHoursRequired ?? <Missing />,
                },
              ]}
            />
            <Note>
              From the school&rsquo;s {reportYear} ABA Standard 509 report, which covers the{" "}
              {cycleForAba509Report(reportYear).label} application cycle. Text is shown exactly as
              the school reported it.
            </Note>
          </>
        ) : (
          <p className="text-fg-muted text-sm">
            The ABA report that would cover the {cycleLabel} cycle (report year {reportYear}) has
            not been published or verified yet.
          </p>
        )}
      </section>
    </div>
  );
}

/** States what the school published, and nothing it did not: a minimum, a maximum, or both. */
function recommendationSummary(r: {
  requiredCount: number | null;
  minimumCount: number | null;
  maximumCount: number | null;
}): string {
  const min = r.requiredCount ?? r.minimumCount;
  const max = r.maximumCount;
  if (min === 0) return max ? `None required; up to ${max} accepted.` : "None required.";
  if (min && max && max > min) return `${min} required; up to ${max} accepted.`;
  if (min) return `${min} required.`;
  if (max) return `Up to ${max} accepted; the required number is not stated.`;
  return "Not stated.";
}

function deadlineAbsenceText(s: string | undefined, cycleLabel: string): string {
  switch (s) {
    case "verified_rolling_no_fixed_deadline":
      return `Rolling admission: the school's own pages for ${cycleLabel} describe rolling review and publish no fixed deadline. Applying earlier is generally safer; confirm on the school's site.`;
    case "verified_not_published":
      return `The school's own pages do not publish a ${cycleLabel} application deadline.`;
    case "verified_not_applicable":
      return `No ${cycleLabel} application deadline applies (for example, the school is not admitting a new class).`;
    case "pending_review":
      return `A ${cycleLabel} deadline was read from the school's site and is waiting for a reviewer. It is not shown until verified.`;
    case "retrieval_blocked":
      return `PreLaw Advisor could not read the school's admissions pages automatically, so no ${cycleLabel} deadline is shown. Check the school's website.`;
    case "parse_failed":
      return `The school's admissions pages were read, but no ${cycleLabel} deadline could be confirmed. Check the school's website.`;
    default:
      return `No verified ${cycleLabel} deadline yet. Check the school's website.`;
  }
}

/**
 * What the page can honestly say when no verified deadline is shown for a cycle. A rolling
 * policy is a state, not a date, and a blocked or unread page is not evidence of anything.
 */
function DeadlineAbsence({
  state,
  cycleLabel,
}: Readonly<{
  state: { state: string; reason: string } | undefined;
  cycleLabel: string;
}>) {
  const s = state?.state;
  const text = deadlineAbsenceText(s, cycleLabel);
  return (
    <div>
      <h3 className="mb-2 font-semibold">Deadlines</h3>
      <p className="border-border bg-surface-muted rounded-lg border px-4 py-3 text-sm">
        <Badge
          className="mr-2"
          tone={s === "verified_rolling_no_fixed_deadline" ? "info" : "neutral"}
        >
          {s && isCoverageState(s) ? COVERAGE_STATE_LABELS[s] : "Not verified"}
        </Badge>
        {text}
      </p>
    </div>
  );
}
