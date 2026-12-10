import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { FactList, Panel } from "@/components/ui/panel";
import { AccountDeletion, ChangePasswordForm } from "@/components/workspace/account-settings";
import { WorkspaceHeader } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Account settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser("/settings");
  return (
    <div className="space-y-7">
      <WorkspaceHeader
        section="Account"
        title="Account settings"
        description={
          <>
            Signed in as {user.email}
            {user.emailVerified ? "" : " (email not yet confirmed)"}.
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel id="account" title="Your account">
          <FactList
            items={[
              {
                label: "Name",
                value: user.name || <span className="text-fg-muted font-normal">Not entered</span>,
              },
              { label: "Email", value: <span className="break-all">{user.email}</span> },
              {
                label: "Email status",
                value: user.emailVerified ? (
                  <Badge tone="success">Confirmed</Badge>
                ) : (
                  <Badge tone="warning">Not yet confirmed</Badge>
                ),
              },
            ]}
          />
          <p className="t-meta mt-3">
            Your applicant details, such as GPA and areas of interest, are on your{" "}
            <Link href="/profile" className="link">
              applicant profile
            </Link>
            .
          </p>
        </Panel>
        <Panel
          id="password"
          title="Change password"
          description="Fields marked with an asterisk are required. Other devices will be signed out."
        >
          <ChangePasswordForm />
        </Panel>
      </div>
      <section aria-labelledby="delete-h" className="border-danger/40 bg-surface rounded-lg border">
        <div className="border-danger/30 border-b px-5 py-3.5 sm:px-6">
          <h2 id="delete-h" className="text-danger text-[1.0625rem] font-bold">
            Delete account
          </h2>
          <p className="t-meta mt-0.5 max-w-3xl">
            Permanently deletes your profile, saved schools, applications, essays and every version,
            recommenders, deadlines, decisions, offers, notes and uploaded documents. This cannot be
            undone.
          </p>
        </div>
        <div className="px-5 py-4 sm:px-6">
          <AccountDeletion email={user.email} />
        </div>
      </section>
    </div>
  );
}
