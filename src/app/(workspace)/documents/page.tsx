import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { admissionsCycles, applications, lawSchools, userDocuments } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { DOCUMENT_KIND_LABELS, DOCUMENT_KINDS, type DocumentKind } from "@/lib/documents";
import { humanize } from "@/lib/status";
import { ALLOWED_TYPES, MAX_DOCUMENT_BYTES } from "@/lib/storage";
import { updateDocument } from "@/server/actions/documents";
import { backWith, str } from "@/server/forms";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { SubmitButton } from "@/components/ui/submit";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { DocumentUploader, DeleteDocumentButton } from "@/components/workspace/document-uploader";
import { WorkspaceHeader } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Documents" };
export const dynamic = "force-dynamic";

function size(n: number) {
  return n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

async function onUpdate(fd: FormData) {
  "use server";
  backWith(
    "/documents",
    await updateDocument({
      id: str(fd, "id"),
      title: str(fd, "title"),
      kind: str(fd, "kind") as DocumentKind,
      applicationId: str(fd, "applicationId"),
    }),
    "Document updated.",
  );
}

export default async function DocumentsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<Record<string, string | undefined>> }>) {
  const sp = await searchParams;
  const user = await requireUser("/documents");
  const { docs, apps } = await withUserScope(user.id, async (tx) => ({
    docs: await tx
      .select({ d: userDocuments, school: lawSchools.name })
      .from(userDocuments)
      .leftJoin(applications, eq(applications.id, userDocuments.applicationId))
      .leftJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
      .orderBy(desc(userDocuments.createdAt)),
    apps: await tx
      .select({ id: applications.id, school: lawSchools.name, cycle: admissionsCycles.label })
      .from(applications)
      .innerJoin(lawSchools, eq(lawSchools.id, applications.lawSchoolId))
      .innerJoin(admissionsCycles, eq(admissionsCycles.id, applications.cycleId))
      .orderBy(asc(lawSchools.name)),
  }));
  const types = [...new Set(Object.values(ALLOWED_TYPES).map((t) => t.label))].join(", ");
  const totalBytes = docs.reduce((s, { d }) => s + d.byteSize, 0);
  const editing = sp.edit ? (docs.find(({ d }) => d.id === sp.edit)?.d ?? null) : null;
  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="My Applications"
        title="Documents"
        description="Private storage for your planning copies: résumé, statements, unofficial transcripts, award and decision letters. Only you can open these files, and download links expire after one minute."
      />
      <FlashMessage sp={sp} />

      {editing ? (
        <Panel
          id="edit"
          title={`Edit ${editing.title}`}
          description="Rename the document, change its type or link it to another application. The file itself does not change."
          className="ring-primary/30 ring-2"
        >
          <form action={onUpdate} className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            <input type="hidden" name="id" value={editing.id} />
            <Field label="Title" htmlFor="edit-title" required>
              <Input
                id="edit-title"
                name="title"
                defaultValue={editing.title}
                required
                maxLength={200}
              />
            </Field>
            <Field label="Type" htmlFor="edit-kind">
              <Select id="edit-kind" name="kind" defaultValue={editing.kind}>
                {DOCUMENT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {DOCUMENT_KIND_LABELS[k]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Application" htmlFor="edit-app" className="sm:col-span-2">
              <Select id="edit-app" name="applicationId" defaultValue={editing.applicationId ?? ""}>
                <option value="">General (not tied to an application)</option>
                {apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.school} ({a.cycle})
                  </option>
                ))}
              </Select>
            </Field>
            <div className="border-border flex items-center gap-4 border-t pt-4 sm:col-span-2">
              <SubmitButton>Save changes</SubmitButton>
              <Link href="/documents" className="link text-sm font-semibold">
                Cancel
              </Link>
            </div>
          </form>
        </Panel>
      ) : null}

      <section aria-labelledby="docs-h" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="docs-h" className="t-h3">
            Uploaded documents
          </h2>
          {docs.length ? (
            <p className="t-meta">
              {docs.length} {docs.length === 1 ? "file" : "files"} · {size(totalBytes)} in total
            </p>
          ) : null}
        </div>
        {docs.length ? (
          <DataTable caption="Your documents" captionHidden className="rounded-lg border">
            <thead>
              <tr>
                <Th>Document</Th>
                <Th>Type</Th>
                <Th>Application</Th>
                <Th>Uploaded</Th>
                <Th className="text-right">Size</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {docs.map(({ d, school }) => (
                <tr key={d.id} className="hover:bg-surface-muted">
                  <Td className="min-w-48">
                    <a
                      href={`/api/documents/${d.id}/download`}
                      className="text-primary font-semibold hover:underline"
                    >
                      {d.title}
                    </a>
                    <span className="t-meta block break-all">{d.originalFileName}</span>
                  </Td>
                  <Td>{humanize(d.kind)}</Td>
                  <Td>{school ?? <span className="text-fg-muted">General</span>}</Td>
                  <Td className="num whitespace-nowrap">
                    {new Date(d.createdAt).toLocaleDateString("en-US", {
                      dateStyle: "medium",
                      timeZone: DEFAULT_TIME_ZONE,
                    })}
                  </Td>
                  <TdNum className="text-fg-muted whitespace-nowrap">{size(d.byteSize)}</TdNum>
                  <Td className="text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/documents?edit=${d.id}#edit`}
                        className="text-primary rounded px-2 py-1 text-sm font-semibold hover:underline"
                      >
                        Edit<span className="sr-only"> {d.title}</span>
                      </Link>
                      <DeleteDocumentButton id={d.id} title={d.title} />
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <EmptyState title="No documents yet">
            Upload your résumé or a draft statement with the form below to keep everything in one
            place. You can link each file to the application it belongs to.
          </EmptyState>
        )}
      </section>

      <Panel
        id="upload"
        title="Upload a document"
        description={`Accepted: ${types}. Up to ${Math.floor(MAX_DOCUMENT_BYTES / 1024 / 1024)} MB per file. Fields marked with an asterisk are required.`}
      >
        <DocumentUploader
          applications={apps.map((a) => ({ id: a.id, label: `${a.school} (${a.cycle})` }))}
        />
      </Panel>
    </div>
  );
}
