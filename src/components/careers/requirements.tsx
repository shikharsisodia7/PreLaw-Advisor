import { Badge } from "@/components/ui/badge";
import {
  EDUCATION_LABELS,
  REQUIRES_JD_LABELS,
  REQUIRES_LICENSE_LABELS,
} from "@/lib/careers/labels";
import type { EducationMinimum, RequiresJd, RequiresLicense } from "@/lib/careers/types";
import { cn } from "@/lib/cn";

/** Requirement labels for a career. The wording carries the meaning; tone is secondary. */
export function RequirementBadges({
  requiresJd,
  requiresLicense,
  educationMinimum,
  className,
}: Readonly<{
  requiresJd: RequiresJd;
  requiresLicense: RequiresLicense;
  educationMinimum?: EducationMinimum;
  className?: string;
}>) {
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)} aria-label="Requirements">
      <li>
        <Badge tone={requiresJd === "required" ? "primary" : "neutral"}>
          {REQUIRES_JD_LABELS[requiresJd]}
        </Badge>
      </li>
      <li>
        <Badge tone={requiresLicense === "required" ? "primary" : "neutral"}>
          {REQUIRES_LICENSE_LABELS[requiresLicense]}
        </Badge>
      </li>
      {educationMinimum ? (
        <li>
          <Badge tone="neutral">Typical minimum: {EDUCATION_LABELS[educationMinimum]}</Badge>
        </li>
      ) : null}
    </ul>
  );
}
