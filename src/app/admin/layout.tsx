import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser, getUserRoles } from "@/lib/session";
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
  ["/admin/opportunities", "Opportunities"],
  ["/admin/opportunity-sources", "Opportunity sources"],
  ["/admin/advisors", "Advisors"],
] as const;

/** Data reviewers (role `data_reviewer`) may review Experience Finder candidates only. */
const REVIEWER_NAV = new Set(["/admin/opportunities", "/admin/opportunity-sources"]);

/**
 * A layout is not a security boundary: every /admin page re-checks its own role on the server
 * (requireAdminPage, or the reviewer check for the opportunity queue).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in?next=/admin");
  const roles = await getUserRoles(user.id);
  const admin = roles.has("admin");
  if (!admin && !roles.has("data_reviewer")) return <PermissionDenied />;
  const nav = admin ? NAV : NAV.filter(([href]) => REVIEWER_NAV.has(href));
  return (
    <div className="page-x min-w-0 pt-8 pb-24">
      <div className="border-rule mb-8 flex flex-wrap items-end justify-between gap-3 border-b pb-4">
        <h1 className="t-h2">Data administration</h1>
        <nav aria-label="Admin" className="flex flex-wrap gap-x-1">
          {nav.map(([href, label]) => (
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
