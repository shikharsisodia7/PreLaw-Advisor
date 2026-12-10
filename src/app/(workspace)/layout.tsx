import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { advisorProfiles } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { requireUser } from "@/lib/session";
import { workspaceProgress } from "@/server/workspace-progress";
import { WorkspaceFrame } from "@/components/workspace/workspace-nav";

/** Every page under (workspace) requires a signed-in user (checked on the server). */
export default async function WorkspaceLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const path = (await headers()).get("x-pathname") ?? "/dashboard";
  const user = await requireUser(path);
  const [advisor, state] = await Promise.all([
    // Advisor roles are not private student data; this only decides whether to show the link.
    getDb()
      .select({ id: advisorProfiles.userId })
      .from(advisorProfiles)
      .where(and(eq(advisorProfiles.userId, user.id), eq(advisorProfiles.status, "active")))
      .limit(1),
    workspaceProgress(user.id),
  ]);
  return (
    <WorkspaceFrame advisor={advisor.length > 0} state={state}>
      {children}
    </WorkspaceFrame>
  );
}
