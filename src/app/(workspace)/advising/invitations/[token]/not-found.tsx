import Link from "next/link";
import { INVALID_LINK_MESSAGE } from "@/lib/advising/invitations";

/** The one message for any invitation link that does not work for this account. */
export default function InvitationNotFound() {
  return (
    <div className="max-w-2xl space-y-4">
      <p className="t-eyebrow text-primary">Advisor Center</p>
      <h1 className="t-h1">{INVALID_LINK_MESSAGE}</h1>
      <p className="text-fg-muted">
        The link may have been used, withdrawn or expired, or it may be meant for an account with a
        different email address. Ask the advisor to send you a new link, or connect with their
        invite code.
      </p>
      <p>
        <Link className="link" href="/advising">
          Go to My advisors
        </Link>
      </p>
    </div>
  );
}
