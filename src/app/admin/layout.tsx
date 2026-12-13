import { redirect } from "next/navigation";
import { getSessionUser, getUserRoles } from "@/lib/session";
import { AdminFrame } from "@/components/admin/admin-nav";
import { PermissionDenied } from "@/components/ui/states";

export const dynamic = "force-dynamic";

/** Data reviewers (role `data_reviewer`) may review Experience Finder and scholarship records only. */
const REVIEWER_PAGES = [
  "/admin/opportunities",
  "/admin/opportunity-sources",
  "/admin/scholarships",
];

/**
 * A layout is not a security boundary: every /admin page re-checks its own role on the server
 * (requireAdminPage, or the reviewer check for the opportunity queue).
 */
export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in?next=/admin");
  const roles = await getUserRoles(user.id);
  const admin = roles.has("admin");
  if (!admin && !roles.has("data_reviewer")) return <PermissionDenied />;
  return (
    <AdminFrame
      allowed={admin ? null : REVIEWER_PAGES}
      roleLabel={admin ? "Administrator" : "Data reviewer"}
    >
      {children}
    </AdminFrame>
  );
}
