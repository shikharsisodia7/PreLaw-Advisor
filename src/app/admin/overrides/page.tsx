import { requireAdminPage } from "@/lib/session";
import { desc, eq } from "drizzle-orm";
import { authUser, lawSchools, manualOverrides } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { createOverride, revokeOverride } from "@/server/actions/admin";
import { backWith, bool, str } from "@/server/forms";
import { ENTITY_TABLES } from "@/server/entity-registry";
import { AdminHeader } from "@/components/admin/admin-ui";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, Th } from "@/components/ui/table";
import { WorkspaceSection } from "@/components/workspace/page-header";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

async function onCreate(fd: FormData) {
  "use server";
  const res = await createOverride({
    entityTable: str(fd, "entityTable"),
    entityId: str(fd, "entityId").trim(),
    field: str(fd, "field").trim(),
    value: str(fd, "value"),
    valueType: str(fd, "valueType") as "text",
    reason: str(fd, "reason"),
    sourceUrl: str(fd, "sourceUrl").trim(),
    allowAutoReplace: bool(fd, "allowAutoReplace"),
  });
  backWith("/admin/overrides", res, "Override applied.");
}

async function onRevoke(fd: FormData) {
  "use server";
  backWith(
    "/admin/overrides",
    await revokeOverride(str(fd, "id")),
    "Override revoked; future ingestion may update this field.",
  );
}

function OverrideStatus({
  revokedAt,
  allowAutoReplace,
}: Readonly<{ revokedAt: Date | null; allowAutoReplace: boolean }>) {
  if (revokedAt) return <Badge>Revoked</Badge>;
  if (allowAutoReplace) return <Badge tone="info">Active · auto-replace allowed</Badge>;
  return <Badge tone="warning">Active · protected</Badge>;
}

export default async function OverridesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  await requireAdminPage("/admin/overrides");
  const sp = await searchParams;
  const rows = await getDb()
    .select({ o: manualOverrides, school: lawSchools.name, admin: authUser.email })
    .from(manualOverrides)
    .leftJoin(lawSchools, eq(lawSchools.id, manualOverrides.lawSchoolId))
    .leftJoin(authUser, eq(authUser.id, manualOverrides.adminId))
    .orderBy(desc(manualOverrides.createdAt))
    .limit(200);

  return (
    <div className="space-y-10">
      <AdminHeader
        section="Review"
        title="Overrides"
        description="Manual corrections with a required reason and official source URL. While an override is active, ingestion cannot change that field; new source values arrive as pending candidates instead."
      />
      <FlashMessage sp={sp} />
      <WorkspaceSection
        id="new"
        title="New manual override"
        description="Corrects one field of one canonical record. The previous value, your reason and the official source are recorded; the change is audited."
      >
        <form
          action={onCreate}
          className="bg-surface-muted border-border grid gap-4 rounded-lg border px-4 py-5 sm:px-5 md:grid-cols-3"
        >
          <Field label="Record type" htmlFor="entityTable">
            <Select id="entityTable" name="entityTable">
              {Object.keys(ENTITY_TABLES).map((t) => (
                <option key={t} value={t}>
                  {humanize(t)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Record id (UUID)" htmlFor="entityId">
            <Input id="entityId" name="entityId" required />
          </Field>
          <Field label="Field (camelCase)" htmlFor="field">
            <Input id="field" name="field" required placeholder="lsat50" />
          </Field>
          <Field label="Value type" htmlFor="valueType">
            <Select id="valueType" name="valueType">
              <option value="number">Number</option>
              <option value="text">Text</option>
              <option value="boolean">Boolean (true/false)</option>
              <option value="null">Empty (null)</option>
            </Select>
          </Field>
          <Field label="New value" htmlFor="value">
            <Input id="value" name="value" />
          </Field>
          <Field label="Official source URL" htmlFor="sourceUrl">
            <Input id="sourceUrl" name="sourceUrl" type="url" required />
          </Field>
          <Field label="Reason" htmlFor="reason" className="md:col-span-3">
            <Textarea
              id="reason"
              name="reason"
              required
              minLength={5}
              maxLength={2000}
              className="min-h-14"
            />
          </Field>
          <Checkbox
            name="allowAutoReplace"
            label="Allow future automatic imports to replace this value"
            className="md:col-span-3"
          />
          <div>
            <SubmitButton>Apply override</SubmitButton>
          </div>
        </form>
      </WorkspaceSection>
      <WorkspaceSection id="list" title="Overrides" description={`${rows.length} most recent`}>
        {rows.length ? (
          <DataTable caption="Manual overrides" captionHidden>
            <thead>
              <tr>
                <Th>Record</Th>
                <Th>Change</Th>
                <Th>Reason and source</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ o, school, admin }) => (
                <tr key={o.id} className="hover:bg-surface-muted">
                  <Td>
                    <span className="font-semibold">{school ?? "—"}</span>
                    <span className="text-fg-muted block text-xs">
                      {humanize(o.entityTable)}.<span className="font-mono">{o.field}</span>
                    </span>
                  </Td>
                  <Td className="text-xs">
                    <span className="font-mono break-all">{JSON.stringify(o.previousValue)}</span> →{" "}
                    <strong className="font-mono break-all">{JSON.stringify(o.newValue)}</strong>
                  </Td>
                  <Td className="max-w-md text-xs">
                    {o.reason}
                    <span className="text-fg-muted mt-1 block break-all">
                      by {admin ?? "unknown"} on {new Date(o.createdAt).toLocaleString("en-US")} ·
                      source {o.sourceUrl}
                    </span>
                  </Td>
                  <Td>
                    <OverrideStatus revokedAt={o.revokedAt} allowAutoReplace={o.allowAutoReplace} />
                  </Td>
                  <Td className="text-right">
                    {!o.revokedAt ? (
                      <form action={onRevoke}>
                        <input type="hidden" name="id" value={o.id} />
                        <SubmitButton size="sm" variant="secondary" pendingText="…">
                          Revoke
                        </SubmitButton>
                      </form>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <EmptyState title="No overrides">
            Overrides you apply appear here with their reason and source.
          </EmptyState>
        )}
      </WorkspaceSection>
    </div>
  );
}
