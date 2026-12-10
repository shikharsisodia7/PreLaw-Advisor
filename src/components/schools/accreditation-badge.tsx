import { Badge } from "@/components/ui/badge";

const LABELS: Record<
  string,
  { text: string; tone: "neutral" | "success" | "warning" | "danger" | "info" }
> = {
  aba_approved: { text: "ABA approved", tone: "success" },
  aba_provisional: { text: "ABA provisionally approved", tone: "info" },
  aba_probation: { text: "ABA approved — on probation", tone: "warning" },
  aba_teach_out: { text: "ABA approved — teach-out plan", tone: "danger" },
  state_accredited: { text: "State accredited (not ABA)", tone: "neutral" },
  unaccredited: { text: "Unaccredited", tone: "neutral" },
  closed: { text: "Closed", tone: "neutral" },
};

export function accreditationText(status: string): string {
  return LABELS[status]?.text ?? status;
}

export function AccreditationBadge({
  status,
  hideApproved = false,
}: Readonly<{
  status: string;
  hideApproved?: boolean;
}>) {
  if (hideApproved && status === "aba_approved") return null;
  const l = LABELS[status] ?? { text: status, tone: "neutral" as const };
  return <Badge tone={l.tone}>{l.text}</Badge>;
}
