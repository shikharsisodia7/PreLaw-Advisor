/**
 * PreLaw Advisor mark: three plain shafts between an entablature and a base, on a rounded
 * Aqua-blue tile. Original artwork. It is a generic architectural motif and is not derived
 * from any institution's seal, shield, crest or logo.
 */
export function LogoMark({ className = "h-7 w-7", title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id="pla-mark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6ea6f4" />
          <stop offset="0.55" stopColor="#2b66c9" />
          <stop offset="1" stopColor="#2459b8" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="31" height="31" rx="7" fill="url(#pla-mark)" stroke="#1c4a9c" />
      <rect x="6" y="7" width="20" height="2.5" rx="0.5" fill="#fff" />
      <rect x="8.5" y="12" width="3" height="9.5" fill="#fff" />
      <rect x="14.5" y="12" width="3" height="9.5" fill="#fff" />
      <rect x="20.5" y="12" width="3" height="9.5" fill="#fff" />
      <rect x="6" y="24" width="20" height="2.5" rx="0.5" fill="#fff" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="text-[1.0625rem] leading-none font-semibold tracking-tight">
        PreLaw Advisor
      </span>
    </span>
  );
}
