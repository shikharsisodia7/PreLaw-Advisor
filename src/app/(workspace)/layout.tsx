import { headers } from "next/headers";
import { requireUser } from "@/lib/session";
import { WorkspaceNav } from "@/components/workspace/workspace-nav";

/** Every page under (workspace) requires a signed-in user (checked on the server). */
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? "/dashboard";
  await requireUser(path);
  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[13rem_1fr] lg:py-8">
      <WorkspaceNav />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
