import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import { admissionsCycles, applicantProfiles, applicantTestScores } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { withUserScope } from "@/lib/db/user-scope";
import { currentCycle } from "@/lib/cycles";
import { REGIONS, STATES } from "@/lib/geo";
import { requireUser } from "@/lib/session";
import { addTestScore, deleteTestScore, saveProfile } from "@/server/actions/workspace";
import { backWith, bool, list, str } from "@/server/forms";
import { Card, CardHeader } from "@/components/ui/card";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { formatDateOnly } from "@/lib/deadlines";

export const metadata: Metadata = { title: "Applicant profile" };
export const dynamic = "force-dynamic";

const CAREER = [
  "Public interest",
  "Government",
  "Big Law",
  "Small / mid-size firm",
  "Judicial clerkship",
  "Business / in-house",
  "Academia",
  "Policy",
  "Undecided",
];

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/profile");
  const { profile, scores } = await withUserScope(user.id, async (tx) => ({
    profile: (await tx.select().from(applicantProfiles).limit(1))[0] ?? null,
    scores: await tx
      .select()
      .from(applicantTestScores)
      .orderBy(desc(applicantTestScores.createdAt)),
  }));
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

  async function onSave(fd: FormData) {
    "use server";
    const res = await saveProfile({
      fullName: str(fd, "fullName"),
      graduationYear: str(fd, "graduationYear"),
      undergraduateInstitution: str(fd, "undergraduateInstitution"),
      undergraduateMajor: str(fd, "undergraduateMajor"),
      casGpa: str(fd, "casGpa"),
      selfReportedGpa: str(fd, "selfReportedGpa"),
      cycle: str(fd, "cycle") || null,
      preferredRegions: list(fd, "preferredRegions"),
      preferredStates: list(fd, "preferredStates"),
      careerInterests: list(fd, "careerInterests"),
      ftPtPreference: (str(fd, "ftPtPreference") || null) as
        "full_time" | "part_time" | "either" | null,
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

  const has = (arr: string[] | undefined, v: string) => (arr ?? []).includes(v);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Applicant profile</h1>
        <p className="text-fg-muted mt-1 text-sm">
          Private to you. Used to show where your numbers fall relative to each school&rsquo;s
          published percentiles.
        </p>
      </header>
      {sp.welcome ? (
        <p className="border-info/25 bg-info-soft text-info rounded-lg border px-4 py-3 text-sm">
          Welcome! Add your details to personalize school pages and your dashboard.
        </p>
      ) : null}
      <FlashMessage sp={sp} />

      <Card>
        <CardHeader
          title="Test scores"
          description="Your highest official LSAT is used for comparisons. PreLaw Advisor never converts GRE scores to LSAT equivalents."
        />
        {scores.length ? (
          <ul className="divide-border border-border mb-4 divide-y rounded-lg border">
            {scores.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span>
                  <strong>{s.test.toUpperCase()}</strong>{" "}
                  {s.test === "lsat"
                    ? (s.lsatScore ?? "—")
                    : `V ${s.greVerbal ?? "—"} · Q ${s.greQuant ?? "—"} · AW ${s.greWriting ?? "—"}`}
                  {s.isPlanned ? " (planned)" : ""}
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
                    className="text-fg-muted hover:text-danger rounded p-1"
                    aria-label={`Remove ${s.test.toUpperCase()} score`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted mb-4 text-sm">No scores yet.</p>
        )}
        <form action={onAddScore} className="grid gap-3 sm:grid-cols-6">
          <Field label="Test" htmlFor="test" className="sm:col-span-1">
            <Select id="test" name="test">
              <option value="lsat">LSAT</option>
              <option value="gre">GRE</option>
            </Select>
          </Field>
          <Field label="LSAT" htmlFor="lsatScore" className="sm:col-span-1">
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
          <div className="flex items-center justify-between gap-3 sm:col-span-6">
            <Checkbox name="isPlanned" label="This is a planned test (no score yet)" />
            <SubmitButton variant="secondary">Add score</SubmitButton>
          </div>
        </form>
      </Card>

      <form action={onSave} className="space-y-6">
        <Card>
          <CardHeader title="Background" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="fullName">
              <Input
                id="fullName"
                name="fullName"
                defaultValue={profile?.fullName ?? user.name}
                maxLength={120}
                autoComplete="name"
              />
            </Field>
            <Field label="Undergraduate graduation year" htmlFor="graduationYear">
              <Input
                id="graduationYear"
                name="graduationYear"
                type="number"
                min={1950}
                max={2100}
                defaultValue={profile?.graduationYear ?? ""}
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
            <Field label="Major" htmlFor="undergraduateMajor">
              <Input
                id="undergraduateMajor"
                name="undergraduateMajor"
                defaultValue={profile?.undergraduateMajor ?? ""}
                maxLength={200}
              />
            </Field>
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
        </Card>
        <Card>
          <CardHeader title="Plans & preferences" />
          <div className="grid gap-4 sm:grid-cols-3">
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
            <Field label="Program preference" htmlFor="ftPtPreference">
              <Select
                id="ftPtPreference"
                name="ftPtPreference"
                defaultValue={profile?.ftPtPreference ?? ""}
              >
                <option value="">No preference set</option>
                <option value="full_time">Full-time</option>
                <option value="part_time">Part-time</option>
                <option value="either">Either</option>
              </Select>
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
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-medium">Preferred regions</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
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
            hint="Hold Ctrl/⌘ to select several."
            className="mt-5"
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
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-medium">Career interests</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {CAREER.map((c) => (
                <Checkbox
                  key={c}
                  name="careerInterests"
                  value={c}
                  label={c}
                  defaultChecked={has(profile?.careerInterests, c)}
                />
              ))}
            </div>
          </fieldset>
          <Field label="Notes" htmlFor="notes" className="mt-5">
            <Textarea
              id="notes"
              name="notes"
              defaultValue={profile?.notes ?? ""}
              maxLength={5000}
            />
          </Field>
        </Card>
        <SubmitButton>Save profile</SubmitButton>
      </form>
    </div>
  );
}
