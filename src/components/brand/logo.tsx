import Image from "next/image";

/**
 * The PreLaw Advisor seal, supplied by the site owner. It sits on a white disc so the
 * maroon artwork keeps its contrast in the dark theme as well.
 */
export function LogoMark({
  size = 56,
  className = "",
  title,
}: Readonly<{
  size?: number;
  className?: string;
  /** Provide when the mark stands alone; leave out when the name is written beside it. */
  title?: string;
}>) {
  return (
    <Image
      src={
        size > 256
          ? "/brand/logo-512.png"
          : size > 64
            ? "/brand/logo-256.png"
            : "/brand/logo-128.png"
      }
      alt={title ?? ""}
      width={size}
      height={size}
      priority={size >= 48}
      className={`shrink-0 rounded-full bg-white ${className}`}
    />
  );
}

/** The seal beside the name. */
export function Wordmark({ className = "" }: Readonly<{ className?: string }>) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <LogoMark size={56} className="!h-10 !w-10 sm:!h-12 sm:!w-12" />
      <span className="text-[1.125rem] leading-none font-extrabold tracking-[-0.02em] sm:text-[1.375rem]">
        PreLaw<span className="text-primary"> Advisor</span>
      </span>
    </span>
  );
}
