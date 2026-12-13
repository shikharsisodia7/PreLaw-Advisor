import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "link" | "inverse";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-bold tracking-[0.005em] transition-[filter,background-color,color] disabled:cursor-not-allowed disabled:opacity-55 select-none whitespace-nowrap";
const variants: Record<Variant, string> = {
  /** The main action: a solid red pill. */
  primary: "pill-dark hover:bg-primary-strong hover:border-primary-strong",
  /** A quieter action: an outlined pill. */
  secondary: "pill-outline hover:bg-fg hover:text-bg",
  ghost: "text-fg hover:bg-band",
  danger:
    "border-2 border-danger/50 bg-danger-soft text-danger hover:bg-danger hover:text-on-danger",
  link: "text-primary underline-offset-4 hover:underline px-0",
  /** For use on the gradient, blue and dark fields. */
  inverse: "pill-light hover:opacity-90",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-4 text-[0.8125rem]",
  md: "h-10 px-5 text-[0.9375rem]",
  lg: "h-12 px-7 text-base",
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
