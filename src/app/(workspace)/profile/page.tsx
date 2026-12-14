import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, eq, sql } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import {
  admissionsCycles,
  applicantInstitutions,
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
import { isAdmissionsTest, testLabel } from "@/lib/lsat/official";
import { JD_NEXT_SCALE, JD_NEXT_SCALE_TEXT } from "@/lib/lsat/jd-next";
import { REGIONS, STATES } from "@/lib/geo";
import { requireUser } from "@/lib/session";
import { CAREER_SETTINGS, FORMAT_PREFERENCES } from "@/lib/taxonomy/career-settings";
import type { MajorKind } from "@/lib/taxonomy/profile";
import { addTestScore, deleteTestScore, saveProfile } from "@/server/actions/workspace";
import {
  addInstitution,
  deleteInstitution,
  setTranscriptStatus,
  updateInstitution,
} from "@/server/actions/institutions";
import { TRANSCRIPT_LABELS, TRANSCRIPT_STATUSES } from "@/lib/status";
import { monthYear } from "@/lib/activities/categories";
import { backWith, bool, list, str } from "@/server/forms";
import { groupAreas, listAreas } from "@/server/taxonomy";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";
import { CompletionMark, ProgressBar, type Completion } from "@/components/ui/panel";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { MajorCombobox } from "@/components/workspace/major-combobox";

export const metadata: Metadata = { title: "Applicant profile" };
export const dynamic = "force-dynamic";

const MAJOR_FIELDS: { name: string; kind: MajorKind; position: number; label: string }[] = [
  { name: "majorPrimary", kind: "primary_major", position: 0, label: "Primary major" },
  { name: "majorAdditional", kind: "additional_major", position: 0, label: "Additional major" },
  { name: "minor1", kind: "minor", position: 0, label: "Minor" },
  { name: "minor2", kind: "minor", position: 1, label: "Second minor" },
];

/** One portal section of the profile: a bordered panel with a completion mark and a header. */
function Section({
  id,
  title,
  description,
  state,
  children,
}: Readonly<{
  id: string;
  title: string;
  description?: React.ReactNode;
  state?: Completion;
  children: React.ReactNode;
}>) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-h`}
      className="border-border bg-surface scroll-mt-44 rounded-lg border"
    >
      <div className="border-border flex items-start gap-3 border-b px-5 py-4 sm:px-6">
        {state ? <CompletionMark state={state} className="mt-0.5" /> : null}
        <div className="min-w-0">
          <h2 id={`${id}-h`} className="text-[1.125rem] leading-snug font-bold">
            {title}
          </h2>
          {description ? (
            <div className="text-fg-muted mt-1 max-w-3xl text-sm">{description}</div>
          ) : null}
        </div>
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

type Profile = typeof applicantProfiles.$inferSelect;
type TestScore = typeof applicantTestScores.$inferSelect;
type SectionSummary = { id: string; label: string; state: Completion; detail: string };

function completionState(all: boolean, any: boolean): Completion {
  if (all) return "complete";
  return any ? "started" : "empty";
}

function profileSections(
  profile: Profile | null,
  scores: TestScore[],
  officialScores: TestScore[],
  majorCount: number,
  interestCount: number,
): SectionSummary[] {
  // Completion is counted only from what the student entered.
  const gpa = profile?.casGpa ?? profile?.selfReportedGpa ?? null;
  const entryNoun = officialScores.length === 1 ? "entry" : "entries";
  const areaNoun = interestCount === 1 ? "area" : "areas";
  return [
    {
      id: "personal",
      label: "Personal information",
      state: completionState(
        !!profile?.fullName && !!profile?.cycleId && !!profile?.desiredStartYear,
        !!profile?.fullName || !!profile?.desiredStartYear,
      ),
      detail: profile?.desiredStartYear
        ? `Starting fall ${profile.desiredStartYear}`
        : "Name, cycle and start year",
    },
    {
      id: "academic",
      label: "Academic record",
      state: completionState(
        !!profile?.undergraduateInstitution && gpa !== null && !!profile?.graduationYear,
        !!profile?.undergraduateInstitution ||
          gpa !== null ||
          !!profile?.graduationYear ||
          majorCount > 0,
      ),
      detail: gpa !== null ? `GPA ${gpa}` : "School, field of study, graduation year, GPA",
    },
    {
      id: "testing",
      label: "Test scores",
      state: completionState(
        officialScores.some((s) => s.attemptStatus === "completed" && !s.isPlanned),
        scores.length > 0,
      ),
      detail: officialScores.length
        ? `${officialScores.length} official ${entryNoun}`
        : "LSAT, GRE or JD-Next, completed or planned",
    },
    {
      id: "prefs",
      label: "School preferences",
      state: completionState(
        !!profile?.formatPreferences?.length &&
          (!!profile?.preferredRegions?.length || !!profile?.preferredStates?.length),
        !!profile?.formatPreferences?.length ||
          !!profile?.preferredRegions?.length ||
          !!profile?.preferredStates?.length ||
          profile?.annualBudget != null,
      ),
      detail: "Format, regions, states and budget",
    },
    {
      id: "areas",
      label: "Areas of legal interest",
      state: interestCount ? "complete" : "empty",
      detail: interestCount ? `${interestCount} ${areaNoun} chosen` : "Optional; none chosen",
    },
    {
      id: "settings",
      label: "Career setting interests",
      state: profile?.careerSettings?.length ? "complete" : "empty",
      detail: profile?.careerSettings?.length
        ? `${profile.careerSettings.length} chosen`
        : "Optional; none chosen",
    },
  ];
}

/** The score shown for one official entry in the test-score list. */
function scoreText(s: TestScore) {
  if (s.isPlanned || s.attemptStatus === "scheduled") return "planned";
  if (s.test === "lsat" && s.attemptStatus !== "completed") {
    return s.attemptStatus === "cancelled" ? "score cancelled" : s.attemptStatus;
  }
  if (s.test === "lsat") return s.lsatScore ?? "—";
  if (s.test === "jd_next") return s.jdNextScore ?? "—";
  const verbal = s.greVerbal ?? "—";
  const quant = s.greQuant ?? "—";
  const writing = s.greWriting ?? "—";
  return `V ${verbal} · Q ${quant} · AW ${writing}`;
}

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
    goals: str(fd, "goals"),
    notes: str(fd, "notes"),
  });
  backWith("/profile", res, "Profile saved.");
}

function scoreTest(v: string): "lsat" | "gre" | "jd_next" {
  if (v === "gre" || v === "jd_next") return v;
  return "lsat";
}

async function onAddScore(fd: FormData) {
  "use server";
  const res = await addTestScore({
    test: scoreTest(str(fd, "test")),
    lsatScore: str(fd, "lsatScore"),
    jdNextScore: str(fd, "jdNextScore"),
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

async function onAddInstitution(fd: FormData) {
  "use server";
  backWith(
    "/profile#institutions",
    await addInstitution({
      name: str(fd, "instName"),
      location: str(fd, "instLocation"),
      degree: str(fd, "instDegree"),
      startDate: str(fd, "instStart"),
      endDate: str(fd, "instEnd"),
      transcriptStatus: (str(fd, "instTranscript") ||
        "not_requested") as (typeof TRANSCRIPT_STATUSES)[number],
    }),
    "Institution added.",
  );
}

async function onUpdateInstitution(fd: FormData) {
  "use server";
  backWith(
    "/profile#institutions",
    await updateInstitution({
      id: str(fd, "id"),
      name: str(fd, "instName"),
      location: str(fd, "instLocation"),
      degree: str(fd, "instDegree"),
      startDate: str(fd, "instStart"),
      endDate: str(fd, "instEnd"),
      notes: str(fd, "instNotes"),
    }),
    "Institution updated.",
  );
}

async function onTranscript(fd: FormData) {
  "use server";
  backWith(
    "/profile#institutions",
    await setTranscriptStatus({
      id: str(fd, "id"),
      status: str(fd, "status") as (typeof TRANSCRIPT_STATUSES)[number],
    }),
    "Transcript status updated.",
  );
}

async function onDeleteInstitution(fd: FormData) {
  "use server";
  backWith("/profile#institutions", await deleteInstitution(str(fd, "id")), "Institution removed.");
}

type Institution = typeof applicantInstitutions.$inferSelect;

function institutionDates(i: Institution): string {
  const start = i.startDate ? monthYear(i.startDate) : "";
  const end = i.endDate ? monthYear(i.endDate) : "";
  if (start && end) return `${start} – ${end}`;
  return start || end || "Dates not entered";
}

/** The edit form for one listed institution; the transcript status keeps its own control. */
function EditInstitution({ i }: Readonly<{ i: Institution }>) {
  const f = (name: string) => `inst-${i.id}-${name}`;
  return (
    <details className="basis-full">
      <summary className="text-primary cursor-pointer text-sm font-semibold">
        Edit details<span className="sr-only"> for {i.name}</span>
      </summary>
      <form
        action={onUpdateInstitution}
        className="bg-surface-muted mt-3 grid gap-x-5 gap-y-4 rounded-md px-4 py-4 sm:grid-cols-2"
      >
        <input type="hidden" name="id" value={i.id} />
        <Field label="Institution" htmlFor={f("name")} required>
          <Input
            id={f("name")}
            name="instName"
            required
            maxLength={200}
            autoComplete="off"
            defaultValue={i.name}
          />
        </Field>
        <Field label="Location" htmlFor={f("location")}>
          <Input
            id={f("location")}
            name="instLocation"
            maxLength={200}
            defaultValue={i.location ?? ""}
          />
        </Field>
        <Field label="Degree or credit" htmlFor={f("degree")} hint="e.g. B.A., transfer credit">
          <Input id={f("degree")} name="instDegree" maxLength={200} defaultValue={i.degree ?? ""} />
        </Field>
        <Field label="Started" htmlFor={f("start")}>
          <Input id={f("start")} name="instStart" type="date" defaultValue={i.startDate ?? ""} />
        </Field>
        <Field label="Ended" htmlFor={f("end")} hint="Leave empty if you still attend">
          <Input id={f("end")} name="instEnd" type="date" defaultValue={i.endDate ?? ""} />
        </Field>
        <Field label="Notes" htmlFor={f("notes")} className="sm:col-span-2">
          <Textarea
            id={f("notes")}
            name="instNotes"
            maxLength={2000}
            rows={2}
            defaultValue={i.notes ?? ""}
          />
        </Field>
        <div className="sm:col-span-2">
          <SubmitButton variant="secondary">
            Save changes<span className="sr-only"> to {i.name}</span>
          </SubmitButton>
        </div>
      </form>
    </details>
  );
}

/** Every college attended, each with the transcript status the student records for LSAC CAS. */
function InstitutionsSection({ rows }: Readonly<{ rows: Institution[] }>) {
  return (
    <Section
      id="institutions"
      title="Colleges and universities attended"
      state={rows.length ? "complete" : "empty"}
      description="LSAC's Credential Assembly Service asks for a transcript from every institution where you earned credit, including transfer, summer and study-abroad credit. Track each one here; PreLaw Advisor cannot see your LSAC account, so update the status yourself. These save on their own."
    >
      {rows.length ? (
        <ul className="divide-border border-border mb-6 divide-y border-y">
          {rows.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold">{i.name}</p>
                <p className="t-meta">
                  {[i.degree, i.location, institutionDates(i)].filter(Boolean).join(" · ")}
                </p>
                {i.notes ? (
                  <p className="text-fg-muted mt-1 text-sm whitespace-pre-line">{i.notes}</p>
                ) : null}
              </div>
              <form action={onTranscript} className="flex items-center gap-2">
                <input type="hidden" name="id" value={i.id} />
                <label className="sr-only" htmlFor={`tr-${i.id}`}>
                  Transcript status for {i.name}
                </label>
                <Select
                  id={`tr-${i.id}`}
                  name="status"
                  defaultValue={i.transcriptStatus}
                  className="h-9 w-60 text-sm"
                >
                  {TRANSCRIPT_STATUSES.map((t) => (
                    <option key={t} value={t}>
                      {TRANSCRIPT_LABELS[t]}
                    </option>
                  ))}
                </Select>
                <SubmitButton variant="secondary" size="sm" pendingText="…">
                  Set<span className="sr-only"> transcript status for {i.name}</span>
                </SubmitButton>
              </form>
              <form action={onDeleteInstitution}>
                <input type="hidden" name="id" value={i.id} />
                <button
                  type="submit"
                  className="text-fg-muted hover:text-danger hover:bg-danger-soft rounded p-1.5"
                  aria-label={`Remove ${i.name}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </form>
              <EditInstitution i={i} />
            </li>
          ))}
        </ul>
      ) : null}
      <form action={onAddInstitution} className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <Field label="Institution" htmlFor="instName" required>
          <Input id="instName" name="instName" required maxLength={200} autoComplete="off" />
        </Field>
        <Field label="Location" htmlFor="instLocation">
          <Input id="instLocation" name="instLocation" maxLength={200} />
        </Field>
        <Field label="Degree or credit" htmlFor="instDegree" hint="e.g. B.A., transfer credit">
          <Input id="instDegree" name="instDegree" maxLength={200} />
        </Field>
        <Field label="Transcript" htmlFor="instTranscript">
          <Select id="instTranscript" name="instTranscript" defaultValue="not_requested">
            {TRANSCRIPT_STATUSES.map((t) => (
              <option key={t} value={t}>
                {TRANSCRIPT_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Started" htmlFor="instStart">
          <Input id="instStart" name="instStart" type="date" />
        </Field>
        <Field label="Ended" htmlFor="instEnd" hint="Leave empty if you still attend">
          <Input id="instEnd" name="instEnd" type="date" />
        </Field>
        <div className="sm:col-span-2">
          <SubmitButton variant="secondary">Add institution</SubmitButton>
        </div>
      </form>
    </Section>
  );
}

export default async function ProfilePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/profile");
  const [{ profile, scores, majors, interests, institutions }, areas] = await Promise.all([
    withUserScope(user.id, async (tx) => ({
      profile: (await tx.select().from(applicantProfiles).limit(1))[0] ?? null,
      institutions: await tx
        .select()
        .from(applicantInstitutions)
        .orderBy(
          sql`${applicantInstitutions.startDate} asc nulls last`,
          asc(applicantInstitutions.createdAt),
        ),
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

  // The MPRE shares the scores table but is a bar-admission exam, not an admissions test.
  const admissionsScores = scores.filter((s) => isAdmissionsTest(s.test));
  const mpreCount = scores.length - admissionsScores.length;
  const officialScores = admissionsScores.filter((s) => s.attemptKind === "official");
  const otherLsat = admissionsScores.length - officialScores.length;
  const has = (arr: string[] | undefined, v: string) => (arr ?? []).includes(v);
  const major = (kind: MajorKind, position: number) =>
    majors.find((m) => m.kind === kind && m.position === position);

  const sections = profileSections(
    profile,
    admissionsScores,
    officialScores,
    majors.length,
    interests.length,
  );
  const complete = sections.filter((x) => x.state === "complete").length;

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="Preparation"
        title="Applicant profile"
        description="Your academic record and plans, private to you. Scores and GPA are used only to show where your numbers fall beside each school's published percentiles. Every field is optional; fill in what you know."
      />
      {sp.welcome ? (
        <output className="border-info/30 bg-info-soft text-fg block rounded-lg border px-5 py-4 text-[0.9375rem]">
          Welcome. Add your details to personalize school pages and your dashboard.
        </output>
      ) : null}
      <FlashMessage sp={sp} />

      <section
        aria-labelledby="overview-h"
        className="bg-band grid gap-5 rounded-lg px-5 py-4 sm:px-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start"
      >
        <div>
          <h2 id="overview-h" className="text-sm font-semibold">
            Profile sections
          </h2>
          <p className="mt-1 text-[0.9375rem]">
            <span className="num text-[1.75rem] leading-none font-bold">{complete}</span>
            <span className="text-fg-muted"> of {sections.length} complete</span>
          </p>
          <ProgressBar
            className="mt-3"
            value={(complete / sections.length) * 100}
            label="Profile sections complete"
            tone="success"
          />
        </div>
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {sections.map((x) => (
            <li key={x.id}>
              <a
                href={`#${x.id}`}
                className="group hover:bg-surface flex items-start gap-2.5 rounded-md px-2 py-1.5"
              >
                <CompletionMark state={x.state} className="mt-0.5" />
                <span className="min-w-0">
                  <span className="group-hover:text-primary block text-[0.9375rem] font-semibold">
                    {x.label}
                  </span>
                  <span className="t-meta block">{x.detail}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <form id="profile-form" action={onSave} className="space-y-6">
        <Section
          id="personal"
          title="Personal information"
          state={sections[0]!.state}
          description="The name you want shown in your workspace and the cycle you are applying in."
        >
          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="fullName" className="sm:col-span-2">
              <Input
                id="fullName"
                name="fullName"
                defaultValue={profile?.fullName ?? user.name}
                maxLength={120}
                autoComplete="name"
              />
            </Field>
            <Field
              label="Application cycle"
              htmlFor="cycle"
              required
              hint="The admission cycle you will apply in."
            >
              <Select id="cycle" name="cycle" defaultValue={cycleLabel ?? cur.label} required>
                {cycleOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Desired start year"
              htmlFor="desiredStartYear"
              hint="The fall you hope to begin law school."
            >
              <Input
                id="desiredStartYear"
                name="desiredStartYear"
                type="number"
                min={2000}
                max={2100}
                defaultValue={profile?.desiredStartYear ?? ""}
              />
            </Field>
          </div>
        </Section>

        <Section
          id="academic"
          title="Academic record"
          state={sections[1]!.state}
          description={
            <>
              Law schools do not require a specific undergraduate major. Choose the field that best
              matches your actual degree. Your major is a record of what you studied; it is not used
              to assess or predict anything.{" "}
              <Link href="/undergraduate-majors" className="link">
                About undergraduate majors
              </Link>
            </>
          }
        >
          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            <Field
              label="Undergraduate institution"
              htmlFor="undergraduateInstitution"
              hint="Where you earn your bachelor's degree. List every school you attended under Colleges and universities attended."
            >
              <Input
                id="undergraduateInstitution"
                name="undergraduateInstitution"
                defaultValue={profile?.undergraduateInstitution ?? ""}
                maxLength={200}
                autoComplete="organization"
              />
            </Field>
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
          </div>
          <fieldset className="border-border mt-6 border-t pt-5">
            <legend className="t-eyebrow text-fg-muted float-left mb-3 w-full text-[0.6875rem]">
              Field of study
            </legend>
            <div className="clear-left grid gap-x-5 gap-y-4 sm:grid-cols-2">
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
            </div>
          </fieldset>
          <fieldset className="border-border mt-6 border-t pt-5">
            <legend className="t-eyebrow text-fg-muted float-left mb-3 w-full text-[0.6875rem]">
              Grade point average
            </legend>
            <div className="clear-left grid gap-x-5 gap-y-4 sm:grid-cols-2">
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
              <Field
                label="Self-reported GPA"
                htmlFor="selfReportedGpa"
                hint="From your transcript, on a 4.0 or 4.33 scale."
              >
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
          </fieldset>
        </Section>

        {/*
          Test scores are saved by their own form ("score-form", rendered after this one). Their
          controls sit here for reading order and join that form through the `form` attribute, so
          pressing Enter in a profile field never adds or removes a score.
        */}
        <Section
          id="testing"
          title="Test scores"
          state={sections[2]!.state}
          description={
            <>
              Your highest official, completed LSAT is used for school comparisons; practice scores
              never are. GRE and JD-Next scores are each kept on their own scale and never converted
              to LSAT equivalents. Scores are saved as soon as you add them.{" "}
              <Link href="/lsat" className="link">
                Open the LSAT Center
              </Link>{" "}
              for practice tests, analytics and a study plan.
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
          {mpreCount ? (
            <p className="text-fg-muted mb-3 text-sm">
              {mpreCount} MPRE {mpreCount === 1 ? "attempt is" : "attempts are"} kept in{" "}
              <Link href="/bar-planning" className="link">
                Bar planning
              </Link>
              . The MPRE is part of bar admission, not a law school admissions test.
            </p>
          ) : null}
          {officialScores.length ? (
            <ul className="divide-border border-border mb-5 divide-y rounded-lg border">
              {officialScores.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                >
                  <span>
                    <strong className="font-semibold">{testLabel(s.test)}</strong>{" "}
                    <span className="num">{scoreText(s)}</span>
                    {s.testDate ? (
                      <span className="text-fg-muted">
                        {" "}
                        · {formatDateOnly(s.testDate, { short: true })}
                      </span>
                    ) : null}
                  </span>
                  <button
                    type="submit"
                    form={`del-score-${s.id}`}
                    formNoValidate
                    className="text-fg-muted hover:text-danger hover:bg-danger-soft rounded p-1.5"
                    aria-label={`Remove ${testLabel(s.test)} score`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted mb-5 text-sm">No official scores or planned tests yet.</p>
          )}
          <div className="bg-surface-muted border-border rounded-lg border p-4">
            <p className="mb-3 text-sm font-semibold">Add a score or planned test</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Test" htmlFor="test">
                <Select id="test" name="test" form="score-form">
                  <option value="lsat">LSAT</option>
                  <option value="gre">GRE</option>
                  <option value="jd_next">JD-Next</option>
                </Select>
              </Field>
              <Field label="LSAT" htmlFor="lsatScore">
                <Input
                  id="lsatScore"
                  name="lsatScore"
                  type="number"
                  min={120}
                  max={180}
                  form="score-form"
                />
              </Field>
              <Field label="GRE V" htmlFor="greVerbal">
                <Input
                  id="greVerbal"
                  name="greVerbal"
                  type="number"
                  min={130}
                  max={170}
                  form="score-form"
                />
              </Field>
              <Field label="GRE Q" htmlFor="greQuant">
                <Input
                  id="greQuant"
                  name="greQuant"
                  type="number"
                  min={130}
                  max={170}
                  form="score-form"
                />
              </Field>
              <Field label="GRE AW" htmlFor="greWriting">
                <Input
                  id="greWriting"
                  name="greWriting"
                  type="number"
                  min={0}
                  max={6}
                  step={0.5}
                  form="score-form"
                />
              </Field>
              <Field label="JD-Next" htmlFor="jdNextScore" hint={JD_NEXT_SCALE_TEXT}>
                <Input
                  id="jdNextScore"
                  name="jdNextScore"
                  type="number"
                  min={JD_NEXT_SCALE.min}
                  max={JD_NEXT_SCALE.max}
                  step={JD_NEXT_SCALE.step}
                  form="score-form"
                />
              </Field>
              <Field label="Test date" htmlFor="testDate">
                <Input id="testDate" name="testDate" type="date" form="score-form" />
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <Checkbox
                name="isPlanned"
                form="score-form"
                label="This is a planned test (no score yet)"
              />
              <Button type="submit" form="score-form" variant="secondary" size="sm">
                Add score
              </Button>
            </div>
          </div>
        </Section>

        <Section
          id="prefs"
          title="School preferences"
          state={sections[3]!.state}
          description="Used to filter and describe schools for you. Nothing here is shared with a school."
        >
          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            <Field
              label="Estimated annual budget ($)"
              htmlFor="annualBudget"
              hint="Tuition and living costs you expect to manage per year."
            >
              <Input
                id="annualBudget"
                name="annualBudget"
                type="number"
                min={0}
                step={1000}
                defaultValue={profile?.annualBudget ?? ""}
              />
            </Field>
            <Field
              label="Preferred states"
              htmlFor="preferredStates"
              hint="Hold Ctrl or ⌘ to select several."
              className="sm:row-span-2"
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
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Program format</legend>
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
          </div>
          <fieldset className="border-border mt-5 border-t pt-5">
            <legend className="float-left mb-2 w-full text-sm font-semibold">
              Preferred regions
            </legend>
            <div className="clear-left flex flex-wrap gap-x-6 gap-y-2">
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
        </Section>

        <Section
          id="areas"
          title="Areas of legal interest"
          state={sections[4]!.state}
          description={
            <>
              What kind of legal work interests you. Choose up to twelve, or none. Most students
              change their minds in law school, and schools do not ask you to commit.{" "}
              <Link href="/areas-of-law" className="link">
                Read about each area
              </Link>
            </>
          }
        >
          {chosenAreas.length ? (
            <p className="mb-4 text-sm">
              <span className="text-fg-muted">Selected: </span>
              {chosenAreas.map((a) => a.name).join(" · ")}
            </p>
          ) : null}
          <div className="border-border relative max-h-[26rem] overflow-y-auto rounded-lg border px-4">
            {groups.map((g) => (
              <fieldset key={g.slug} className="border-border border-b py-3 last:border-b-0">
                <legend className="sr-only">{g.name}</legend>
                <Checkbox
                  name="practiceAreas"
                  value={g.slug}
                  label={<span className="font-semibold">{g.name}</span>}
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
          state={sections[5]!.state}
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

        <Section
          id="goals-notes"
          title="Goals and notes"
          description="Private to you. Neither field is shared with an advisor or sent to the AI advisor."
        >
          <div className="space-y-5">
            <Field
              label="Your goals"
              htmlFor="goals"
              hint="What you want from law school and your career, in your own words. Up to 2,000 characters."
            >
              <Textarea
                id="goals"
                name="goals"
                defaultValue={profile?.goals ?? ""}
                maxLength={2000}
                className="min-h-24"
              />
            </Field>
            <Field label="Private notes" htmlFor="notes">
              <Textarea
                id="notes"
                name="notes"
                defaultValue={profile?.notes ?? ""}
                maxLength={5000}
                className="min-h-32"
              />
            </Field>
          </div>
        </Section>

        <div className="border-border bg-surface sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 sm:-mx-7 sm:px-7 lg:-mx-9 lg:px-9">
          <p className="t-meta hidden sm:block">
            Saves every section except test scores, which save as you add them.
          </p>
          <SubmitButton size="lg">Save profile</SubmitButton>
        </div>
      </form>

      <InstitutionsSection rows={institutions} />

      {/* Score forms: their controls live in the Test scores section above (see `form=`). */}
      <form id="score-form" action={onAddScore} hidden />
      {officialScores.map((s) => (
        <form key={s.id} id={`del-score-${s.id}`} action={onDeleteScore} hidden>
          <input type="hidden" name="id" value={s.id} />
        </form>
      ))}
    </div>
  );
}
