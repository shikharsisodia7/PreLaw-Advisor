import type { ReactNode } from "react";
import { WorkspaceHeader } from "@/components/workspace/page-header";
import { PORTAL_NAV, SubNav } from "./advising-ui";

export function PortalHeader({
  title,
  description,
  current,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  current: string;
  actions?: ReactNode;
}) {
  return (
    <div>
      <WorkspaceHeader
        section="Advisor Portal"
        title={title}
        description={description}
        actions={actions}
      />
      <SubNav label="Advisor Portal" items={PORTAL_NAV} current={current} />
    </div>
  );
}
