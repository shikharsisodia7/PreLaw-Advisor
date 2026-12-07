import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import {
  admissionsCycles,
  applicantPracticeInterests,
  applicantProfileMajors,
  applicantProfiles,
  applicantTestScores,
  cipFields,
} from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { currentCycle } from "@/lib/cycles";
import { formatDateOnly } from "@/lib/deadlines";
import { REGIONS, STATES } from "@/lib/geo";
import { requireUser } from "@/lib/session";
import { CAREER_SETTINGS, FORMAT_PREFERENCES } from "@/lib/taxonomy/career-settings";
import type { MajorKind } from "@/lib/taxonomy/profile";
import { addTestScore, deleteTestScore, saveProfile } from "@/server/actions/workspace";
import { backWith, bool, list, str } from "@/server/forms";
import { groupAreas, listAreas } from "@/server/taxonomy";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { MajorCombobox } from "@/components/workspace/major-combobox";

export const metadata: Metadata = { title: "Applicant profile" };
export const dynamic = "force-dynamic";

const MAJOR_FIELDS: { name: string; kind: MajorKind; position: number; label: string }[] = [
  { name: "majorPrimary", kind: "primary_major", position: 0, label: "Primary major" },
  { name: "majorAdditional", kind: "additional_major", position: 0, label: "Additional major" },
  { name: "minor1", kind: "minor", position: 0, label: "Minor" },
  { name: "minor2", kind: "minor", position: 1, label: "Second minor" },
];

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-h`}
      className="border-rule grid gap-x-12 gap-y-5 border-t pt-7 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"
    >
      <div>
        <h2 id={`${id}-h`} className="t-h3 text-[1.375rem]">
          {title}
        </h2>
        {description ? <div className="text-fg-muted mt-2 text-sm">{description}</div> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/profile");
  const [{ profile, scores, majors, interests }, areas] = await Promise.all([
    withUserScope(user.id, async (tx) => ({
      profile: (await tx.select().from(applicantProfiles).limit(1))[0] ?? null,
      scores: await tx
        .select()
        .from(applicantTestScores)
        .orderBy(desc(applicantTestScores.createdAt)),
      majors: await tx
        .select({
          kind: applicantProfileMajors.kind,
          position: applicantProfileMajors.position,
          cipCode: applicantProfileMajors.cipCode,
          customName: applicantProfileMajors.customName,
          originalText: applicantProfileMajors.originalText,
          cipTitle: cipFields.title,
        })
        .from(applicantProfileMajors)
        .leftJoin(cipFields, eq(cipFields.code, applicantProfileMajors.cipCode))
        .orderBy(asc(applicantProfileMajors.position)),
      interests: (
        await tx
          .select({ id: applicantPracticeInterests.practiceAreaId })
          .from(applicantPracticeInterests)
      ).map((r) => r.id),
    })),
    listAreas(),
  ]);
  const cycleLabel = profile?.cycleId
    ? (
        await getDb()
          .select({ l: admissionsCycles.label })
          .from(admissionsCycles)
          .where(eq(admissionsCycles.id, profile.cycleId))
          .limit(1)
      )[0]?.l
    : undefined;
  const cur = currentCycle();
  const cycleOptions = [
    `${cur.entryYear - 2}-${cur.entryYear - 1}`,
    cur.label,
    `${cur.entryYear}-${cur.entryYear + 1}`,
    `${cur.entryYear + 1}-${cur.entryYear + 2}`,
  ];
  const groups = groupAreas(areas);
  const chosen = new Set(interests);
  const chosenAreas = areas.filter((a) => chosen.has(a.id));

  async function onSave(fd: FormData) {
    "use server";
    const res = await saveProfile({
      fullName: str(fd, "fullName"),
      graduationYear: str(fd, "graduationYear"),
      undergraduateInstitution: str(fd, "undergraduateInstitution"),
      casGpa: str(fd, "casGpa"),
      selfReportedGpa: str(fd, "selfReportedGpa"),
      cycle: str(fd, "cycle") || null,
      preferredRegions: list(fd, "preferredRegions"),
      preferredStates: list(fd, "preferredStates"),
      majors: (
        [
          ["majorPrimary", "primary_major"],
          ["majorAdditional", "additional_major"],
          ["minor1", "minor"],
          ["minor2", "minor"],
        ] as const
      ).map(([name, kind]) => ({
        kind,
        text: str(fd, `${name}Text`),
        code: str(fd, `${name}Code`),
      })),
      practiceAreas: list(fd, "practiceAreas"),
      careerSettings: list(fd, "careerSettings"),
      formatPreferences: list(fd, "formatPreferences"),
      desiredStartYear: str(fd, "desiredStartYear"),
      annualBudget: str(fd, "annualBudget"),
      notes: str(fd, "notes"),
    });
    backWith("/profile", res, "Profile saved.");
  }

  async function onAddScore(fd: FormData) {
    "use server";
    const res = await addTestScore({
      test: str(fd, "test") === "gre" ? "gre" : "lsat",
      lsatScore: str(fd, "lsatScore"),
      greVerbal: str(fd, "greVerbal"),
      greQuant: str(fd, "greQuant"),
      greWriting: str(fd, "greWriting"),
      testDate: str(fd, "testDate"),
      isPlanned: bool(fd, "isPlanned"),
    });
    backWith("/profile", res, "Score added.");
  }

  async function onDeleteScore(fd: FormData) {
    "use server";
    backWith("/profile", await deleteTestScore(str(fd, "id")), "Score removed.");
  }

  const officialScores = scores.filter((s) => s.attemptKind === "official");
  const otherLsat = scores.length - officialScores.length;
  const has = (arr: string[] | undefined, v: string) => (arr ?? []).includes(v);
  const major = (kind: MajorKind, position: number) =>
    majors.find((m) => m.kind === kind && m.position === position);

  return (
    <div className="space-y-10">
      <header>
        <p className="t-eyebrow text-primary">My workspace</p>
        <h1 className="t-h2 mt-2">Applicant profile</h1>
        <p className="text-fg-muted mt-2 max-w-2xl">
          Private to you. Your scores and GPA are used only to show where your numbers fall beside
          each school&rsquo;s published percentiles.
        </p>
      </header>
      {sp.welcome ? (
        <p className="border-slate bg-slate-soft border-l-4 px-5 py-4 text-[0.9375rem]">
          Welcome. Add your details to personalize school pages and your dashboard.
        </p>
      ) : null}
      <FlashMessage sp={sp} />

      <Section
        id="testing"
        title="Testing"
        description={
          <>
            <p>
              Your highest official, completed LSAT is used for school comparisons. Practice scores
              never are. GRE scores are never converted to LSAT equivalents.
            </p>
            <p className="mt-2">
              <Link href="/lsat" className="link">
                Open the LSAT Center
              </Link>{" "}
              for practice tests, section results, analytics and a study plan.
            </p>
          </>
        }
      >
        {otherLsat ? (
          <p className="text-fg-muted mb-3 text-sm">
            {otherLsat} practice, diagnostic or simulated LSAT attempt
            {otherLsat === 1 ? " is" : "s are"} kept in the{" "}
            <Link href="/lsat/scores" className="link">
              LSAT Center
            </Link>{" "}
            and not listed here.
          </p>
        ) : null}
        {officialScores.length ? (
          <ul className="divide-border border-border mb-5 divide-y border-y">
            {officialScores.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span>
                  <strong className="font-semibold">{s.test.toUpperCase()}</strong>{" "}
                  {s.isPlanned || s.attemptStatus === "scheduled"
                    ? "planned"
                    : s.test === "lsat" && s.attemptStatus !== "completed"
                      ? s.attemptStatus === "cancelled"
                        ? "score cancelled"
                        : s.attemptStatus
                      : s.test === "lsat"
                        ? (s.lsatScore ?? "—")
                        : `V ${s.greVerbal ?? "—"} · Q ${s.greQuant ?? "—"} · AW ${s.greWriting ?? "—"}`}
                  {s.testDate ? (
                    <span className="text-fg-muted">
                      {" "}
                      · {formatDateOnly(s.testDate, { short: true })}
                    </span>
                  ) : null}
                </span>
                <form action={onDeleteScore}>
                  <input type="hidden" name="id" value={s.id} />
                  <button
                    className="text-fg-muted hover:text-danger p-1"
                    aria-label={`Remove ${s.test.toUpperCase()} score`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted mb-5 text-sm">No scores or planned tests yet.</p>
        )}
        <form action={onAddScore} className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          <Field label="Test" htmlFor="test">
            <Select id="test" name="test">
              <option value="lsat">LSAT</option>
              <option value="gre">GRE</option>
            </Select>
          </Field>
          <Field label="LSAT" htmlFor="lsatScore">
            <Input id="lsatScore" name="lsatScore" type="number" min={120} max={180} />
          </Field>
          <Field label="GRE V" htmlFor="greVerbal">
            <Input id="greVerbal" name="greVerbal" type="number" min={130} max={170} />
          </Field>
          <Field label="GRE Q" htmlFor="greQuant">
            <Input id="greQuant" name="greQuant" type="number" min={130} max={170} />
          </Field>
          <Field label="GRE AW" htmlFor="greWriting">
            <Input id="greWriting" name="greWriting" type="number" min={0} max={6} step={0.5} />
          </Field>
          <Field label="Test date" htmlFor="testDate">
            <Input id="testDate" name="testDate" type="date" />
          </Field>
          <div className="col-span-2 flex flex-wrap items-center justify-between gap-3 sm:col-span-6">
            <Checkbox name="isPlanned" label="This is a planned test (no score yet)" />
            <SubmitButton variant="secondary">Add score</SubmitButton>
          </div>
        </form>
      </Section>

      <form action={onSave} className="space-y-10">
        <Section
          id="background"
          title="Undergraduate background"
          description={
            <>
              <p>
                Law schools do not require a specific undergraduate major. Choose the field that
                best matches your actual degree.
              </p>
              <p className="mt-2">
                Your major is a record of what you studied. It is not used to assess or predict
                anything.{" "}
                <Link href="/undergraduate-majors" className="link">
                  About undergraduate majors
                </Link>
              </p>
            </>
          }
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Name" htmlFor="fullName">
              <Input
                id="fullName"
                name="fullName"
                defaultValue={profile?.fullName ?? user.name}
                maxLength={120}
                autoComplete="name"
              />
            </Field>
            <Field label="Undergraduate institution" htmlFor="undergraduateInstitution">
              <Input
                id="undergraduateInstitution"
                name="undergraduateInstitution"
                defaultValue={profile?.undergraduateInstitution ?? ""}
                maxLength={200}
              />
            </Field>
            {MAJOR_FIELDS.map((f) => {
              const m = major(f.kind, f.position);
              return (
                <MajorCombobox
                  key={f.name}
                  name={f.name}
                  label={f.label}
                  defaultText={m?.customName ?? m?.cipTitle ?? m?.originalText ?? ""}
                  defaultCode={m?.cipCode ?? ""}
                  hint={
                    m?.originalText && m.originalText !== (m.customName ?? m.cipTitle)
                      ? `You originally entered “${m.originalText}”.`
                      : undefined
                  }
                />
              );
            })}
            <Field label="Graduation year" htmlFor="graduationYear">
              <Input
                id="graduationYear"
                name="graduationYear"
                type="number"
                min={1950}
                max={2100}
                defaultValue={profile?.graduationYear ?? ""}
              />
            </Field>
            <div className="hidden sm:block" />
            <Field
              label="LSAC CAS GPA (if known)"
              htmlFor="casGpa"
              hint="Used in comparisons when present."
            >
              <Input
                id="casGpa"
                name="casGpa"
                type="number"
                step="0.01"
                min={0}
                max={4.33}
                defaultValue={profile?.casGpa ?? ""}
              />
            </Field>
            <Field label="Self-reported GPA" htmlFor="selfReportedGpa">
              <Input
                id="selfReportedGpa"
                name="selfReportedGpa"
                type="number"
                step="0.01"
                min={0}
                max={4.33}
                defaultValue={profile?.selfReportedGpa ?? ""}
              />
            </Field>
          </div>
        </Section>

        <Section id="prefs" title="Law school preferences">
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Application cycle" htmlFor="cycle">
              <Select id="cycle" name="cycle" defaultValue={cycleLabel ?? cur.label}>
                {cycleOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Desired start year" htmlFor="desiredStartYear">
              <Input
                id="desiredStartYear"
                name="desiredStartYear"
                type="number"
                min={2000}
                max={2100}
                defaultValue={profile?.desiredStartYear ?? ""}
              />
            </Field>
            <Field label="Estimated annual budget ($)" htmlFor="annualBudget">
              <Input
                id="annualBudget"
                name="annualBudget"
                type="number"
                min={0}
                step={1000}
                defaultValue={profile?.annualBudget ?? ""}
              />
            </Field>
          </div>
          <fieldset className="mt-6">
            <legend className="mb-2 text-sm font-medium">Program format</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {FORMAT_PREFERENCES.map((f) => (
                <Checkbox
                  key={f.key}
                  name="formatPreferences"
                  value={f.key}
                  label={f.label}
                  defaultChecked={has(profile?.formatPreferences, f.key)}
                />
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-6">
            <legend className="mb-2 text-sm font-medium">Preferred regions</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {REGIONS.map((r) => (
                <Checkbox
                  key={r}
                  name="preferredRegions"
                  value={r}
                  label={r}
                  defaultChecked={has(profile?.preferredRegions, r)}
                />
              ))}
            </div>
          </fieldset>
          <Field
            label="Preferred states"
            htmlFor="preferredStates"
            hint="Hold Ctrl or ⌘ to select several."
            className="mt-6 max-w-sm"
          >
            <Select
              id="preferredStates"
              name="preferredStates"
              multiple
              className="h-40"
              defaultValue={profile?.preferredStates ?? []}
            >
              {Object.entries(STATES).map(([code, s]) => (
                <option key={code} value={code}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
        </Section>

        <Section
          id="areas"
          title="Areas of legal interest"
          description={
            <>
              <p>
                What kind of legal work interests you. Choose up to twelve, or none. Most students
                change their minds in law school, and schools do not ask you to commit.
              </p>
              <p className="mt-2">
                <Link href="/areas-of-law" className="link">
                  Read about each area
                </Link>
              </p>
            </>
          }
        >
          {chosenAreas.length ? (
            <p className="mb-4 text-sm">
              <span className="text-fg-muted">Selected: </span>
              {chosenAreas.map((a) => a.name).join(" · ")}
            </p>
          ) : null}
          <div className="border-border relative max-h-[26rem] overflow-y-auto border-y">
            {groups.map((g) => (
              <fieldset key={g.slug} className="border-border border-b py-3 last:border-b-0">
                <legend className="sr-only">{g.name}</legend>
                <Checkbox
                  name="practiceAreas"
                  value={g.slug}
                  label={<span className="font-medium">{g.name}</span>}
                  defaultChecked={chosen.has(g.id)}
                />
                {g.children.length ? (
                  <div className="mt-2 ml-6 flex flex-wrap gap-x-5 gap-y-1.5">
                    {g.children.map((c) => (
                      <Checkbox
                        key={c.slug}
                        name="practiceAreas"
                        value={c.slug}
                        label={c.name}
                        defaultChecked={chosen.has(c.id)}
                      />
                    ))}
                  </div>
                ) : null}
              </fieldset>
            ))}
          </div>
        </Section>

        <Section
          id="settings"
          title="Career setting interests"
          description="Where you might want to work. This is separate from the area of law: corporate law is an area, a large firm is a setting."
        >
          <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {CAREER_SETTINGS.map((c) => (
              <Checkbox
                key={c.key}
                name="careerSettings"
                value={c.key}
                label={c.label}
                defaultChecked={has(profile?.careerSettings, c.key)}
              />
            ))}
          </div>
        </Section>

        <Section id="notes" title="Notes">
          <Field label="Anything you want to remember" htmlFor="notes">
            <Textarea
              id="notes"
              name="notes"
              defaultValue={profile?.notes ?? ""}
              maxLength={5000}
            />
          </Field>
        </Section>

        <div className="border-rule border-t pt-6">
          <SubmitButton size="lg">Save profile</SubmitButton>
        </div>
      </form>
    </div>
  );
}
