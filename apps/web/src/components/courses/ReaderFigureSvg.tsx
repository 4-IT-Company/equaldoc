import { CylindricalShellFigure } from "@/components/courses/CylindricalShellFigure";

/** Drawings for the built-in sample lessons, which have no picture file. */
export function ReaderFigureSvg({
  courseId,
  itemId,
  label,
}: {
  courseId: string;
  itemId: string;
  label: string;
}) {
  if (itemId === "calc4-fig-22") {
    return <CylindricalShellFigure label={label} className="h-auto w-full max-w-[26rem]" />;
  }

  if (courseId === "crypto-sec") {
    return (
      <svg
        role="img"
        aria-label={label}
        viewBox="0 0 360 150"
        className="h-auto w-full max-w-[26rem]"
      >
        <rect x="8" y="8" width="344" height="134" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
        <rect x="28" y="24" width="112" height="32" rx="6" fill="#E6F2F4" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="84" y="44" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0B5D6B">
          Left Half (L_i-1)
        </text>
        <rect x="220" y="24" width="112" height="32" rx="6" fill="#E6F2F4" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="276" y="44" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0B5D6B">
          Right Half (R_i-1)
        </text>
        <rect x="136" y="74" width="88" height="30" rx="6" fill="#FFFFFF" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="180" y="93" textAnchor="middle" fontSize="11" fontWeight="700" fill="#16181A">
          F(R, K_i)
        </text>
        <circle cx="84" cy="89" r="11" fill="#FFFFFF" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="84" y="93" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0B5D6B">
          ⊕
        </text>
        <line x1="84" y1="56" x2="84" y2="78" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="276" y1="56" x2="276" y2="89" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="276" y1="89" x2="224" y2="89" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="136" y1="89" x2="95" y2="89" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="84" y1="100" x2="84" y2="124" stroke="#0B5D6B" strokeWidth="1.5" />
        <line x1="276" y1="89" x2="276" y2="124" stroke="#5C646D" strokeWidth="1.5" strokeDasharray="4 3" />
      </svg>
    );
  }

  if (courseId === "iot-arduino") {
    return (
      <svg
        role="img"
        aria-label={label}
        viewBox="0 0 360 150"
        className="h-auto w-full max-w-[26rem]"
      >
        <rect x="8" y="8" width="344" height="134" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
        <rect x="44" y="28" width="128" height="84" rx="8" fill="#E6F2F4" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="108" y="62" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0B5D6B">
          ATmega328P
        </text>
        <text x="108" y="80" textAnchor="middle" fontSize="10" fill="#5C646D">
          D9 (Trig) • D10 (Echo)
        </text>
        <rect x="232" y="40" width="84" height="60" rx="8" fill="#FFFFFF" stroke="#16181A" strokeWidth="1.5" />
        <text x="274" y="68" textAnchor="middle" fontSize="11" fontWeight="700" fill="#16181A">
          Sensor
        </text>
        <text x="274" y="84" textAnchor="middle" fontSize="10" fill="#5C646D">
          5V / GND
        </text>
        <line x1="172" y1="56" x2="232" y2="56" stroke="#0B5D6B" strokeWidth="2" />
        <line x1="172" y1="82" x2="232" y2="82" stroke="#5C646D" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 360 150"
      className="h-auto w-full max-w-[26rem]"
    >
      <rect x="8" y="8" width="344" height="134" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
      <line x1="56" y1="118" x2="316" y2="118" stroke="#5C646D" strokeWidth="1.5" />
      <line x1="68" y1="22" x2="68" y2="128" stroke="#5C646D" strokeWidth="1.5" />
      <path
        d="M 68 118 L 152 42 Q 214 56 268 118 Z"
        fill="#E6F2F4"
        stroke="#0B5D6B"
        strokeWidth="2"
      />
      <line x1="68" y1="118" x2="176" y2="22" stroke="#0B5D6B" strokeWidth="1.75" strokeDasharray="4 3" />
      <circle cx="152" cy="42" r="4" fill="#0B5D6B" />
      <text x="164" y="40" fontSize="10" fontWeight="700" fill="#0B5D6B">
        (1, 3)
      </text>
      <text x="294" y="132" fontSize="10" fill="#5C646D">
        x-axis
      </text>
      <text x="38" y="32" fontSize="10" fill="#5C646D">
        y
      </text>
    </svg>
  );
}
