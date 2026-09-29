/**
 * PreLaw Advisor mark: three plain shafts between an entablature and a base, reversed out of
 * a square field. Original artwork. It is a generic architectural motif and is not derived
 * from any institution's seal, shield, crest or logo.
 */
export function LogoMark({ className = "h-8 w-8", title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <rect width="32" height="32" fill="#a32035" />
      <rect x="6" y="7" width="20" height="2.5" fill="#fff" />
      <rect x="8.5" y="12" width="3" height="9.5" fill="#fff" />
      <rect x="14.5" y="12" width="3" height="9.5" fill="#fff" />
      <rect x="20.5" y="12" width="3" height="9.5" fill="#fff" />
      <rect x="6" y="24" width="20" height="2.5" fill="#fff" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <LogoMark />
      <span className="text-fg font-serif text-[1.25rem] leading-none tracking-tight">
        PreLaw Advisor
      </span>
    </span>
  );
}
