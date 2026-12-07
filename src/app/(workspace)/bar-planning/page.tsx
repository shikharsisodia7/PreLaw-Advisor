import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { applicantProfiles, applicantTestScores } from "@/db/schema";
import { BAR_JURISDICTIONS, MPRE_LABELS, NCBE_URLS, ncbeJurisdictionUrl } from "@/lib/bar/catalog";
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

export default async function BarPlanningPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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
  const targetsDescription =
    source === "saved"
      ? "Your saved target jurisdictions. Change the selection below and save it again."
      : source === "profile"
        ? "Preselected from the preferred states in your profile. Save the selection to keep it."
        : `Choose up to ${MAX_BAR_TARGETS} jurisdictions, then show them or save them as your targets.`;
  const jurisdictions = await listJurisdictions();
  const targets = jurisdictions.filter((j) => chosen.includes(j.code));
  const completed = attempts.filter((a) => a.attemptStatus === "completed" && a.mpreScore !== null);
  const highest = completed.length ? Math.max(...completed.map((a) => a.mpreScore!)) : null;
  const back = `/bar-planning${chosen.length ? `?j=${chosen.join(",")}` : ""}`;

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Planning"
        title="Bar planning"
        description="Keep your MPRE results beside the published minimums of the jurisdictions you are considering, and a checklist of what to confirm with each admitting authority."
        actions={
          <Link href="/bar-admission" className="link text-sm">
            Bar admission directory
          </Link>
        }
      />
      <FlashMessage sp={sp as Record<string, string | undefined>} />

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
                  <Td>{a.attemptStatus === "scheduled" ? "Scheduled" : "Completed"}</Td>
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

        <form action={onAdd} className="mt-6 grid gap-4 sm:grid-cols-4 sm:items-end">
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
        {saved.length > 0 && (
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
        )}
        <details className="border-border rounded-md border px-4 py-3" open={!chosen.length}>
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

        {targets.length ? (
          <div className="mt-6 space-y-8">
            <DataTable caption="Published MPRE minimums for your target jurisdictions (NCBE)">
              <thead>
                <tr>
                  <Th>Jurisdiction</Th>
                  <Th>MPRE</Th>
                  <Th className="text-right">Published minimum</Th>
                  <Th>Your highest recorded score</Th>
                </tr>
              </thead>
              <tbody>
                {targets.map((j) => (
                  <tr key={j.code}>
                    <Td>
                      <Link
                        href={`/bar-admission/${j.code.toLowerCase()}`}
                        className="font-semibold hover:underline"
                      >
                        {j.name}
                      </Link>
                    </Td>
                    <Td>{MPRE_LABELS[j.mpreRequired]}</Td>
                    <TdNum>
                      {j.mpreMinimumScore ?? (
                        <span className="text-fg-muted italic">
                          {j.mpreRequired === "no" ? "Not applicable" : "Not verified"}
                        </span>
                      )}
                    </TdNum>
                    <Td className="text-sm">
                      {highest === null
                        ? "No completed attempt recorded"
                        : j.mpreMinimumScore === null
                          ? `${highest}`
                          : `${highest}, ${highest >= j.mpreMinimumScore ? "at or above" : "below"} the published minimum`}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <p className="t-meta">
              Descriptive only. Each jurisdiction decides whether it accepts a score, from which
              date and for how long; confirm with its admitting authority. Minimums from{" "}
              <a
                href={NCBE_URLS.jurisdictions}
                className="link"
                target="_blank"
                rel="noopener noreferrer"
              >
                NCBE jurisdiction pages
              </a>
              .
            </p>

            <section aria-labelledby="checklist-h" className="space-y-4">
              <h3 id="checklist-h" className="t-h3">
                What to confirm with each authority
              </h3>
              <ul className="space-y-5">
                {targets.map((j) => {
                  const href = safeExternalUrl(j.authorityUrl);
                  return (
                    <li key={j.code} className="border-border border-t pt-3">
                      <p className="font-semibold">{j.name}</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                        <li>
                          MPRE: {MPRE_LABELS[j.mpreRequired].toLowerCase()}
                          {j.mpreMinimumScore ? `, minimum ${j.mpreMinimumScore}` : ""}. Confirm how
                          long a score stays valid.
                        </li>
                        <li>
                          Bar exam: first NextGen UBE{" "}
                          {j.nextgenFirst ??
                            (j.nextgenStatus === "not_adopted"
                              ? "not adopted per NCBE"
                              : "not verified")}
                          . Confirm which exam is given when you plan to sit.
                        </li>
                        <li>Character and fitness application: process and timing.</li>
                        <li>Education requirements, application deadlines and fees.</li>
                      </ul>
                      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                        {href ? (
                          <a href={href} className="link" target="_blank" rel="noopener noreferrer">
                            {j.authorityName}
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        ) : null}
                        <a
                          href={ncbeJurisdictionUrl(j.code)}
                          className="link"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          NCBE page
                        </a>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        ) : jurisdictions.length === 0 ? (
          <p className="text-fg-muted mt-4 text-sm">
            The jurisdiction directory has not been published yet.
          </p>
        ) : (
          <p className="text-fg-muted mt-4 text-sm">No target jurisdictions selected.</p>
        )}
      </WorkspaceSection>
    </div>
  );
}
