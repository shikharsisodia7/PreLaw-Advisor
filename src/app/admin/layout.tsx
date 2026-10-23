import Link from "next/link";
import { redirect } from "next/navigation";
import { checkAdmin } from "@/lib/session";
import { PermissionDenied } from "@/components/ui/states";

export const dynamic = "force-dynamic";

const NAV = [
  ["/admin", "Overview"],
  ["/admin/changes", "Review queue"],
  ["/admin/issues", "Issue reports"],
  ["/admin/health", "Coverage"],
  ["/admin/crawl", "Crawl health"],
  ["/admin/runs", "Ingestion runs"],
  ["/admin/jobs", "Data jobs"],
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
    <div className="page-x min-w-0 pt-8 pb-24">
      <div className="border-rule mb-8 flex flex-wrap items-end justify-between gap-3 border-b pb-4">
        <h1 className="t-h2">Data administration</h1>
        <nav aria-label="Admin" className="flex flex-wrap gap-x-1">
          {NAV.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="text-fg-muted hover:text-primary px-2.5 py-1.5 text-sm font-semibold"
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
