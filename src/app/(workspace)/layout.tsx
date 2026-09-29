import { headers } from "next/headers";
import { requireUser } from "@/lib/session";
import { WorkspaceNav } from "@/components/workspace/workspace-nav";

/** Every page under (workspace) requires a signed-in user (checked on the server). */
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? "/dashboard";
  await requireUser(path);
  return (
    <div className="page-x grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-6 pt-8 pb-24 lg:grid-cols-[12rem_minmax(0,1fr)] lg:pt-12">
      <WorkspaceNav />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
