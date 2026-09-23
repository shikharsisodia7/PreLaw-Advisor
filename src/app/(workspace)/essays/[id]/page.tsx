import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  admissionsCycles,
  applications,
  essaySchoolLinks,
  essayVersions,
  lawSchools,
  userEssays,
} from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { requireUser } from "@/lib/session";
import { ESSAY_STATUSES, humanize } from "@/lib/status";
import { deleteEssay, saveEssay, setEssayApplicationLink } from "@/server/actions/workspace";
import { backWith, bool, str } from "@/server/forms";
import { Card, CardHeader } from "@/components/ui/card";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { EssayEditor } from "@/components/workspace/essay-editor";
import { safeExternalUrl } from "@/components/data/source";
import { ESSAY_KIND_LABELS, ESSAY_KINDS } from "@/lib/essays";

export const metadata: Metadata = { title: "Essay" };
export const dynamic = "force-dynamic";

export default async function EssayPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const path = `/essays/${id}`;
  const user = await requireUser(path);
  const data = await withUserScope(user.id, async (tx) => {
    const essay = (await tx.select().from(userEssays).where(eq(userEssays.id, id)).limit(1))[0];
    if (!essay) return null;
    const [versions, links, apps] = await Promise.all([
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
    ]);
    return { essay, versions, links, apps };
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
  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-fg-muted text-sm">
        <Link href="/essays" className="hover:underline">
          Essays
        </Link>{" "}
        / <span className="text-fg">{essay.title}</span>
      </nav>
      <h1 className="text-3xl font-semibold">{essay.title}</h1>
      <FlashMessage sp={sp} />
      {essay.promptText ? (
        <Card>
          <h2 className="text-fg-muted text-sm font-semibold uppercase">Prompt</h2>
          <p className="mt-2 whitespace-pre-line">{essay.promptText}</p>
          {src ? (
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary mt-2 inline-block text-sm hover:underline"
            >
              Official prompt source
            </a>
          ) : null}
        </Card>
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
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Used for these applications"
            description="Linking reuses this essay without copying its text."
          />
          {data.apps.length ? (
            <ul className="divide-border divide-y text-sm">
              {data.apps.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {a.school} <span className="text-fg-muted">· {a.cycle}</span>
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
            <p className="text-fg-muted text-sm">
              Start an application from a school page to link this essay.
            </p>
          )}
        </Card>
        <Card>
          <CardHeader title="Details" />
          <form action={onMeta} className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" htmlFor="title" className="sm:col-span-2">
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
            <div className="flex justify-between sm:col-span-2">
              <SubmitButton variant="secondary">Save details</SubmitButton>
            </div>
          </form>
          <form action={onDelete} className="mt-4">
            <ConfirmSubmit message="Delete this essay and all its versions?">
              Delete essay
            </ConfirmSubmit>
          </form>
        </Card>
      </div>
    </div>
  );
}
