import type { Metadata } from "next";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { AUDIENCES, RESOURCE_KINDS, labelOf } from "@/lib/advising/labels";
import { formatDayInZone } from "@/lib/advising/time";
import { deleteResource, saveResource } from "@/server/actions/advising";
import { getAdvisorResources, requireAdvisorPage, resourceFormInput } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { ResourceForm } from "@/components/advising/forms";
import { PortalHeader } from "@/components/advising/portal-header";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit } from "@/components/ui/submit";
import { WorkspaceSection } from "@/components/workspace/page-header";
import { RelatedResources } from "@/components/resources/related-resources";

export const metadata: Metadata = { title: "Resources" };
export const dynamic = "force-dynamic";

const PATH = "/advisor-portal/resources";

async function onSave(fd: FormData) {
  "use server";
  const res = await saveResource(resourceFormInput(fd));
  backWith(PATH, res, "Resource saved.");
}
async function onDelete(fd: FormData) {
  "use server";
  backWith(PATH, await deleteResource({ id: str(fd, "id") }), "Resource deleted.");
}

export default async function AdvisorResourcesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const { user } = await requireAdvisorPage(PATH);
  const resources = await getAdvisorResources(user.id);

  return (
    <div className="space-y-10">
      <PortalHeader
        title="Resources"
        description="Guides, worksheets and links for students. Unpublished resources are visible only to you."
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection id="list" title="Your resources">
        {resources.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {resources.map((r) => (
              <li key={r.id} className="py-4">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                    <strong className="font-semibold">{r.title}</strong>
                    <Badge>{labelOf(RESOURCE_KINDS, r.kind)}</Badge>
                    <Badge tone={r.published ? "success" : "neutral"}>
                      {r.published ? "Published" : "Not published"}
                    </Badge>
                    <span className="t-meta">
                      {labelOf(AUDIENCES, r.audience)} · updated{" "}
                      {formatDayInZone(r.updatedAt, DEFAULT_TIME_ZONE)}
                    </span>
                  </summary>
                  <div className="mt-4 space-y-4">
                    <ResourceForm action={onSave} resource={r} submitLabel="Save changes" />
                    <form action={onDelete}>
                      <input type="hidden" name="id" value={r.id} />
                      <ConfirmSubmit message="Delete this resource?">Delete resource</ConfirmSubmit>
                    </form>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No resources yet">Add one below.</EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection id="new" title="New resource">
        <ResourceForm action={onSave} submitLabel="Add resource" />
      </WorkspaceSection>

      <RelatedResources
        categories={["prelaw_advising", "law_school_admissions", "bar_admission"]}
        title="From the public Resource Library"
        limit={6}
        audience="advisors"
      />
    </div>
  );
}
