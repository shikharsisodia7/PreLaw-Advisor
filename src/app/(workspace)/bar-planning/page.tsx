import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { applicantProfiles, applicantTestScores } from "@/db/schema";
import {
  BAR_JURISDICTIONS,
  BAR_RETRIEVED_ON,
  MPRE_LABELS,
  NCBE_URLS,
  ncbeJurisdictionUrl,
} from "@/lib/bar/catalog";
import { withUserScope } from "@/lib/db/user-scope";
import { formatDateOnly } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { chooseBarTargets, MAX_BAR_TARGETS, sameBarCodes } from "@/lib/bar/targets";
import { addMpreAttempt, deleteMpreAttempt, saveBarTargets } from "@/server/actions/bar-planning";
import { listJurisdictions } from "@/server/bar";
import { backWith, str } from "@/server/forms";
import { safeExternalUrl } from "@/components/data/source";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { KeyFigure, KeyFigures } from "@/components/lsat/bits";
import { ProvenanceBadge } from "@/components/finance/provenance";
import { ordinal } from "@/lib/compare";

export const metadata: Metadata = { title: "Bar planning" };
export const dynamic = "force-dynamic";

async function onAdd(fd: FormData) {
  "use server";
  const back = str(fd, "back") || "/bar-planning";
  const res = await addMpreAttempt({
    status: str(fd, "status") === "scheduled" ? "scheduled" : "completed",
    mpreScore: str(fd, "mpreScore"),
    testDate: str(fd, "testDate"),
    notes: str(fd, "notes"),
  });
  backWith(back.startsWith("/bar-planning") ? back : "/bar-planning", res, "MPRE attempt added.");
}

async function onSaveTargets(fd: FormData) {
  "use server";
  const res = await saveBarTargets(fd.getAll("j").map(String));
  const codes = res.ok ? res.data.codes : [];
  backWith(
    codes.length ? `/bar-planning?j=${codes.join(",")}` : "/bar-planning",
    res,
    codes.length ? "Target jurisdictions saved." : "Saved target jurisdictions cleared.",
  );
}

async function onClearTargets() {
  "use server";
  const res = await saveBarTargets([]);
  backWith("/bar-planning", res, "Saved target jurisdictions cleared.");
}

async function onDelete(fd: FormData) {
  "use server";
  const back = str(fd, "back") || "/bar-planning";
  const res = await deleteMpreAttempt(str(fd, "id"));
  backWith(back.startsWith("/bar-planning") ? back : "/bar-planning", res, "MPRE attempt removed.");
}

type Jurisdiction = Awaited<ReturnType<typeof listJurisdictions>>[number];
type TargetSource = ReturnType<typeof chooseBarTargets>["source"];

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

function targetsDescriptionFor(source: TargetSource): string {
  if (source === "saved")
    return "Your saved target jurisdictions. Change the selection below and save it again.";
  if (source === "profile")
    return "Preselected from the preferred states in your profile. Save the selection to keep it.";
  return `Choose up to ${MAX_BAR_TARGETS} jurisdictions, then show them or save them as your targets.`;
}

function targetsSub(source: TargetSource, count: number): string {
  if (source === "saved") return "Saved as your targets";
  if (source === "profile") return "From your profile";
  return count ? "Selected, not saved" : "Choose below";
}

function completedAttemptsSub(count: number): string {
  if (!count) return "Self-reported, 50–150";
  const s = count === 1 ? "" : "s";
  return `${count} completed attempt${s} · scale 50–150`;
}

function minimumsLabel(minimums: number[]): string | null {
  if (!minimums.length) return null;
  const lo = Math.min(...minimums);
  const hi = Math.max(...minimums);
  return lo === hi ? String(minimums[0]) : `${lo}–${hi}`;
}

function backHref(chosen: string[]): string {
  const query = chosen.length ? `?j=${chosen.join(",")}` : "";
  return `/bar-planning${query}`;
}

function ScoreVsMinimum({
  highest,
  minimum,
}: Readonly<{ highest: number | null; minimum: number | null }>) {
  if (highest === null) {
    return <span className="text-fg-muted">No completed attempt recorded</span>;
  }
  if (minimum === null) return <>{`${highest}`}</>;
  return (
    <>
      <span className="num font-semibold">{highest}</span>,{" "}
      {highest >= minimum ? "at or above" : "below"} the published minimum
    </>
  );
}

function SavedTargetsBar({ saved, isSaved }: Readonly<{ saved: string[]; isSaved: boolean }>) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <p>
        {isSaved ? "Showing your saved targets" : "Saved targets"}:{" "}
        <span className="font-semibold">{saved.join(", ")}</span>
      </p>
      {!isSaved && (
        <Link href={`/bar-planning?j=${saved.join(",")}`} className="link">
          Show saved targets
        </Link>
      )}
      <form action={onClearTargets}>
        <SubmitButton variant="ghost" pendingText="Clearing…">
          Clear saved targets
        </SubmitButton>
      </form>
    </div>
  );
}

function TargetDetails({
  targets,
  highest,
}: Readonly<{ targets: Jurisdiction[]; highest: number | null }>) {
  return (
    <div className="mt-6 space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="t-h3">Jurisdiction comparison</h3>
          <span className="flex flex-wrap gap-1.5">
            <ProvenanceBadge kind="published">Published by NCBE</ProvenanceBadge>
            <ProvenanceBadge kind="assumption">Your score</ProvenanceBadge>
          </span>
        </div>
        <DataTable caption="Published MPRE minimums and NextGen bar exam timing for your target jurisdictions (NCBE), beside your highest recorded MPRE">
          <thead>
            <tr>
              <Th>Jurisdiction</Th>
              <Th>MPRE</Th>
              <Th className="text-right">Published minimum</Th>
              <Th>Your highest recorded score</Th>
              <Th>First NextGen UBE</Th>
              <Th>Last verified</Th>
              <Th>Official sources</Th>
            </tr>
          </thead>
          <tbody>
            {targets.map((j) => {
              const href = safeExternalUrl(j.authorityUrl);
              return (
                <tr key={j.code} className="hover:bg-surface-muted">
                  <Td>
                    <Link
                      href={`/bar-admission/${j.code.toLowerCase()}`}
                      className="hover:text-primary font-semibold hover:underline"
                    >
                      {j.name}
                    </Link>
                    <span className="t-meta block">{j.code}</span>
                  </Td>
                  <Td>{MPRE_LABELS[j.mpreRequired]}</Td>
                  <TdNum className="font-semibold">
                    {j.mpreMinimumScore ?? (
                      <span className="text-fg-muted font-normal italic">
                        {j.mpreRequired === "no" ? "Not applicable" : "Not verified"}
                      </span>
                    )}
                  </TdNum>
                  <Td className="text-sm">
                    <ScoreVsMinimum highest={highest} minimum={j.mpreMinimumScore} />
                  </Td>
                  <Td className="whitespace-nowrap">
                    {j.nextgenFirst ??
                      (j.nextgenStatus === "not_adopted" ? (
                        "Not adopted (NCBE)"
                      ) : (
                        <span className="text-fg-muted italic">Not verified</span>
                      ))}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {j.retrievedOn ? (
                      formatDateOnly(j.retrievedOn, { short: true })
                    ) : (
                      <span className="text-fg-muted">Not recorded</span>
                    )}
                  </Td>
                  <Td className="text-sm">
                    <span className="flex flex-col gap-0.5 whitespace-nowrap">
                      {href ? (
                        <a href={href} className="link inline-flex min-h-6 items-center" {...ext}>
                          {"Authority site"}
                          <span className="sr-only">
                            {" "}
                            for {j.name}: {j.authorityName} (opens in a new tab)
                          </span>
                        </a>
                      ) : null}
                      <a
                        href={ncbeJurisdictionUrl(j.code)}
                        className="link inline-flex min-h-6 items-center"
                        {...ext}
                      >
                        {"NCBE page"}
                        <span className="sr-only"> for {j.name} (opens in a new tab)</span>
                      </a>
                    </span>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
        <p className="t-meta">
          Descriptive only. Each jurisdiction decides whether it accepts a score, from which date
          and for how long; confirm with its admitting authority. Figures from{" "}
          <a href={NCBE_URLS.jurisdictions} className="link" {...ext}>
            NCBE jurisdiction pages
          </a>
          , read on {formatDateOnly(BAR_RETRIEVED_ON)}.
        </p>
      </div>
      <section aria-labelledby="checklist-h" className="space-y-4">
        <div>
          <h3 id="checklist-h" className="t-h3">
            What to confirm with each authority
          </h3>
          <p className="t-meta mt-1">
            PreLaw Advisor shows only what NCBE publishes. Everything else comes from the admitting
            authority.
          </p>
        </div>
        <ul className="grid gap-4 lg:grid-cols-2">
          {targets.map((j) => {
            const href = safeExternalUrl(j.authorityUrl);
            return (
              <li key={j.code} className="border-border rounded-lg border">
                <div className="border-border flex items-baseline justify-between gap-3 border-b px-4 py-3">
                  <p className="font-semibold">{j.name}</p>
                  <span className="t-meta">
                    {j.retrievedOn
                      ? `Verified ${formatDateOnly(j.retrievedOn, { short: true })}`
                      : null}
                  </span>
                </div>
                <ul className="list-disc space-y-1.5 px-4 py-3 pl-9 text-sm">
                  <li>
                    MPRE: {MPRE_LABELS[j.mpreRequired].toLowerCase()}
                    {j.mpreMinimumScore ? `, minimum ${j.mpreMinimumScore}` : ""}. Confirm how long
                    a score stays valid.
                  </li>
                  <li>
                    Bar exam: first NextGen UBE{" "}
                    {j.nextgenFirst ??
                      (j.nextgenStatus === "not_adopted" ? "not adopted per NCBE" : "not verified")}
                    . Confirm which exam is given when you plan to sit.
                  </li>
                  <li>Character and fitness application: process and timing.</li>
                  <li>Education requirements, application deadlines and fees.</li>
                </ul>
                <p className="border-border flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2.5 text-sm">
                  {href ? (
                    <a href={href} className="link" {...ext}>
                      {j.authorityName}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : null}
                  <a href={ncbeJurisdictionUrl(j.code)} className="link" {...ext}>
                    NCBE page<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function TargetsBody({
  targets,
  highest,
  directoryEmpty,
}: Readonly<{ targets: Jurisdiction[]; highest: number | null; directoryEmpty: boolean }>) {
  if (targets.length) return <TargetDetails targets={targets} highest={highest} />;
  if (directoryEmpty) {
    return (
      <p className="text-fg-muted mt-4 text-sm">
        The jurisdiction directory has not been published yet.
      </p>
    );
  }
  return <p className="text-fg-muted mt-4 text-sm">No target jurisdictions selected.</p>;
}

export default async function BarPlanningPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/bar-planning");
  const { attempts, profile } = await withUserScope(user.id, async (tx) => ({
    attempts: await tx
      .select()
      .from(applicantTestScores)
      .where(and(eq(applicantTestScores.test, "mpre")))
      .orderBy(desc(applicantTestScores.testDate)),
    profile: (
      await tx
        .select({
          states: applicantProfiles.preferredStates,
          saved: applicantProfiles.barTargetJurisdictions,
        })
        .from(applicantProfiles)
        .limit(1)
    )[0],
  }));
  const saved = profile?.saved ?? [];
  const { codes: chosen, source } = chooseBarTargets({
    url: sp.j,
    saved,
    profileStates: profile?.states,
  });
  const isSaved = saved.length > 0 && sameBarCodes(chosen, saved);
  const targetsDescription = targetsDescriptionFor(source);
  const jurisdictions = await listJurisdictions();
  const targets = jurisdictions.filter((j) => chosen.includes(j.code));
  const completed = attempts.filter((a) => a.attemptStatus === "completed" && a.mpreScore !== null);
  const highest = completed.length ? Math.max(...completed.map((a) => a.mpreScore!)) : null;
  const back = backHref(chosen);
  const scheduled = attempts
    .filter((a) => a.attemptStatus === "scheduled" && a.testDate)
    .map((a) => a.testDate!)
    .sort()[0];
  const minimums = targets.map((j) => j.mpreMinimumScore).filter((n): n is number => n !== null);
  const verifiedDates = targets
    .map((j) => j.retrievedOn)
    .filter((d): d is string => !!d)
    .sort(ordinal);

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Planning"
        title="Bar & MPRE planning"
        description="Keep your MPRE results beside the published minimums of the jurisdictions you are considering, compare those jurisdictions side by side, and track what to confirm with each admitting authority."
        actions={
          <ButtonLink href="/bar-admission" variant="secondary">
            Bar admission directory
          </ButtonLink>
        }
      />
      <FlashMessage sp={sp as Record<string, string | undefined>} />

      <KeyFigures label="Bar planning summary">
        <KeyFigure
          label="Highest MPRE score"
          value={highest}
          sub={completedAttemptsSub(completed.length)}
        />
        <KeyFigure
          label="Next MPRE"
          value={scheduled ? formatDateOnly(scheduled, { short: true }) : null}
          className="[&_dd.num]:text-[1.375rem]"
          sub={scheduled ? "Scheduled by you" : "Add a scheduled date below"}
        />
        <KeyFigure
          label="Target jurisdictions"
          value={targets.length}
          sub={targetsSub(source, targets.length)}
        />
        <KeyFigure
          label="Published MPRE minimums"
          value={minimumsLabel(minimums)}
          sub={
            verifiedDates.length
              ? `NCBE, read ${formatDateOnly(verifiedDates.at(-1)!, { short: true })}`
              : "For your target jurisdictions"
          }
        />
      </KeyFigures>

      <WorkspaceSection
        id="mpre"
        title="MPRE score history"
        description="Self-reported scaled scores (50–150). Only you can see them."
      >
        {attempts.length ? (
          <DataTable caption="Your MPRE attempts" captionHidden>
            <thead>
              <tr>
                <Th>Test date</Th>
                <Th>Status</Th>
                <Th className="text-right">Scaled score</Th>
                <Th>Notes</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((a) => (
                <tr key={a.id}>
                  <Td className="whitespace-nowrap">{formatDateOnly(a.testDate)}</Td>
                  <Td>
                    <Badge tone={a.attemptStatus === "scheduled" ? "info" : "neutral"}>
                      {a.attemptStatus === "scheduled" ? "Scheduled" : "Completed"}
                    </Badge>
                  </Td>
                  <TdNum>
                    {a.mpreScore ?? <span className="text-fg-muted italic">No score yet</span>}
                  </TdNum>
                  <Td className="text-sm">{a.notes ?? ""}</Td>
                  <Td>
                    <form action={onDelete}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="back" value={back} />
                      <ConfirmSubmit message="Remove this MPRE attempt?" variant="ghost">
                        Remove
                      </ConfirmSubmit>
                    </form>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <EmptyState title="No MPRE attempts recorded">
            Add a scheduled test date or a score from your NCBE score report below.
          </EmptyState>
        )}

        <form
          action={onAdd}
          aria-label="Add an MPRE attempt"
          className="bg-surface-muted border-border mt-6 grid gap-4 rounded-lg border p-4 sm:grid-cols-4 sm:items-end sm:p-5"
        >
          <input type="hidden" name="back" value={back} />
          <Field label="Status" htmlFor="status">
            <Select id="status" name="status" defaultValue="completed">
              <option value="completed">Completed</option>
              <option value="scheduled">Scheduled</option>
            </Select>
          </Field>
          <Field label="Test date" htmlFor="testDate" required>
            <Input id="testDate" name="testDate" type="date" required />
          </Field>
          <Field label="Scaled score" htmlFor="mpreScore" hint="Leave blank if scheduled.">
            <Input id="mpreScore" name="mpreScore" type="number" min={50} max={150} step={1} />
          </Field>
          <SubmitButton>Add attempt</SubmitButton>
          <Field label="Notes (optional)" htmlFor="notes" className="sm:col-span-4">
            <Textarea id="notes" name="notes" maxLength={1000} className="min-h-16" />
          </Field>
        </form>
      </WorkspaceSection>

      <WorkspaceSection id="targets" title="Target jurisdictions" description={targetsDescription}>
        {saved.length > 0 && <SavedTargetsBar saved={saved} isSaved={isSaved} />}
        <details
          className="bg-surface-muted border-border rounded-lg border px-4 py-3 sm:px-5"
          open={!chosen.length}
        >
          <summary className="cursor-pointer text-sm font-semibold">Choose jurisdictions</summary>
          <form method="get" action="/bar-planning" className="mt-3 space-y-3">
            <fieldset>
              <legend className="sr-only">Jurisdictions</legend>
              <ul className="grid gap-1.5 text-sm sm:grid-cols-3 lg:grid-cols-4">
                {BAR_JURISDICTIONS.map((j) => (
                  <li key={j.code}>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        name="j"
                        value={j.code}
                        defaultChecked={chosen.includes(j.code)}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      {j.name}
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <div className="flex flex-wrap gap-3">
              <SubmitButton variant="secondary" pendingText="Updating…">
                Show selected
              </SubmitButton>
              <SubmitButton formAction={onSaveTargets} pendingText="Saving…">
                Save as my targets
              </SubmitButton>
            </div>
          </form>
        </details>

        <TargetsBody
          targets={targets}
          highest={highest}
          directoryEmpty={jurisdictions.length === 0}
        />
      </WorkspaceSection>
    </div>
  );
}
