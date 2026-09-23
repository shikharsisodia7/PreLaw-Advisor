import type { Metadata } from "next";
import { asc, desc, eq } from "drizzle-orm";
import { admissionsCycles, applications, lawSchools, userDocuments } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { requireUser } from "@/lib/session";
import { humanize } from "@/lib/status";
import { ALLOWED_TYPES, MAX_DOCUMENT_BYTES } from "@/lib/storage";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { DocumentUploader, DeleteDocumentButton } from "@/components/workspace/document-uploader";

export const metadata: Metadata = { title: "Documents" };
export const dynamic = "force-dynamic";

function size(n: number) {
  return n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default async function DocumentsPage() {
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
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Documents</h1>
        <p className="text-fg-muted mt-1 text-sm">
          Private storage for your planning copies — résumé, statements, unofficial transcripts,
          award and decision letters. Only you can open these files; download links expire after one
          minute.
        </p>
      </header>
      <Card>
        <CardHeader
          title="Upload"
          description={`${types}. Up to ${Math.floor(MAX_DOCUMENT_BYTES / 1024 / 1024)} MB.`}
        />
        <DocumentUploader
          applications={apps.map((a) => ({ id: a.id, label: `${a.school} (${a.cycle})` }))}
        />
      </Card>
      {docs.length ? (
        <div className="border-border bg-surface overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">Your documents</caption>
            <thead className="bg-surface-muted text-fg-muted text-left text-xs">
              <tr>
                <th scope="col" className="px-4 py-2.5">
                  Document
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Type
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Application
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Size
                </th>
                <th scope="col" className="px-4 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {docs.map(({ d, school }) => (
                <tr key={d.id}>
                  <td className="px-4 py-2.5">
                    <a
                      href={`/api/documents/${d.id}/download`}
                      className="text-primary font-medium hover:underline"
                    >
                      {d.title}
                    </a>
                    <div className="text-fg-muted text-xs">
                      {d.originalFileName} · {new Date(d.createdAt).toLocaleDateString("en-US")}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">{humanize(d.kind)}</td>
                  <td className="text-fg-muted px-3 py-2.5">{school ?? "—"}</td>
                  <td className="num text-fg-muted px-3 py-2.5">{size(d.byteSize)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <DeleteDocumentButton id={d.id} title={d.title} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No documents yet">
          Upload your résumé or a draft statement to keep everything in one place.
        </EmptyState>
      )}
    </div>
  );
}
