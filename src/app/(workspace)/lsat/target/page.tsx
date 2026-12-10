import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { todayIn } from "@/lib/deadlines";
import { daysBetween, shortDate } from "@/lib/lsat/dates";
import { clearTarget, saveTarget } from "@/server/actions/lsat";
import { backWith, list, str } from "@/server/forms";
import { loadAttempts, loadTarget, toStat } from "@/server/lsat";
import { signed, summarizeKind, targetGap } from "@/lib/lsat/stats";
import {
  priorityLabel,
  STUDY_PRIORITIES,
  WEEKDAY_LABELS,
  WEEKDAYS,
  type Weekday,
} from "@/lib/lsat/taxonomy";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { DescriptiveNote, KeyFigure, KeyFigures } from "@/components/lsat/bits";

export const metadata: Metadata = { title: "LSAT target" };
export const dynamic = "force-dynamic";

async function onSave(fd: FormData) {
  "use server";
  const res = await saveTarget({
    targetScore: str(fd, "targetScore"),
    targetTestDate: str(fd, "targetTestDate"),
    baselineScore: str(fd, "baselineScore"),
    weeklyHours: str(fd, "weeklyHours"),
    preferredDays: list(fd, "preferredDays") as Weekday[],
    priorities: list(fd, "priorities"),
    notes: str(fd, "notes"),
  });
  backWith("/lsat/target", res, "Target saved.");
}

async function onClear() {
  "use server";
  backWith("/lsat/target", await clearTarget(), "Target cleared.");
}

export default async function TargetPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/lsat/target");
  const today = todayIn();
  const [t, rows] = await Promise.all([loadTarget(user.id), loadAttempts(user.id)]);
  const attempts = rows.map(toStat);
  const official = summarizeKind(attempts, "official");
  const practice = summarizeKind(attempts, "practice");
  const target = t?.targetScore ?? null;
  const days = t?.targetTestDate ? daysBetween(today, t.targetTestDate) : null;

  const gaps: { label: string; score: number | null; date: string | null; gap: number | null }[] = [
    {
      label: "Latest official score",
      score: official.latest?.score ?? null,
      date: official.latest?.date ?? null,
      gap: targetGap(target, official.latest?.score),
    },
    {
      label: "Latest practice score",
      score: practice.latest?.score ?? null,
      date: practice.latest?.date ?? null,
      gap: targetGap(target, practice.latest?.score),
    },
    {
      label: "Baseline you entered",
      score: t?.baselineScore ?? null,
      date: null,
      gap: targetGap(target, t?.baselineScore),
    },
  ];

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="LSAT Center"
        title="Target and test date"
        description="Set a goal and a weekly routine. The numbers below compare your goal with scores you recorded."
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection id="gap" title="Where you are against your target">
        {target === null ? (
          <p className="text-fg-muted text-sm">Set a target score below to see the gap.</p>
        ) : (
          <>
            <KeyFigures label="Your target" className="mb-5">
              <KeyFigure label="Target score" source="goal" value={target} />
              <KeyFigure
                label="Planned test date"
                value={t?.targetTestDate ? shortDate(t.targetTestDate) : null}
                className="[&_dd.num]:text-[1.375rem]"
                sub={
                  days === null
                    ? undefined
                    : days > 0
                      ? `${days} days away`
                      : days === 0
                        ? "Today"
                        : `${-days} days ago`
                }
              />
              <KeyFigure
                label="Gap to latest official"
                source="official"
                value={(() => {
                  const g = targetGap(target, official.latest?.score);
                  return g === null ? null : g <= 0 ? "Met" : signed(g);
                })()}
                sub={official.latest ? `Score ${official.latest.score}` : "No official score yet"}
              />
              <KeyFigure
                label="Gap to latest practice"
                source="practice"
                value={(() => {
                  const g = targetGap(target, practice.latest?.score);
                  return g === null ? null : g <= 0 ? "Met" : signed(g);
                })()}
                sub={practice.latest ? `Score ${practice.latest.score}` : "No practice score yet"}
              />
            </KeyFigures>
            <DataTable caption="Points between each recorded score and your target">
              <thead>
                <tr>
                  <Th>Compared with</Th>
                  <Th className="text-right">Score</Th>
                  <Th>Date</Th>
                  <Th className="text-right">Points to target</Th>
                </tr>
              </thead>
              <tbody>
                {gaps.map((g) => (
                  <tr key={g.label}>
                    <Td>{g.label}</Td>
                    <TdNum>{g.score ?? "Not recorded"}</TdNum>
                    <Td className="text-fg-muted">{g.date ? shortDate(g.date) : "—"}</Td>
                    <TdNum className="font-semibold">
                      {g.gap === null
                        ? "—"
                        : g.gap <= 0
                          ? `At or above target (${signed(-g.gap)})`
                          : signed(g.gap)}
                    </TdNum>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </>
        )}
        <div className="mt-4">
          <DescriptiveNote>
            A target is a planning aid. Study hours and practice scores do not guarantee any
            particular official score. Official LSAT dates and registration deadlines are on{" "}
            <a
              href="https://www.lsac.org/LSATdates"
              className="link"
              rel="noopener noreferrer"
              target="_blank"
            >
              LSAC&rsquo;s test dates page
            </a>{" "}
            and summarized in the{" "}
            <Link href="/lsat-guide#dates" className="link">
              LSAT guide
            </Link>
            .
          </DescriptiveNote>
        </div>
      </WorkspaceSection>

      <WorkspaceSection id="edit" title={t ? "Edit your target" : "Set a target"}>
        <form
          action={onSave}
          className="bg-surface-muted border-border space-y-6 rounded-lg border p-4 sm:p-5"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Target score (120–180)" htmlFor="targetScore">
              <Input
                id="targetScore"
                name="targetScore"
                type="number"
                min={120}
                max={180}
                defaultValue={t?.targetScore ?? ""}
              />
            </Field>
            <Field label="Planned test date" htmlFor="targetTestDate">
              <Input
                id="targetTestDate"
                name="targetTestDate"
                type="date"
                defaultValue={t?.targetTestDate ?? ""}
              />
            </Field>
            <Field
              label="Baseline score"
              htmlFor="baselineScore"
              hint="For example, your first diagnostic."
            >
              <Input
                id="baselineScore"
                name="baselineScore"
                type="number"
                min={120}
                max={180}
                defaultValue={t?.baselineScore ?? ""}
              />
            </Field>
            <Field label="Weekly study hours" htmlFor="weeklyHours" hint="Up to 80.">
              <Input
                id="weeklyHours"
                name="weeklyHours"
                type="number"
                min={0}
                max={80}
                step={0.5}
                defaultValue={t?.weeklyHours ?? ""}
              />
            </Field>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Preferred study days</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {WEEKDAYS.map((d) => (
                <Checkbox
                  key={d}
                  name="preferredDays"
                  value={d}
                  label={WEEKDAY_LABELS[d]}
                  defaultChecked={t?.preferredDays.includes(d)}
                />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Priorities</legend>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {STUDY_PRIORITIES.map((p) => (
                <Checkbox
                  key={p.key}
                  name="priorities"
                  value={p.key}
                  label={p.label}
                  defaultChecked={t?.priorities.includes(p.key)}
                />
              ))}
            </div>
          </fieldset>
          <Field label="Notes" htmlFor="notes">
            <Textarea id="notes" name="notes" maxLength={2000} defaultValue={t?.notes ?? ""} />
          </Field>
          <SubmitButton>Save target</SubmitButton>
        </form>
      </WorkspaceSection>

      {t ? (
        <WorkspaceSection id="current" title="Saved plan">
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-fg-muted">Preferred days</dt>
              <dd>
                {t.preferredDays.length
                  ? t.preferredDays.map((d) => WEEKDAY_LABELS[d as Weekday] ?? d).join(", ")
                  : "None chosen"}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted">Priorities</dt>
              <dd>
                {t.priorities.length ? t.priorities.map(priorityLabel).join(", ") : "None chosen"}
              </dd>
            </div>
          </dl>
          <form action={onClear} className="mt-5">
            <ConfirmSubmit variant="ghost" message="Clear your target, test date and preferences?">
              Clear target
            </ConfirmSubmit>
          </form>
        </WorkspaceSection>
      ) : null}
    </div>
  );
}
