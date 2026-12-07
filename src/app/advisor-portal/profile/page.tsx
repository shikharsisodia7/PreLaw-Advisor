import type { Metadata } from "next";
import { ROLE_LABELS, labelOf } from "@/lib/advising/labels";
import { saveAdvisorProfile } from "@/server/actions/advising";
import { requireAdvisorPage } from "@/server/advising";
import { backWith, bool, str } from "@/server/forms";
import { DefinitionList } from "@/components/advising/advising-ui";
import { PortalHeader } from "@/components/advising/portal-header";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Profile" };
export const dynamic = "force-dynamic";

const PATH = "/advisor-portal/profile";

async function onSave(fd: FormData) {
  "use server";
  const res = await saveAdvisorProfile({
    displayName: str(fd, "displayName"),
    title: str(fd, "title"),
    bio: str(fd, "bio"),
    contactEmail: str(fd, "contactEmail"),
    acceptingStudents: bool(fd, "acceptingStudents"),
    listedInDirectory: bool(fd, "listedInDirectory"),
  });
  backWith(PATH, res, "Profile saved.");
}

export default async function AdvisorProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { profile } = await requireAdvisorPage(PATH);

  return (
    <div className="space-y-10">
      <PortalHeader
        title="Profile"
        description="What students see about you. Your role and institution are set by a PreLaw Advisor administrator."
        current={PATH}
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection
        id="invite"
        title="Your invite code"
        description="Give this code to students so they can send you a connection request. It is never shown in the directory. An administrator can replace it if it is shared too widely."
      >
        <p
          className="border-border bg-surface inline-block rounded-md border px-4 py-2 font-mono text-xl tracking-[0.2em]"
          aria-label={`Invite code ${profile.inviteCode.split("").join(" ")}`}
        >
          {profile.inviteCode}
        </p>
      </WorkspaceSection>

      <WorkspaceSection id="set-by-admin" title="Set by an administrator">
        <DefinitionList
          rows={[
            ["Role", labelOf(ROLE_LABELS, profile.role)],
            ["Institution", profile.institution ?? <span className="text-fg-muted">Not set</span>],
          ]}
        />
      </WorkspaceSection>

      <WorkspaceSection id="edit" title="Public details">
        <form action={onSave} className="grid max-w-3xl gap-4 sm:grid-cols-2">
          <Field label="Display name" htmlFor="displayName" required>
            <Input
              id="displayName"
              name="displayName"
              required
              maxLength={120}
              defaultValue={profile.displayName}
            />
          </Field>
          <Field
            label="Title"
            htmlFor="title"
            hint="For example: Prelaw Advisor, Department of Political Science."
          >
            <Input id="title" name="title" maxLength={120} defaultValue={profile.title ?? ""} />
          </Field>
          <Field
            label="Contact email (optional)"
            htmlFor="contactEmail"
            hint="Shown to connected students only."
            className="sm:col-span-2"
          >
            <Input
              id="contactEmail"
              name="contactEmail"
              type="email"
              maxLength={254}
              defaultValue={profile.contactEmail ?? ""}
            />
          </Field>
          <Field
            label="Bio (optional)"
            htmlFor="bio"
            hint="Up to 2,000 characters. Shown in the directory if you are listed."
            className="sm:col-span-2"
          >
            <Textarea
              id="bio"
              name="bio"
              maxLength={2000}
              rows={5}
              defaultValue={profile.bio ?? ""}
            />
          </Field>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Checkbox
              name="acceptingStudents"
              label="Accepting new students"
              defaultChecked={profile.acceptingStudents}
            />
            <Checkbox
              name="listedInDirectory"
              label="List me in the advisor directory (students can find and request me)"
              defaultChecked={profile.listedInDirectory}
            />
          </div>
          <div className="sm:col-span-2">
            <SubmitButton>Save profile</SubmitButton>
          </div>
        </form>
      </WorkspaceSection>
    </div>
  );
}
