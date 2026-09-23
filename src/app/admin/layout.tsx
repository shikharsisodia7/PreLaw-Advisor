import Link from "next/link";
import { redirect } from "next/navigation";
import { checkAdmin } from "@/lib/session";
import { PermissionDenied } from "@/components/ui/states";

export const dynamic = "force-dynamic";

const NAV = [
  ["/admin", "Overview"],
  ["/admin/changes", "Review queue"],
  ["/admin/health", "Data health"],
  ["/admin/runs", "Ingestion runs"],
  ["/admin/sources", "Sources"],
  ["/admin/overrides", "Overrides"],
  ["/admin/audit", "Audit log"],
] as const;

/** Every /admin route is authorized here on the server, independent of UI visibility. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const res = await checkAdmin();
  if (!res.ok && res.reason === "unauthenticated") redirect("/sign-in?next=/admin");
  if (!res.ok) return <PermissionDenied />;
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="border-border mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <h1 className="text-2xl font-semibold">Data administration</h1>
        <nav aria-label="Admin" className="flex flex-wrap gap-1">
          {NAV.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="text-fg-muted hover:bg-surface-muted hover:text-fg rounded-md px-3 py-1.5 text-sm font-medium"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {children}
    </div>
  );
}
