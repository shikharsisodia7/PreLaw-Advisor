"use client";

import { useFormStatus } from "react-dom";
import type { ComponentProps } from "react";
import { buttonClass } from "./button";

export function SubmitButton({
  children,
  pendingText = "Saving…",
  variant = "primary",
  size = "md",
  className,
  ...rest
}: ComponentProps<"button"> & {
  pendingText?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "link";
  size?: "sm" | "md" | "lg";
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || rest.disabled}
      aria-disabled={pending}
      className={buttonClass(variant, size, className)}
      {...rest}
    >
      {pending ? pendingText : children}
    </button>
  );
}

export function ConfirmSubmit({
  children,
  message,
  className,
  variant = "danger",
  size = "sm",
}: Readonly<{
  children: React.ReactNode;
  message: string;
  className?: string;
  variant?: "danger" | "ghost" | "secondary";
  size?: "sm" | "md";
}>) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClass(variant, size, className)}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {pending ? "Working…" : children}
    </button>
  );
}
