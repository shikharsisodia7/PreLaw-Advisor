import { requireAdminPage } from "@/lib/session";
import { desc, eq } from "drizzle-orm";
import { authUser, lawSchools, manualOverrides } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { createOverride, revokeOverride } from "@/server/actions/admin";
import { backWith, bool, str } from "@/server/forms";
import { ENTITY_TABLES } from "@/server/entity-registry";
import { Card, CardHeader } from "@/components/ui/card";
import { FlashMessage } from "@/components/ui/flash";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function OverridesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdminPage("/admin/overrides");
  const sp = await searchParams;
  const rows = await getDb()
    .select({ o: manualOverrides, school: lawSchools.name, admin: authUser.email })
    .from(manualOverrides)
    .leftJoin(lawSchools, eq(lawSchools.id, manualOverrides.lawSchoolId))
    .leftJoin(authUser, eq(authUser.id, manualOverrides.adminId))
    .orderBy(desc(manualOverrides.createdAt))
    .limit(200);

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

  return (
    <div className="space-y-6">
      <FlashMessage sp={sp} />
      <Card>
        <CardHeader
          title="New manual override"
          description="Corrects one field of one canonical record. The previous value, your reason and the official source are recorded; the change is audited."
        />
        <form action={onCreate} className="grid gap-3 md:grid-cols-3">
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
      </Card>
      <ul className="space-y-2">
        {rows.map(({ o, school, admin }) => (
          <li key={o.id} className="border-border bg-surface rounded-xl border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {school ?? "—"} · {humanize(o.entityTable)}.
                <span className="font-mono">{o.field}</span>
              </span>
              {o.revokedAt ? (
                <Badge>Revoked</Badge>
              ) : o.allowAutoReplace ? (
                <Badge tone="info">Active · auto-replace allowed</Badge>
              ) : (
                <Badge tone="warning">Active · protected</Badge>
              )}
            </div>
            <p className="mt-1 text-xs">
              {JSON.stringify(o.previousValue)} → <strong>{JSON.stringify(o.newValue)}</strong> ·{" "}
              {o.reason}
            </p>
            <p className="text-fg-muted text-xs">
              by {admin ?? "unknown"} on {new Date(o.createdAt).toLocaleString("en-US")} · source{" "}
              {o.sourceUrl}
            </p>
            {!o.revokedAt ? (
              <form action={onRevoke} className="mt-2">
                <input type="hidden" name="id" value={o.id} />
                <SubmitButton size="sm" variant="secondary" pendingText="…">
                  Revoke
                </SubmitButton>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
