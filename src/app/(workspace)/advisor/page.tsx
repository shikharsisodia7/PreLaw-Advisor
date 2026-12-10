import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { lawSchools, savedSchools } from "@/db/schema";
import { withUserScope } from "@/lib/db/user-scope";
import { requireUser } from "@/lib/session";
import { advisorConfigured } from "@/server/advisor-config";
import { AdvisorChat } from "@/components/workspace/advisor-chat";
import { WorkspaceHeader } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "AI advisor" };
export const dynamic = "force-dynamic";

export default async function AdvisorPage() {
  const user = await requireUser("/advisor");
  const saved = await withUserScope(user.id, (tx) =>
    tx
      .select({ slug: lawSchools.slug, name: lawSchools.name })
      .from(savedSchools)
      .innerJoin(lawSchools, eq(lawSchools.id, savedSchools.lawSchoolId))
      .orderBy(asc(lawSchools.name)),
  );
  return (
    <div className="space-y-6">
      <WorkspaceHeader
        section="Advising"
        title="AI advisor"
        description={
          <>
            Ask about published statistics, differences between schools, or what&rsquo;s left on
            your checklist. Answers use only verified PreLaw Advisor records and cite them. The
            advisor never estimates your chances and never invents school policies.
            {advisorConfigured()
              ? " Your question and the listed records are sent to the AI provider to generate an explanation."
              : " AI explanations are not enabled on this deployment; you'll see the verified records directly."}
          </>
        }
      />
      <AdvisorChat schools={saved} />
    </div>
  );
}
