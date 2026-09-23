import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { Card, CardHeader } from "@/components/ui/card";
import { AccountDeletion, ChangePasswordForm } from "@/components/workspace/account-settings";

export const metadata: Metadata = { title: "Account settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser("/settings");
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Account settings</h1>
        <p className="text-fg-muted mt-1 text-sm">
          Signed in as {user.email}
          {user.emailVerified ? "" : " (email not yet confirmed)"}.
        </p>
      </header>
      <Card>
        <CardHeader title="Change password" description="Other devices will be signed out." />
        <ChangePasswordForm />
      </Card>
      <Card className="border-danger/30">
        <CardHeader
          title="Delete account"
          description="Permanently deletes your profile, saved schools, applications, essays and every version, recommenders, deadlines, decisions, offers, notes and uploaded documents. This cannot be undone."
        />
        <AccountDeletion email={user.email} />
      </Card>
    </div>
  );
}
