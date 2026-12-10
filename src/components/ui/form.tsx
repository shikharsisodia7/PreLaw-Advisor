import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** One control shape everywhere: 1px border, 6px radius, a red focus ring, 44px tall. */
export const controlClass =
  "block w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-[0.9375rem] text-fg placeholder:text-fg-muted/80 hover:border-fg focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-60 aria-[invalid=true]:border-danger";
const control = controlClass;

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: Readonly<{
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
  className?: string;
}>) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {/* Required fields are marked with an asterisk, as the portal does. */}
      <label htmlFor={htmlFor} className="text-fg block text-sm font-semibold">
        {label}
        {required ? (
          <span className="text-danger" aria-hidden>
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${htmlFor}-hint`} className="text-fg-muted text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-danger text-xs font-medium">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, "h-11", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select className={cn(control, "h-11 pr-8", className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-24 leading-relaxed", className)} {...props} />;
}

export function Checkbox({
  label,
  className,
  ...props
}: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label
      className={cn("text-fg inline-flex cursor-pointer items-center gap-2 text-sm", className)}
    >
      <input
        type="checkbox"
        className="border-border-strong h-4 w-4 rounded accent-[var(--primary)]"
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}

const MESSAGE_TONES: Record<"error" | "success" | "info", string> = {
  error: "border-danger/30 bg-danger-soft text-danger",
  success: "border-success/30 bg-success-soft text-success",
  info: "border-info/30 bg-info-soft text-info",
};

export function FormMessage({
  tone,
  children,
}: Readonly<{
  tone: "error" | "success" | "info";
  children: ReactNode;
}>) {
  const cls = MESSAGE_TONES[tone];
  if (tone === "error") {
    return (
      <div role="alert" className={cn("rounded-lg border px-3 py-2 text-sm", cls)}>
        {children}
      </div>
    );
  }
  return (
    <output className={cn("block rounded-lg border px-3 py-2 text-sm", cls)}>{children}</output>
  );
}
