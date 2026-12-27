/** Sample drawing for "Cylindrical Shell Slice Geometry": a thin shell around the y-axis. */
export function CylindricalShellFigure({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <svg role="img" aria-label={label} viewBox="0 0 360 170" className={className}>
      <rect x="8" y="8" width="344" height="154" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
      {/* Shell wall */}
      <path
        d="M 112 48 L 112 126 A 68 15 0 0 0 248 126 L 248 48 Z"
        fill="#E6F2F4"
        stroke="#0B5D6B"
        strokeWidth="2"
      />
      <path d="M 112 126 A 68 15 0 0 1 248 126" fill="none" stroke="#0B5D6B" strokeWidth="1.25" strokeDasharray="4 3" />
      {/* Open top: outer and inner rim, dx apart */}
      <ellipse cx="180" cy="48" rx="68" ry="15" fill="#B9DDE2" stroke="#0B5D6B" strokeWidth="2" />
      <ellipse cx="180" cy="48" rx="56" ry="11" fill="#FAF9F5" stroke="#0B5D6B" strokeWidth="1.5" />
      {/* y-axis */}
      <line x1="180" y1="18" x2="180" y2="154" stroke="#5C646D" strokeWidth="1.5" strokeDasharray="5 3" />
      <text x="186" y="26" fontSize="11" fill="#5C646D">y</text>
      {/* Radius x */}
      <line x1="180" y1="50" x2="235" y2="50" stroke="#16181A" strokeWidth="1.5" />
      <text x="203" y="42" fontSize="11" fontWeight="700" fill="#16181A">x</text>
      {/* Thickness dx */}
      <line x1="242" y1="44" x2="262" y2="30" stroke="#5C646D" strokeWidth="1" />
      <text x="265" y="31" fontSize="12" fontWeight="700" fill="#0B5D6B">dx</text>
      {/* Height f(x) */}
      <line x1="264" y1="48" x2="264" y2="126" stroke="#16181A" strokeWidth="1.5" />
      <line x1="259" y1="48" x2="269" y2="48" stroke="#16181A" strokeWidth="1.5" />
      <line x1="259" y1="126" x2="269" y2="126" stroke="#16181A" strokeWidth="1.5" />
      <text x="274" y="91" fontSize="12" fontWeight="700" fill="#16181A">f(x)</text>
    </svg>
  );
}
