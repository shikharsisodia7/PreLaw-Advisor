/**
 * Hero composition: flat geometric fields suggesting a colonnade, steps and an open ledger.
 * Original artwork drawn for PreLaw Advisor. Purely decorative, so it is hidden from
 * assistive technology.
 */
export function HeroArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 560 600"
      className={className}
      aria-hidden
      focusable="false"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="560" height="600" fill="#f1e7cc" />
      {/* sky field and sun */}
      <rect x="0" y="0" width="560" height="250" fill="#e0dad3" />
      <circle cx="430" cy="130" r="74" fill="#a32035" />
      {/* pediment */}
      <path d="M60 250 L280 120 L500 250 Z" fill="#425766" />
      <path d="M118 250 L280 154 L442 250 Z" fill="#f8f3e5" />
      {/* entablature */}
      <rect x="44" y="250" width="472" height="30" fill="#1f1f1f" />
      {/* shafts */}
      <rect x="84" y="280" width="46" height="208" fill="#ffffff" />
      <rect x="171" y="280" width="46" height="208" fill="#a32035" />
      <rect x="257" y="280" width="46" height="208" fill="#ffffff" />
      <rect x="343" y="280" width="46" height="208" fill="#425766" />
      <rect x="430" y="280" width="46" height="208" fill="#ffffff" />
      {/* steps */}
      <rect x="44" y="488" width="472" height="26" fill="#1f1f1f" />
      <rect x="20" y="514" width="520" height="26" fill="#425766" />
      <rect x="0" y="540" width="560" height="60" fill="#a32035" />
      {/* ledger lines */}
      <g fill="#f8f3e5" opacity="0.9">
        <rect x="40" y="560" width="200" height="4" />
        <rect x="40" y="574" width="140" height="4" />
        <rect x="320" y="560" width="200" height="4" />
        <rect x="320" y="574" width="160" height="4" />
      </g>
    </svg>
  );
}

/** A narrow band of the same geometry, for section openings. */
export function RuleArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 24" className={className} aria-hidden focusable="false">
      <rect width="400" height="24" fill="#f1e7cc" />
      <rect x="0" y="0" width="120" height="24" fill="#a32035" />
      <rect x="120" y="0" width="60" height="24" fill="#1f1f1f" />
      <rect x="180" y="0" width="90" height="24" fill="#425766" />
      <rect x="270" y="0" width="40" height="24" fill="#e0dad3" />
    </svg>
  );
}
