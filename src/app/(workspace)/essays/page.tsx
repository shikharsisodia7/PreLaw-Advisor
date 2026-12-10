import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq, inArray } from "drizzle-orm";
import { applications, essaySchoolLinks, essayVersions, lawSchools, userEssays } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { ESSAY_STATUSES, humanize, toneForStatus } from "@/lib/status";
import { saveEssay } from "@/server/actions/workspace";
import { backWith, bool, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { StatGrid } from "@/components/workspace/filter-tabs";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { ESSAY_KIND_LABELS, ESSAY_KINDS } from "@/lib/essays";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Essays" };
export const dynamic = "force-dynamic";

const savedOn = (d: Date) =>
  d.toLocaleDateString("en-US", { dateStyle: "medium", timeZone: DEFAULT_TIME_ZONE });

/** The essay's length limit in words, pages or characters, whichever was set first. */
function limitLabel(
  e: Readonly<{
    wordLimit: number | null;
    pageLimit: number | null;
    characterLimit: number | null;
  }>,
): string {
  if (e.wordLimit) return `of ${e.wordLimit.toLocaleString()} limit`;
  if (e.pageLimit) return `${e.pageLimit}-page limit`;
  if (e.characterLimit) return `${e.characterLimit.toLocaleString()}-character limit`;
  return "No limit set";
}

export default async function EssaysPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/essays");
  const { essays, links, versions } = await withUserScope(user.id, async (tx) => {
    const essays = await tx
      .select()
      .from(userEssays)
      .orderBy(desc(userEssays.isMaster), desc(userEssays.updatedAt));
    const ids = essays.map((e) => e.id);
    if (!ids.length) return { essays, links: [], versions: [] };
    const [links, versions] = await Promise.all([
      tx
        .select({ e: essaySchoolLinks.essayId, school: lawSchools.name })
        .from(essaySchoolLinks)
        .innerJoin(applications, eq(applications.id, essaySchoolLinks.applicationId))
        .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
        .where(inArray(essaySchoolLinks.essayId, ids)),
      // Metadata only: the essay text itself is not needed for the list.
      tx
        .select({
          e: essayVersions.essayId,
          n: essayVersions.versionNumber,
          words: essayVersions.wordCount,
          at: essayVersions.createdAt,
        })
        .from(essayVersions)
        .where(inArray(essayVersions.essayId, ids))
        .orderBy(desc(essayVersions.versionNumber)),
    ]);
    return { essays, links, versions };
  });

  async function onCreate(fd: FormData) {
    "use server";
    const res = await saveEssay({
      title: str(fd, "title"),
      kind: str(fd, "kind") as (typeof ESSAY_KINDS)[number],
      isMaster: bool(fd, "isMaster"),
      promptText: str(fd, "promptText"),
      sourceUrl: str(fd, "sourceUrl"),
      wordLimit: str(fd, "wordLimit"),
      pageLimit: str(fd, "pageLimit"),
      characterLimit: str(fd, "characterLimit"),
    });
    if (res.ok) redirect(`/essays/${res.data.id}`);
    backWith("/essays", res);
  }

  const latest = new Map<string, (typeof versions)[number]>();
  const versionCount = new Map<string, number>();
  for (const v of versions) {
    if (!latest.has(v.e)) latest.set(v.e, v);
    versionCount.set(v.e, (versionCount.get(v.e) ?? 0) + 1);
  }
  const statusCount = (s: string) => essays.filter((e) => e.status === s).length;

  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="My Applications"
        title="Essays & statements"
        description="Draft once, reuse everywhere. Every save keeps a version you can return to. PreLaw Advisor never submits anything to a school."
      />
      <FlashMessage sp={sp} />

      {essays.length ? (
        <>
          <StatGrid
            items={ESSAY_STATUSES.map((s) => ({ label: humanize(s), value: statusCount(s) }))}
          />
          <section aria-labelledby="drafts-h" className="space-y-3">
            <h2 id="drafts-h" className="t-h3">
              Your drafts
            </h2>
            <DataTable caption="Your essays" captionHidden className="rounded-lg border">
              <thead>
                <tr>
                  <Th>Essay</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Words</Th>
                  <Th>Versions</Th>
                  <Th>Used for</Th>
                </tr>
              </thead>
              <tbody>
                {essays.map((e) => {
                  const v = latest.get(e.id);
                  const schools = links.filter((l) => l.e === e.id).map((l) => l.school);
                  const over = v && e.wordLimit !== null && v.words > e.wordLimit;
                  return (
                    <tr key={e.id} className="hover:bg-surface-muted">
                      <Td className="min-w-52">
                        <Link
                          href={`/essays/${e.id}`}
                          className="hover:text-primary font-semibold hover:underline"
                        >
                          {e.title}
                        </Link>
                        <span className="t-meta block">
                          {e.isMaster ? "Master · " : ""}
                          {e.kind === "other" && e.customKind
                            ? e.customKind
                            : ESSAY_KIND_LABELS[e.kind]}
                        </span>
                      </Td>
                      <Td>
                        <Badge tone={toneForStatus(e.status)}>{humanize(e.status)}</Badge>
                      </Td>
                      <TdNum className="whitespace-nowrap">
                        {v ? (
                          <span className={cn(over && "text-danger font-semibold")}>
                            {v.words.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-fg-muted">No text yet</span>
                        )}
                        <span className="t-meta block">{limitLabel(e)}</span>
                        {over ? <span className="sr-only"> (over the word limit)</span> : null}
                      </TdNum>
                      <Td className="whitespace-nowrap">
                        {v ? (
                          <>
                            <span className="num font-semibold">
                              {versionCount.get(e.id)}{" "}
                              {versionCount.get(e.id) === 1 ? "version" : "versions"}
                            </span>
                            <span className="t-meta block">Last saved {savedOn(v.at)}</span>
                          </>
                        ) : (
                          <span className="text-fg-muted">None saved</span>
                        )}
                      </Td>
                      <Td className="min-w-40">
                        {schools.length ? (
                          <span className="text-sm">{schools.join(", ")}</span>
                        ) : (
                          <span className="text-fg-muted">Not assigned</span>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
            <p className="t-meta">
              Word counts are from each essay&rsquo;s latest saved version. Assign an essay to a
              school from the essay&rsquo;s own page.
            </p>
          </section>
        </>
      ) : (
        <EmptyState title="No essays yet">
          Start with a master personal statement using the form below. You can then assign it to
          every application that asks for one, without copying its text.
        </EmptyState>
      )}

      <Panel
        id="new-essay"
        title="Start a new essay"
        description="Fields marked with an asterisk are required. You can change any of this later."
      >
        <form action={onCreate} className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <Field label="Title" htmlFor="title" required>
            <Input
              id="title"
              name="title"
              required
              maxLength={200}
              placeholder="Master personal statement"
            />
          </Field>
          <Field label="Type" htmlFor="kind">
            <Select id="kind" name="kind" defaultValue="personal_statement">
              {ESSAY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {ESSAY_KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Prompt"
            htmlFor="promptText"
            hint="Paste it from the school's official instructions."
            className="sm:col-span-2"
          >
            <Textarea id="promptText" name="promptText" maxLength={10000} />
          </Field>
          <Field label="Prompt source URL" htmlFor="sourceUrl" className="sm:col-span-2">
            <Input id="sourceUrl" name="sourceUrl" type="url" placeholder="https://" />
          </Field>
          <div className="grid gap-x-5 gap-y-4 sm:col-span-2 sm:grid-cols-3">
            <Field label="Word limit" htmlFor="wordLimit">
              <Input id="wordLimit" name="wordLimit" type="number" min={1} />
            </Field>
            <Field label="Page limit" htmlFor="pageLimit">
              <Input id="pageLimit" name="pageLimit" type="number" min={0.5} step={0.5} />
            </Field>
            <Field label="Character limit" htmlFor="characterLimit">
              <Input id="characterLimit" name="characterLimit" type="number" min={1} />
            </Field>
          </div>
          <Checkbox
            name="isMaster"
            label="This is a master version I'll adapt for several schools"
            className="sm:col-span-2"
          />
          <div className="border-border border-t pt-4 sm:col-span-2">
            <SubmitButton>Create essay</SubmitButton>
          </div>
        </form>
      </Panel>
    </div>
  );
}
