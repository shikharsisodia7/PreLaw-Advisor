import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { AUDIENCES, EVENT_KINDS, EVENT_STATUS, labelOf } from "@/lib/advising/labels";
import { formatInZone } from "@/lib/advising/time";
import { saveEvent } from "@/server/actions/advising";
import { eventFormInput, getAdvisorEvents, requireAdvisorPage } from "@/server/advising";
import { backWith } from "@/server/forms";
import { StatusBadge } from "@/components/advising/advising-ui";
import { EventForm } from "@/components/advising/forms";
import { PortalHeader } from "@/components/advising/portal-header";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Events" };
export const dynamic = "force-dynamic";

const PATH = "/advisor-portal/events";

async function onCreate(fd: FormData) {
  "use server";
  const res = await saveEvent(eventFormInput(fd));
  if (!res.ok) backWith(PATH, res);
  redirect(
    `${PATH}/${res.data.id}?ok=${encodeURIComponent("Draft saved. Publish it when it is ready.")}`,
  );
}

export default async function AdvisorEventsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { user } = await requireAdvisorPage(PATH);
  const events = await getAdvisorEvents(user.id);

  return (
    <div className="space-y-10">
      <PortalHeader
        title="Events"
        description="New events start as drafts. Publishing makes an event visible to its audience; a published event can be cancelled but not deleted."
        current={PATH}
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection id="list" title="Your events">
        {events.length ? (
          <DataTable caption="Your events" captionHidden>
            <thead>
              <tr>
                <Th>Event</Th>
                <Th>When</Th>
                <Th>Audience</Th>
                <Th>Status</Th>
                <Th className="text-right">Registered</Th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <Td>
                    <Link className="link font-semibold" href={`${PATH}/${e.id}`}>
                      {e.title}
                    </Link>
                    <div className="t-meta">{labelOf(EVENT_KINDS, e.kind)}</div>
                  </Td>
                  <Td className="whitespace-nowrap">{formatInZone(e.startsAt, e.timeZone)}</Td>
                  <Td>{labelOf(AUDIENCES, e.audience)}</Td>
                  <Td>
                    <StatusBadge map={EVENT_STATUS} value={e.status} />
                  </Td>
                  <TdNum>
                    {e.taken}
                    {e.capacity !== null ? ` of ${e.capacity}` : ""}
                  </TdNum>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <EmptyState title="No events yet">Create a draft below.</EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection id="new" title="New event">
        <EventForm action={onCreate} defaultTimeZone={DEFAULT_TIME_ZONE} submitLabel="Save draft" />
      </WorkspaceSection>
    </div>
  );
}
