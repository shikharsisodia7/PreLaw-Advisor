import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "link" | "inverse";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-[filter] disabled:cursor-not-allowed disabled:opacity-55 select-none whitespace-nowrap";
const variants: Record<Variant, string> = {
  primary: "aqua hover:brightness-95 active:brightness-90",
  secondary: "raised text-fg hover:brightness-95 active:brightness-90",
  ghost: "text-fg hover:bg-fog-light",
  danger: "border border-danger/40 bg-danger-soft text-danger hover:bg-danger hover:text-white",
  link: "text-primary underline-offset-4 hover:underline px-0",
  /** For use on the blue and dark bands. */
  inverse: "raised text-fg hover:brightness-95",
};
const sizes: Record<Size, string> = {
  sm: "h-7 px-3 text-[0.8125rem]",
  md: "h-8 px-4 text-sm",
  lg: "h-10 px-6 text-[0.9375rem]",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cn(base, variants[variant], variant === "link" ? "" : sizes[size], extra);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode } & Omit<
  ComponentProps<typeof Link>,
  "href" | "className"
>) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}
