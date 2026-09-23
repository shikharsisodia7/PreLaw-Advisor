import type { Metadata } from "next";
import Link from "next/link";
import { desc, inArray } from "drizzle-orm";
import { essaySchoolLinks, userEssays } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { requireUser } from "@/lib/session";
import { humanize, toneForStatus } from "@/lib/status";
import { saveEssay } from "@/server/actions/workspace";
import { backWith, bool, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { redirect } from "next/navigation";
import { ESSAY_KIND_LABELS, ESSAY_KINDS } from "@/lib/essays";

export const metadata: Metadata = { title: "Essays" };
export const dynamic = "force-dynamic";

export default async function EssaysPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser("/essays");
  const { essays, links } = await withUserScope(user.id, async (tx) => {
    const essays = await tx
      .select()
      .from(userEssays)
      .orderBy(desc(userEssays.isMaster), desc(userEssays.updatedAt));
    const links = essays.length
      ? await tx
          .select({ e: essaySchoolLinks.essayId })
          .from(essaySchoolLinks)
          .where(
            inArray(
              essaySchoolLinks.essayId,
              essays.map((e) => e.id),
            ),
          )
      : [];
    return { essays, links };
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

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Essays</h1>
        <p className="text-fg-muted mt-1 text-sm">
          Draft once, reuse everywhere. Every save keeps a version. PreLaw Advisor never submits
          anything to a school.
        </p>
      </header>
      <FlashMessage sp={sp} />
      {essays.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {essays.map((e) => (
            <li key={e.id} className="border-border bg-surface rounded-xl border p-4">
              <div className="flex items-start justify-between gap-2">
                <Link
                  href={`/essays/${e.id}`}
                  className="hover:text-primary font-serif text-lg font-semibold hover:underline"
                >
                  {e.title}
                </Link>
                <Badge tone={toneForStatus(e.status)}>{humanize(e.status)}</Badge>
              </div>
              <p className="text-fg-muted mt-1 text-xs">
                {e.isMaster ? "Master · " : ""}
                {e.kind === "other" && e.customKind ? e.customKind : ESSAY_KIND_LABELS[e.kind]}
                {" · "}used for {links.filter((l) => l.e === e.id).length} application(s)
                {e.wordLimit ? ` · ${e.wordLimit}-word limit` : ""}
                {e.pageLimit ? ` · ${e.pageLimit}-page limit` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No essays yet">
          Start with a master personal statement — you can link it to every application that uses
          it.
        </EmptyState>
      )}
      <Card>
        <CardHeader title="New essay" />
        <form action={onCreate} className="grid gap-4 sm:grid-cols-2">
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
            label="Prompt (paste from the school's official instructions)"
            htmlFor="promptText"
            className="sm:col-span-2"
          >
            <Textarea id="promptText" name="promptText" maxLength={10000} />
          </Field>
          <Field label="Prompt source URL" htmlFor="sourceUrl" className="sm:col-span-2">
            <Input id="sourceUrl" name="sourceUrl" type="url" placeholder="https://" />
          </Field>
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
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
          <div className="sm:col-span-2">
            <SubmitButton>Create essay</SubmitButton>
          </div>
        </form>
      </Card>
    </div>
  );
}
