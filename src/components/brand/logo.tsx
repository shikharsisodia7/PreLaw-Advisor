/**
 * PreLaw Advisor mark: an abstract column (entablature, three shafts, stepped base) inside a
 * rounded square. Original artwork — not derived from any institution's seal or logo.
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
      <rect width="32" height="32" rx="8" fill="var(--primary-strong, #74182a)" />
      <path d="M8 9.5h16" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M10.5 12.5v8M16 12.5v8M21.5 12.5v8"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M8.5 23.5h15M7 26h18"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.92"
      />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="text-fg font-serif text-[1.15rem] font-semibold tracking-tight">
        PreLaw <span className="text-primary">Advisor</span>
      </span>
    </span>
  );
}
