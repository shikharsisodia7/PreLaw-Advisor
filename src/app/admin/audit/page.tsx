import { requireAdminPage } from "@/lib/session";
import { desc, eq } from "drizzle-orm";
import { adminAuditLog, authUser } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { humanize } from "@/lib/status";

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
    <div className="border-border bg-surface relative overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[40rem] text-sm">
        <caption className="sr-only">Administrator audit log</caption>
        <thead className="bg-surface-muted text-fg-muted text-left text-xs">
          <tr>
            <th scope="col" className="px-3 py-2">
              When
            </th>
            <th scope="col" className="px-3 py-2">
              Admin
            </th>
            <th scope="col" className="px-3 py-2">
              Action
            </th>
            <th scope="col" className="px-3 py-2">
              Record
            </th>
            <th scope="col" className="px-3 py-2">
              Details
            </th>
          </tr>
        </thead>
        <tbody className="divide-border divide-y">
          {rows.map(({ a, email }) => (
            <tr key={a.id} className="align-top">
              <td className="px-3 py-2 whitespace-nowrap">
                {new Date(a.createdAt).toLocaleString("en-US")}
              </td>
              <td className="px-3 py-2">{email ?? "—"}</td>
              <td className="px-3 py-2">{humanize(a.action)}</td>
              <td className="px-3 py-2 text-xs">
                {a.entityTable ? `${humanize(a.entityTable)} ${a.entityId ?? ""}` : "—"}
              </td>
              <td className="px-3 py-2">
                <pre className="relative max-w-md overflow-auto text-xs whitespace-pre-wrap">
                  {JSON.stringify(a.details)}
                </pre>
              </td>
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="text-fg-muted px-3 py-4">
                No administrator actions yet.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
