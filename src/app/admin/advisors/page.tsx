import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { ADVISOR_ROLES, advisorProfiles, authUser } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { requireAdminPage } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/advising/labels";
import { formatDayInZone } from "@/lib/advising/time";
import {
  grantAdvisorRole,
  regenerateInviteCode,
  setAdvisorStatus,
} from "@/server/actions/advising";
import { backWith, str } from "@/server/forms";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { WorkspaceSection } from "@/components/workspace/page-header";
import { AdminHeader } from "@/components/admin/admin-ui";

export const metadata: Metadata = { title: "Advisors · Admin" };
export const dynamic = "force-dynamic";

const PATH = "/admin/advisors";

async function onGrant(fd: FormData) {
  "use server";
  const res = await grantAdvisorRole({
    email: str(fd, "email"),
    role: str(fd, "role") as (typeof ADVISOR_ROLES)[number],
    displayName: str(fd, "displayName"),
    title: str(fd, "title"),
    institution: str(fd, "institution"),
  });
  backWith(PATH, res, "Advisor role saved.");
}
async function onStatus(fd: FormData) {
  "use server";
  const status = str(fd, "status") === "active" ? "active" : "inactive";
  const res = await setAdvisorStatus({ userId: str(fd, "userId"), status });
  backWith(
    PATH,
    res,
    status === "active"
      ? "Advisor reactivated."
      : "Advisor deactivated. Students' shared data is hidden from them at once.",
  );
}
async function onRegenerate(fd: FormData) {
  "use server";
  backWith(
    PATH,
    await regenerateInviteCode({ userId: str(fd, "userId") }),
    "New invite code generated. The old code no longer works.",
  );
}

function RoleSelect({ id, defaultValue }: Readonly<{ id: string; defaultValue?: string }>) {
  return (
    <Select id={id} name="role" defaultValue={defaultValue ?? "peer_advisor"}>
      {ADVISOR_ROLES.map((r) => (
        <option key={r} value={r}>
          {ROLE_LABELS[r]}
        </option>
      ))}
    </Select>
  );
}

/**
 * Platform administrators grant and deactivate advisor roles. This page shows advisor profiles
 * only; it never shows students, relationships or anything students shared.
 */
export default async function AdminAdvisorsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  await requireAdminPage(PATH);
  const sp = await searchParams;
  const rows = await getDb()
    .select({ p: advisorProfiles, email: authUser.email })
    .from(advisorProfiles)
    .innerJoin(authUser, eq(authUser.id, advisorProfiles.userId))
    .orderBy(desc(advisorProfiles.createdAt))
    .limit(500);

  return (
    <div className="space-y-10">
      <AdminHeader
        section="Advisors"
        title="Advisor roles"
        description="Grant an advisor role to an existing account, set the institution that groups advisors for the faculty-administrator report, and deactivate advisors who leave. Every change is written to the audit log. Administrators get no access to student records through this feature."
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection
        id="grant"
        title="Grant an advisor role"
        description="The person must already have a PreLaw Advisor account. Granting again updates the role and reactivates the advisor."
      >
        <form
          action={onGrant}
          className="bg-surface-muted border-border grid gap-4 rounded-lg border px-4 py-5 sm:grid-cols-2 sm:px-5 lg:grid-cols-3"
        >
          <Field label="Account email" htmlFor="g-email" required>
            <Input
              id="g-email"
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="off"
            />
          </Field>
          <Field label="Role" htmlFor="g-role" required>
            <RoleSelect id="g-role" />
          </Field>
          <Field label="Display name" htmlFor="g-name" required>
            <Input id="g-name" name="displayName" required maxLength={120} />
          </Field>
          <Field label="Title (optional)" htmlFor="g-title">
            <Input id="g-title" name="title" maxLength={120} />
          </Field>
          <Field
            label="Institution (optional)"
            htmlFor="g-inst"
            hint="Advisors with the same institution are grouped for the faculty-administrator report."
          >
            <Input id="g-inst" name="institution" maxLength={200} />
          </Field>
          <div className="flex items-end">
            <SubmitButton>Grant role</SubmitButton>
          </div>
        </form>
      </WorkspaceSection>

      <WorkspaceSection id="list" title="Advisor accounts" description={`${rows.length} total`}>
        {rows.length ? (
          <ul className="space-y-3">
            {rows.map(({ p, email }) => (
              <li
                key={p.userId}
                className="border-border space-y-3 rounded-lg border px-4 py-4 text-sm sm:px-5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-base font-semibold">{p.displayName}</strong>
                  <Badge tone={p.status === "active" ? "success" : "neutral"}>
                    {p.status === "active" ? "Active" : "Inactive"}
                  </Badge>
                  <Badge>{ROLE_LABELS[p.role]}</Badge>
                  <span className="t-meta">
                    {email} · {p.institution ?? "No institution"} · since{" "}
                    {formatDayInZone(p.createdAt, DEFAULT_TIME_ZONE)}
                  </span>
                </div>
                <p>
                  <span className="text-fg-muted">Invite code:</span>{" "}
                  <span className="bg-surface-muted rounded px-1.5 py-0.5 font-mono tracking-widest">
                    {p.inviteCode}
                  </span>
                </p>
                <div className="flex flex-wrap items-start gap-2">
                  <form action={onStatus}>
                    <input type="hidden" name="userId" value={p.userId} />
                    <input
                      type="hidden"
                      name="status"
                      value={p.status === "active" ? "inactive" : "active"}
                    />
                    {p.status === "active" ? (
                      <ConfirmSubmit
                        message={`Deactivate ${p.displayName}? They lose portal access and see no student data until reactivated.`}
                      >
                        Deactivate
                      </ConfirmSubmit>
                    ) : (
                      <SubmitButton size="sm" variant="secondary" pendingText="Working…">
                        Reactivate
                      </SubmitButton>
                    )}
                  </form>
                  <form action={onRegenerate}>
                    <input type="hidden" name="userId" value={p.userId} />
                    <ConfirmSubmit
                      variant="secondary"
                      message="Replace this invite code? The old code stops working immediately."
                    >
                      New invite code
                    </ConfirmSubmit>
                  </form>
                </div>
                <details className="border-border border-t pt-3">
                  <summary className="text-primary cursor-pointer font-semibold">
                    Change role or institution
                  </summary>
                  <form
                    action={onGrant}
                    className="mt-3 grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4"
                  >
                    <input type="hidden" name="email" value={email} />
                    <Field label="Role" htmlFor={`r-${p.userId}`}>
                      <RoleSelect id={`r-${p.userId}`} defaultValue={p.role} />
                    </Field>
                    <Field label="Display name" htmlFor={`n-${p.userId}`}>
                      <Input
                        id={`n-${p.userId}`}
                        name="displayName"
                        required
                        maxLength={120}
                        defaultValue={p.displayName}
                      />
                    </Field>
                    <Field label="Title" htmlFor={`t-${p.userId}`}>
                      <Input
                        id={`t-${p.userId}`}
                        name="title"
                        maxLength={120}
                        defaultValue={p.title ?? ""}
                      />
                    </Field>
                    <Field label="Institution" htmlFor={`i-${p.userId}`}>
                      <Input
                        id={`i-${p.userId}`}
                        name="institution"
                        maxLength={200}
                        defaultValue={p.institution ?? ""}
                      />
                    </Field>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <SubmitButton size="sm" variant="secondary">
                        Save (also reactivates)
                      </SubmitButton>
                    </div>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No advisors yet">
            Grant a role above to create the first advisor.
          </EmptyState>
        )}
      </WorkspaceSection>
    </div>
  );
}
