/**
 * PreLaw Advisor mark: three plain shafts between an entablature and a base, drawn as a
 * layered outline. Original artwork. It is a generic architectural motif and is not derived
 * from any institution's seal, shield, crest or logo.
 */
export function LogoMark({ className = "h-9 w-9", title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      fill="none"
    >
      <defs>
        <linearGradient id="pla-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a9ddfb" />
          <stop offset="1" stopColor="#2f7fd0" />
        </linearGradient>
      </defs>
      <path
        d="M4 12 18 4l14 8v2H4z"
        stroke="url(#pla-mark)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M9 17v10M18 17v10M27 17v10"
        stroke="url(#pla-mark)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M4 32h28" stroke="url(#pla-mark)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/** Two-line lowercase wordmark. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark />
      <span className="text-[1.1875rem] leading-[0.95] font-bold tracking-[-0.03em]">
        prelaw
        <br />
        advisor
      </span>
    </span>
  );
}
