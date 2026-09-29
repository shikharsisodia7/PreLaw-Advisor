import { headers } from "next/headers";
import { requireUser } from "@/lib/session";
import { WorkspaceNav } from "@/components/workspace/workspace-nav";

/** Every page under (workspace) requires a signed-in user (checked on the server). */
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? "/dashboard";
  await requireUser(path);
  return (
    <div className="bg-band-warm">
      <WorkspaceNav />
      <div className="page-x min-w-0 pt-8 pb-24 lg:pt-10">{children}</div>
    </div>
  );
}
