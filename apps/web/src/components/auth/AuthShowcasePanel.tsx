import { compileLatexToMathML } from "@/lib/temml";
import { AuthPreviewCarousel } from "@/components/auth/AuthPreviewCarousel";

const PREVIEW_INTEGRAL = compileLatexToMathML(
  String.raw`\int_{0}^{1} 3x\,dx + \int_{1}^{3} (4 - x^2)\,dx = \frac{19}{6}`,
  { displayMode: true, annotate: true }
);

const PREVIEW_CIPHER = compileLatexToMathML(
  String.raw`C_i = E_K(P_i \oplus C_{i-1}),\quad b(x)\bmod m(x)`,
  { displayMode: false, annotate: true }
);

/**
 * Left Split-Screen Editorial Showcase Panel (`rounded-[22px]`, full viewport height)
 * Mirrors the split-screen left hero framing of the reference layout while
 * showcasing Equadoc's interactive 3-card proofreading desk carousel with
 * live Temml-compiled MathML (Anti-Slop & GSM compliant).
 */
export function AuthShowcasePanel() {
  return (
    <aside
      aria-label="Equadoc platform overview"
      className="relative hidden h-full w-full flex-col justify-between overflow-hidden rounded-[22px] bg-[#0B5D6B] p-7 text-white shadow-[0_24px_48px_-16px_rgba(11,93,107,0.32)] lg:flex xl:p-10"
    >
      {/* Subtle 64px architectural grid & soft teal depth light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 select-none"
        style={{
          backgroundImage: [
            "radial-gradient(circle at 82% 18%, rgba(20, 122, 140, 0.55) 0%, rgba(11, 93, 107, 0) 58%)",
            "linear-gradient(to right, rgba(255, 255, 255, 0.06) 1px, transparent 1px)",
            "linear-gradient(to bottom, rgba(255, 255, 255, 0.06) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "100% 100%, 64px 64px, 64px 64px",
        }}
      />

      {/* Top Tag */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono text-[0.6875rem] font-medium tracking-[0.02em] text-white/95">
          STACK 2026 &bull; CASE 1: SMARTER CAMPUS
        </span>
        <span className="font-mono text-[0.75rem] text-white/80">
          WCAG 2.2 AA
        </span>
      </div>

      {/* Middle Interactive Stacked Card Carousel (3 Equadoc Proofreading Previews) */}
      <AuthPreviewCarousel
        integralMathMl={PREVIEW_INTEGRAL.mathml ?? null}
        cipherMathMl={PREVIEW_CIPHER.mathml ?? null}
      />

      {/* Bottom-Left Editorial Copy Block (1:1 placement with reference image) */}
      <div className="relative z-10 max-w-[29rem]">
        <h2 className="text-balance text-[clamp(1.5rem,1.05rem+1.15vw,2.125rem)] font-bold leading-[1.15] tracking-[-0.03em] text-white">
          Your campus remediates and publishes accessible STEM courseware on
          Equadoc
        </h2>
        <p className="mt-2.5 text-pretty text-[0.875rem] font-normal leading-[1.5] text-white/85">
          Empowering teaching assistants, peer volunteers, and screen-reader
          students with human-verified HTML5 and navigable MathML.
        </p>
      </div>
    </aside>
  );
}
