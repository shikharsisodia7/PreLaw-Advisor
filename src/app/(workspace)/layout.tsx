import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { advisorProfiles } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { requireUser } from "@/lib/session";
import { WorkspaceNav } from "@/components/workspace/workspace-nav";

/** Every page under (workspace) requires a signed-in user (checked on the server). */
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? "/dashboard";
  const user = await requireUser(path);
  // Advisor roles are not private student data; this only decides whether to show the portal link.
  const advisor = (
    await getDb()
      .select({ id: advisorProfiles.userId })
      .from(advisorProfiles)
      .where(and(eq(advisorProfiles.userId, user.id), eq(advisorProfiles.status, "active")))
      .limit(1)
  ).length;
  return (
    <div className="bg-band">
      <div className="mx-auto grid w-full max-w-[90rem] min-w-0 gap-x-10 gap-y-5 px-4 pt-6 pb-24 sm:px-8 lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:pt-8">
        <WorkspaceNav advisor={advisor > 0} />
        <div className="bg-surface border-border min-w-0 rounded-md border px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          {children}
        </div>
      </div>
    </div>
  );
}
