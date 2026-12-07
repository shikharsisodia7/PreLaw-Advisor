import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import {
  ADVISOR_INVITATION_STATUS,
  INVITATION_TTL_DAYS,
  LINK_SHOWN_ONCE,
  MAX_OPEN_INVITATIONS,
} from "@/lib/advising/invitations";
import { formatDayInZone } from "@/lib/advising/time";
import { withdrawInvitation } from "@/server/actions/advising";
import { getAdvisorInvitations, requireAdvisorPage } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { StatusBadge } from "@/components/advising/advising-ui";
import { InvitationForm } from "@/components/advising/invitation-form";
import { PortalHeader } from "@/components/advising/portal-header";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Invitations" };
export const dynamic = "force-dynamic";

const PATH = "/advisor-portal/invitations";

async function onWithdraw(fd: FormData) {
  "use server";
  const res = await withdrawInvitation({ invitationId: str(fd, "invitationId") });
  backWith(PATH, res, "Invitation withdrawn.");
}

export default async function AdvisorInvitationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { user } = await requireAdvisorPage(PATH);
  const invitations = await getAdvisorInvitations(user.id);
  const tz = DEFAULT_TIME_ZONE;
  const waiting = invitations.filter((i) => i.status === "waiting").length;

  return (
    <div className="space-y-10">
      <PortalHeader
        title="Invitations"
        description="Invite a student by email and send them the one-time link yourself. To protect privacy you are never told whether an account uses an address: an invitation shows as Waiting until the student accepts, whether or not anyone has opened it."
        current={PATH}
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection
        id="invite"
        title="Invite a student"
        description={`PreLaw Advisor does not send email. Creating an invitation gives you a link, shown once, to send to the student yourself. Invitations expire after ${INVITATION_TTL_DAYS} days, and you can have up to ${MAX_OPEN_INVITATIONS} open at once.`}
      >
        <InvitationForm />
      </WorkspaceSection>

      <WorkspaceSection
        id="sent"
        title="Your invitations"
        description={`${waiting} waiting. Accepting connects the student with you and shares nothing; they choose what to share afterwards. Each link is shown once at creation; to get a new one, withdraw the invitation and invite again.`}
      >
        {invitations.length ? (
          <DataTable caption="Invitations you have sent" captionHidden>
            <thead>
              <tr>
                <Th>Email you entered</Th>
                <Th>Status</Th>
                <Th>Sent</Th>
                <Th>Expires</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {invitations.map((i) => (
                <tr key={i.id}>
                  <Td>
                    <span className="break-all">{i.email}</span>
                    {i.message ? (
                      <div className="t-meta whitespace-pre-line">&ldquo;{i.message}&rdquo;</div>
                    ) : null}
                  </Td>
                  <Td>
                    <StatusBadge map={ADVISOR_INVITATION_STATUS} value={i.status} />
                    {i.status === "accepted" ? (
                      <div className="t-meta mt-1">
                        {i.student ? (
                          <Link
                            className="link"
                            href={`/advisor-portal/students/${encodeURIComponent(i.student.id)}`}
                          >
                            {i.student.name}
                          </Link>
                        ) : (
                          "No longer connected"
                        )}
                      </div>
                    ) : null}
                  </Td>
                  <Td className="whitespace-nowrap">{formatDayInZone(i.createdAt, tz)}</Td>
                  <Td className="whitespace-nowrap">
                    {i.status === "waiting" ? formatDayInZone(i.expiresAt, tz) : "—"}
                    {i.status === "waiting" ? (
                      <div className="t-meta whitespace-normal">{LINK_SHOWN_ONCE}</div>
                    ) : null}
                  </Td>
                  <Td>
                    {i.status === "waiting" ? (
                      <form action={onWithdraw}>
                        <input type="hidden" name="invitationId" value={i.id} />
                        <ConfirmSubmit
                          variant="ghost"
                          message={`Withdraw the invitation to ${i.email}? It will no longer appear for the student.`}
                        >
                          Withdraw
                        </ConfirmSubmit>
                      </form>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <EmptyState title="No invitations yet">
            Invitations you send appear here. Students can also connect with your invite code (see
            Profile) or from the directory if you are listed.
          </EmptyState>
        )}
      </WorkspaceSection>
    </div>
  );
}
