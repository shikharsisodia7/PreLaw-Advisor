import { requireAdminPage } from "@/lib/session";
import { desc, eq } from "drizzle-orm";
import { adminAuditLog, authUser } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";
import { AdminHeader, ExportLinks } from "@/components/admin/admin-ui";
import { EmptyState } from "@/components/ui/states";
import { DataTable, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  await requireAdminPage("/admin/audit");
  const rows = await getDb()
    .select({ a: adminAuditLog, email: authUser.email })
    .from(adminAuditLog)
    .leftJoin(authUser, eq(authUser.id, adminAuditLog.adminId))
    .orderBy(desc(adminAuditLog.createdAt))
    .limit(300);
  return (
    <div className="space-y-5">
      <AdminHeader
        section="Audit"
        title="Audit log"
        description="Every administrator action with who, when and what, newest first (latest 300). The log is append-only: entries cannot be edited or removed from here."
        actions={<ExportLinks dataset="audit" label="Export the full log" />}
      />
      {rows.length ? (
        <DataTable caption="Administrator audit log" captionHidden>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Admin</Th>
              <Th>Action</Th>
              <Th>Record</Th>
              <Th>Details</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ a, email }) => (
              <tr key={a.id} className="hover:bg-surface-muted">
                <Td className="text-fg-muted whitespace-nowrap">
                  {new Date(a.createdAt).toLocaleString("en-US")}
                </Td>
                <Td>{email ?? <span className="text-fg-muted">Command line</span>}</Td>
                <Td className="font-semibold">{humanize(a.action)}</Td>
                <Td className="text-xs">
                  {a.entityTable ? (
                    <>
                      {humanize(a.entityTable)}
                      {a.entityId ? (
                        <span className="text-fg-muted block font-mono break-all">
                          {a.entityId}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    "—"
                  )}
                </Td>
                <Td>
                  <pre
                    tabIndex={0}
                    aria-label="Details"
                    className="bg-surface-muted focus-visible:ring-primary relative max-w-md overflow-auto rounded-md px-2 py-1 text-xs whitespace-pre-wrap focus-visible:ring-2 focus-visible:outline-none"
                  >
                    {JSON.stringify(a.details)}
                  </pre>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      ) : (
        <EmptyState title="No administrator actions yet">
          Actions taken in this console and from the command line are recorded here.
        </EmptyState>
      )}
    </div>
  );
}
