import type { Metadata } from "next";
import { headers } from "next/headers";
import { requireUser } from "@/lib/session";
import { getActiveAdvisor } from "@/server/advising";
import { ROLE_LABELS, labelOf } from "@/lib/advising/labels";
import { AdvisorPortalFrame } from "@/components/advising/portal-shell";
import { PermissionDenied } from "@/components/ui/states";

export const metadata: Metadata = {
  title: { default: "Advisor Portal", template: "%s · Advisor Portal · PreLaw Advisor" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * The Advisor Portal requires a signed-in user with an ACTIVE advisor profile (granted by a
 * platform administrator). A layout is not a security boundary, so every page and server
 * action re-checks this itself.
 */
export default async function AdvisorPortalLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const path = (await headers()).get("x-pathname") ?? "/advisor-portal";
  const user = await requireUser(path);
  const profile = await getActiveAdvisor(user.id);
  if (!profile)
    return (
      <PermissionDenied>
        The Advisor Portal is for advisors approved by a PreLaw Advisor administrator. If you are a
        student, your advisors are under My workspace → Advising.
      </PermissionDenied>
    );
  return (
    <AdvisorPortalFrame identity={`${profile.displayName} · ${labelOf(ROLE_LABELS, profile.role)}`}>
      {children}
    </AdvisorPortalFrame>
  );
}
