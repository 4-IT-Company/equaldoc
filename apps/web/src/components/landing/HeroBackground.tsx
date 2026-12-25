import type { CSSProperties } from "react";

/**
 * Subtle structural grid, warm paper-to-white radial spotlight,
 * and left-flank concentric halftone dot cluster in EqualDoc Ocean Teal (#0B5D6B)
 * with a Radial Soundwave Ripple animation (inner-to-outer acoustic pulse).
 */

interface HalftoneDot {
  cx: number;
  cy: number;
  r: number;
  opacity: number;
}

interface HalftoneRingGroup {
  ringIndex: number;
  dots: HalftoneDot[];
}

function generateHalftoneRings(): HalftoneRingGroup[] {
  const centerX = -50;
  const centerY = 390;

  // Concentric curved arcs sweeping behind the left floating cards (inner -> outer)
  const rings = [
    { radius: 130, stepDeg: 7.5, r: 3.1, opacity: 0.85 },
    { radius: 152, stepDeg: 6.5, r: 3.0, opacity: 0.8 },
    { radius: 174, stepDeg: 5.8, r: 2.85, opacity: 0.75 },
    { radius: 196, stepDeg: 5.2, r: 2.7, opacity: 0.68 },
    { radius: 218, stepDeg: 4.8, r: 2.5, opacity: 0.6 },
    { radius: 240, stepDeg: 4.5, r: 2.3, opacity: 0.5 },
    { radius: 262, stepDeg: 4.2, r: 2.1, opacity: 0.4 },
    { radius: 284, stepDeg: 4.0, r: 1.85, opacity: 0.28 },
  ];

  return rings.map((ring, ringIndex) => {
    const dots: HalftoneDot[] = [];
    for (let deg = -72; deg <= 72; deg += ring.stepDeg) {
      const rad = (deg * Math.PI) / 180;
      const cx = Math.round((centerX + ring.radius * Math.cos(rad)) * 10) / 10;
      const cy = Math.round((centerY + ring.radius * Math.sin(rad)) * 10) / 10;
      if (cx >= -10 && cx <= 270 && cy >= 20 && cy <= 760) {
        dots.push({ cx, cy, r: ring.r, opacity: ring.opacity });
      }
    }
    return { ringIndex, dots };
  });
}

const HALFTONE_RINGS = generateHalftoneRings();

export function HeroBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* 1. Structural 64px hairline grid with soft center radial fade */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: "#F7F5F0",
          backgroundImage: [
            "radial-gradient(ellipse 68% 68% at 50% 48%, rgba(255, 255, 255, 0.96) 0%, rgba(255, 255, 255, 0.78) 46%, rgba(247, 245, 240, 0.42) 100%)",
            "linear-gradient(to right, rgba(22, 24, 26, 0.04) 1px, transparent 1px)",
            "linear-gradient(to bottom, rgba(22, 24, 26, 0.04) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "100% 100%, 64px 64px, 64px 64px",
        }}
      />

      {/* 2. Left-flank concentric Ocean Teal halftone dot matrix (Radial Soundwave Ripple) */}
      <svg
        viewBox="0 0 280 780"
        fill="none"
        aria-hidden="true"
        className="absolute top-1/2 -left-4 hidden h-[86%] w-[260px] -translate-y-1/2 lg:block xl:w-[290px]"
      >
        {HALFTONE_RINGS.map((ring) => {
          const delayStyle = {
            "--ring-delay": `${(ring.ringIndex * 0.15).toFixed(2)}s`,
          } as CSSProperties;

          return (
            <g
              key={ring.ringIndex}
              className="equadoc-soundwave-ring"
              style={delayStyle}
            >
              {ring.dots.map((dot, idx) => (
                <circle
                  key={idx}
                  cx={dot.cx}
                  cy={dot.cy}
                  r={dot.r}
                  fill="#0B5D6B"
                  fillOpacity={dot.opacity}
                  className="equadoc-soundwave-dot"
                  style={delayStyle}
                />
              ))}
            </g>
          );
        })}
      </svg>

      {/* 3. Subtle 4-point sparkle accent in upper-right breathing space */}
      <svg
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        className="absolute top-[24%] right-[23%] hidden h-3.5 w-3.5 text-[#0B5D6B]/25 lg:block"
      >
        <path
          d="M10 1L11.8 8.2L19 10L11.8 11.8L10 19L8.2 11.8L1 10L8.2 8.2L10 1Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}
