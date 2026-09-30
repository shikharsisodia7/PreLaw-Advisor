import Image from "next/image";

/**
 * The PreLaw Advisor seal, supplied by the site owner. It sits on a white disc so the
 * maroon artwork keeps its contrast in the dark theme as well.
 */
export function LogoMark({
  size = 56,
  className = "",
  title,
}: {
  size?: number;
  className?: string;
  /** Provide when the mark stands alone; leave out when the name is written beside it. */
  title?: string;
}) {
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

/** The seal beside the name, set in the headline face. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <LogoMark size={56} className="!h-11 !w-11 sm:!h-14 sm:!w-14" />
      <span className="font-serif text-[1.1875rem] leading-none font-semibold tracking-[-0.015em] sm:text-[1.4375rem]">
        PreLaw Advisor
      </span>
    </span>
  );
}
