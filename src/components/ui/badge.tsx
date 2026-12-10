import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info";

const tones: Record<Tone, string> = {
  neutral: "bg-transparent text-fg-muted border-border-strong",
  primary: "bg-primary-soft text-primary-strong border-primary/25",
  success: "bg-success-soft text-success border-success/25",
  warning: "bg-warning-soft text-warning border-warning/30",
  danger: "bg-danger-soft text-danger border-danger/30",
  info: "bg-info-soft text-info border-info/25",
};

/** Status label. Meaning is always carried by the text, never by color alone. */
export function Badge({
  tone = "neutral",
  children,
  className,
  icon,
}: Readonly<{
  tone?: Tone;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
}>) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
