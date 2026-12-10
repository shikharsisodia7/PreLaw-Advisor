import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { ROLE_LABELS, labelOf } from "@/lib/advising/labels";
import { formatDayInZone } from "@/lib/advising/time";
import { acceptInvitation, declineInvitation } from "@/server/actions/advising";
import { getInvitationByToken } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { SubmitButton } from "@/components/ui/submit";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

/*
 * One-time advisor invitation link (drizzle/0027_invitation_token.sql). The invitation is shown
 * only when the token matches a pending, unexpired invitation addressed to the signed-in
 * account's email; anything else (unknown, used, withdrawn, expired, another account's) is the
 * same 404 with one generic message (./not-found.tsx). The lookup runs in generateMetadata so
 * the 404 is sent before streaming. There is deliberately no loading.tsx above this route.
 */

async function invitationFor(token: string) {
  const user = await requireUser(`/advising/invitations/${encodeURIComponent(token)}`);
  return getInvitationByToken(user.id, token);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  if (!(await invitationFor(token))) notFound();
  return {
    title: "Advisor invitation",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

async function onAccept(fd: FormData) {
  "use server";
  const res = await acceptInvitation({ token: str(fd, "token") });
  backWith(
    "/advising",
    res,
    "Invitation accepted. You are connected, and nothing is shared until you choose what to share.",
  );
}

async function onDecline(fd: FormData) {
  "use server";
  const res = await declineInvitation({ token: str(fd, "token") });
  backWith("/advising", res, "Invitation declined. The advisor is not told.");
}

export default async function InvitationPage({ params }: Readonly<Props>) {
  const { token } = await params;
  const inv = await invitationFor(token);
  if (!inv) notFound();
  const a = inv.advisor;

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Advising"
        title="Invitation from an advisor"
        description="Accepting connects you with this advisor. Connecting shares nothing: you choose what they can see afterwards, one category or item at a time. Declining is private; the advisor is not told."
      />
      <WorkspaceSection id="invitation" title={a.displayName}>
        <div className="space-y-2">
          <p className="t-meta">
            {labelOf(ROLE_LABELS, a.role)}
            {a.title ? ` · ${a.title}` : ""}
            {a.institution ? ` · ${a.institution}` : ""}
          </p>
          {inv.message ? <p className="whitespace-pre-line">&ldquo;{inv.message}&rdquo;</p> : null}
          <p className="t-meta">
            Invited {formatDayInZone(inv.createdAt, DEFAULT_TIME_ZONE)} · link expires{" "}
            {formatDayInZone(inv.expiresAt, DEFAULT_TIME_ZONE)}
          </p>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <form action={onAccept}>
            <input type="hidden" name="token" value={token} />
            <SubmitButton pendingText="Working…">Accept and connect</SubmitButton>
          </form>
          <form action={onDecline}>
            <input type="hidden" name="token" value={token} />
            <SubmitButton variant="secondary" pendingText="Working…">
              Decline
            </SubmitButton>
          </form>
        </div>
      </WorkspaceSection>
    </div>
  );
}
