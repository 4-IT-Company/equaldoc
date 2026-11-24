import { HeroSectionClient } from "@/components/landing/HeroSectionClient";
import { compileLatexToMathML } from "@/lib/temml";

const SAMPLE_INTEGRAL = compileLatexToMathML(
  String.raw`\int_{0}^{1} 3x\,dx + \int_{1}^{3} (4 - x^2)\,dx = \frac{19}{6}`,
  { displayMode: true, annotate: true }
);

export default function LandingPage() {
  return (
    <HeroSectionClient sampleIntegralMathMl={SAMPLE_INTEGRAL.mathml ?? null} />
  );
}
