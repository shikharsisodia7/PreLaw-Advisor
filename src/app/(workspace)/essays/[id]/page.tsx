import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  admissionsCycles,
  applications,
  essaySchoolLinks,
  essayVersionComments,
  essayVersions,
  lawSchools,
  userEssays,
} from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { requireUser } from "@/lib/session";
import { ESSAY_STATUSES, humanize, toneForStatus } from "@/lib/status";
import {
  deleteEssay,
  saveEssay,
  setEssayApplicationLink,
  setEssayCommentResolved,
} from "@/server/actions/workspace";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { backWith, bool, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { CompletionMark, Panel } from "@/components/ui/panel";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { EssayEditor } from "@/components/workspace/essay-editor";
import { EssayCommentList, type EssayComment } from "@/components/workspace/essay-comments";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { safeExternalUrl } from "@/components/data/source";
import { ESSAY_KIND_LABELS, ESSAY_KINDS } from "@/lib/essays";

export const metadata: Metadata = { title: "Essay" };
export const dynamic = "force-dynamic";

async function onResolveComment(fd: FormData) {
  "use server";
  const essayId = str(fd, "essayId");
  const resolved = str(fd, "resolved") === "1";
  const res = await setEssayCommentResolved({ id: str(fd, "id"), resolved });
  const path = z.string().uuid().safeParse(essayId).success ? `/essays/${essayId}` : "/essays";
  backWith(path, res, resolved ? "Comment resolved." : "Comment reopened.");
}

/** The student's Resolve / Reopen button for one advisor comment. */
function ResolveCommentForm({ c, essayId }: Readonly<{ c: EssayComment; essayId: string }>) {
  return (
    <form action={onResolveComment}>
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="essayId" value={essayId} />
      <input type="hidden" name="resolved" value={c.resolvedAt ? "0" : "1"} />
      <SubmitButton size="sm" variant="secondary" pendingText="Saving…">
        {c.resolvedAt ? "Reopen" : "Mark resolved"}
      </SubmitButton>
    </form>
  );
}

export default async function EssayPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const path = `/essays/${id}`;
  const user = await requireUser(path);
  const data = await withUserScope(user.id, async (tx) => {
    const essay = (await tx.select().from(userEssays).where(eq(userEssays.id, id)).limit(1))[0];
    if (!essay) return null;
    const [versions, links, apps, comments] = await Promise.all([
      tx
        .select()
        .from(essayVersions)
        .where(eq(essayVersions.essayId, id))
        .orderBy(desc(essayVersions.versionNumber)),
      tx.select().from(essaySchoolLinks).where(eq(essaySchoolLinks.essayId, id)),
      tx
        .select({ id: applications.id, school: lawSchools.name, cycle: admissionsCycles.label })
        .from(applications)
        .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
        .innerJoin(admissionsCycles, eq(admissionsCycles.id, applications.cycleId))
        .orderBy(asc(lawSchools.name)),
      // Every advisor comment on this essay, including ones from advisors the student no
      // longer shares with: the comments stay with the student.
      tx
        .select({
          id: essayVersionComments.id,
          body: essayVersionComments.body,
          authorName: essayVersionComments.authorName,
          createdAt: essayVersionComments.createdAt,
          resolvedAt: essayVersionComments.resolvedAt,
          versionNumber: essayVersions.versionNumber,
        })
        .from(essayVersionComments)
        .innerJoin(essayVersions, eq(essayVersions.id, essayVersionComments.essayVersionId))
        .where(eq(essayVersionComments.essayId, id))
        .orderBy(desc(essayVersionComments.createdAt)),
    ]);
    return { essay, versions, links, apps, comments };
  });
  if (!data) notFound();
  const { essay } = data;
  const linked = new Set(data.links.map((l) => l.applicationId));

  async function onMeta(fd: FormData) {
    "use server";
    const res = await saveEssay({
      id,
      title: str(fd, "title"),
      kind: str(fd, "kind") as (typeof ESSAY_KINDS)[number],
      customKind: str(fd, "customKind"),
      isMaster: bool(fd, "isMaster"),
      promptText: str(fd, "promptText"),
      sourceUrl: str(fd, "sourceUrl"),
      wordLimit: str(fd, "wordLimit"),
      pageLimit: str(fd, "pageLimit"),
      characterLimit: str(fd, "characterLimit"),
      status: str(fd, "status") as (typeof ESSAY_STATUSES)[number],
    });
    backWith(path, res, "Essay details saved.");
  }
  async function onLink(fd: FormData) {
    "use server";
    backWith(
      path,
      await setEssayApplicationLink({
        essayId: id,
        applicationId: str(fd, "applicationId"),
        link: str(fd, "link") === "1",
      }),
      "Applications updated.",
    );
  }
  async function onDelete() {
    "use server";
    const res = await deleteEssay(id);
    if (res.ok) redirect("/essays?ok=Essay%20deleted.");
    backWith(path, res);
  }

  const src = safeExternalUrl(essay.sourceUrl);
  const kindLabel =
    essay.kind === "other" && essay.customKind
      ? essay.customKind
      : (ESSAY_KIND_LABELS[essay.kind] ?? "Essay");
  const applicationsWord = linked.size === 1 ? "application" : "applications";
  const openComments = data.comments.filter((c) => !c.resolvedAt).length;
  return (
    <div className="space-y-7">
      <div>
        <nav aria-label="Breadcrumb" className="text-fg-muted mb-3 text-sm">
          <Link href="/essays" className="hover:text-primary hover:underline">
            Essays &amp; statements
          </Link>
          <span aria-hidden> / </span>
          <span className="text-fg">{essay.title}</span>
        </nav>
        <WorkspaceHeader
          section={essay.isMaster ? `Master · ${kindLabel}` : kindLabel}
          title={essay.title}
          actions={
            data.versions.length ? (
              <ButtonLink href={`/essays/${essay.id}/print`} variant="secondary">
                Print or export
              </ButtonLink>
            ) : null
          }
          description={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Badge tone={toneForStatus(essay.status)}>{humanize(essay.status)}</Badge>
              <span>
                {linked.size
                  ? `Assigned to ${linked.size} ${applicationsWord}`
                  : "Not assigned to an application yet"}
              </span>
            </span>
          }
        />
      </div>
      <FlashMessage sp={sp} />
      {essay.promptText ? (
        <section
          aria-labelledby="prompt-h"
          className="border-primary bg-surface-muted rounded-r-lg border-l-4 px-5 py-4"
        >
          <h2 id="prompt-h" className="t-eyebrow text-fg-muted text-[0.6875rem]">
            Prompt
          </h2>
          <p className="mt-2 text-[0.9375rem] whitespace-pre-line">{essay.promptText}</p>
          {src ? (
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="link mt-2 inline-block text-sm"
            >
              Official prompt source
            </a>
          ) : null}
        </section>
      ) : null}
      <EssayEditor
        essayId={essay.id}
        initial={data.versions[0]?.content ?? ""}
        wordLimit={essay.wordLimit}
        characterLimit={essay.characterLimit}
        pageLimit={essay.pageLimit}
        versions={data.versions.map((v) => ({
          n: v.versionNumber,
          at: v.createdAt.toISOString(),
          words: v.wordCount,
          note: v.note,
          content: v.content,
        }))}
      />
      {data.comments.length ? (
        <Panel
          id="comments"
          title="Advisor comments"
          description={`${openComments} open of ${data.comments.length}. Each comment names the version it was made on. Comments stay here even if you stop sharing this essay.`}
        >
          <EssayCommentList
            comments={data.comments}
            latestVersion={data.versions[0]?.versionNumber ?? null}
            tz={DEFAULT_TIME_ZONE}
            renderActions={(c) => <ResolveCommentForm c={c} essayId={essay.id} />}
          />
        </Panel>
      ) : null}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel
          id="assign"
          title="School assignments"
          description="Assigning reuses this essay without copying its text."
          flush
        >
          {data.apps.length ? (
            <ul className="divide-border divide-y text-[0.9375rem]">
              {data.apps.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-5 py-2.5 sm:px-6">
                  <CompletionMark state={linked.has(a.id) ? "complete" : "empty"} />
                  <span className="min-w-0 flex-1">
                    <Link
                      href={`/applications/${a.id}`}
                      className="hover:text-primary font-semibold"
                    >
                      {a.school}
                    </Link>
                    <span className="t-meta block">
                      {a.cycle.replace("-", "–")} ·{" "}
                      {linked.has(a.id) ? "Uses this essay" : "Not using this essay"}
                    </span>
                  </span>
                  <form action={onLink}>
                    <input type="hidden" name="applicationId" value={a.id} />
                    <input type="hidden" name="link" value={linked.has(a.id) ? "0" : "1"} />
                    <SubmitButton
                      size="sm"
                      variant={linked.has(a.id) ? "ghost" : "secondary"}
                      pendingText="…"
                    >
                      {linked.has(a.id) ? "Unlink" : "Use"}
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted px-5 py-4 text-[0.9375rem] sm:px-6">
              Start an application from a school page, then come back to assign this essay to it.
            </p>
          )}
        </Panel>
        <Panel id="details" title="Essay details" description="Type, status, limits and prompt.">
          <form action={onMeta} className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
            <Field label="Title" htmlFor="title" className="sm:col-span-2" required>
              <Input id="title" name="title" defaultValue={essay.title} required maxLength={200} />
            </Field>
            <Field label="Type" htmlFor="kind">
              <Select id="kind" name="kind" defaultValue={essay.kind}>
                {ESSAY_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {ESSAY_KIND_LABELS[k]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Custom type label" htmlFor="customKind">
              <Input
                id="customKind"
                name="customKind"
                defaultValue={essay.customKind ?? ""}
                maxLength={80}
              />
            </Field>
            <Field label="Status" htmlFor="status">
              <Select id="status" name="status" defaultValue={essay.status}>
                {ESSAY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Word limit" htmlFor="wordLimit">
              <Input
                id="wordLimit"
                name="wordLimit"
                type="number"
                min={1}
                defaultValue={essay.wordLimit ?? ""}
              />
            </Field>
            <Field label="Page limit" htmlFor="pageLimit">
              <Input
                id="pageLimit"
                name="pageLimit"
                type="number"
                min={0.5}
                step={0.5}
                defaultValue={essay.pageLimit ?? ""}
              />
            </Field>
            <Field label="Character limit" htmlFor="characterLimit">
              <Input
                id="characterLimit"
                name="characterLimit"
                type="number"
                min={1}
                defaultValue={essay.characterLimit ?? ""}
              />
            </Field>
            <Field label="Prompt" htmlFor="promptText" className="sm:col-span-2">
              <Textarea
                id="promptText"
                name="promptText"
                defaultValue={essay.promptText ?? ""}
                maxLength={10000}
              />
            </Field>
            <Field label="Prompt source URL" htmlFor="sourceUrl" className="sm:col-span-2">
              <Input
                id="sourceUrl"
                name="sourceUrl"
                type="url"
                defaultValue={essay.sourceUrl ?? ""}
              />
            </Field>
            <Checkbox
              name="isMaster"
              label="Master version"
              defaultChecked={essay.isMaster}
              className="sm:col-span-2"
            />
            <div className="border-border border-t pt-4 sm:col-span-2">
              <SubmitButton variant="secondary">Save details</SubmitButton>
            </div>
          </form>
        </Panel>
      </div>
      <section
        aria-labelledby="delete-h"
        className="border-danger/30 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-5 py-4"
      >
        <div>
          <h2 id="delete-h" className="font-bold">
            Delete this essay
          </h2>
          <p className="t-meta mt-0.5">
            Removes the essay, every saved version, the advisor comments on them and its school
            assignments. This cannot be undone.
          </p>
        </div>
        <form action={onDelete}>
          <ConfirmSubmit message="Delete this essay and all its versions?">
            Delete essay
          </ConfirmSubmit>
        </form>
      </section>
    </div>
  );
}
