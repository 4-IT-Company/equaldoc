import { compileLatexToMathML } from "@/lib/temml";
import { approvedSteps, type Walkthrough } from "@/lib/walkthrough";

/** Approved steps as a native list, so screen reader list and math keys work unchanged. */
export function WalkthroughSteps({
  walkthrough,
  slideNumber,
}: {
  walkthrough: Walkthrough | null | undefined;
  slideNumber: number;
}) {
  const steps = approvedSteps(walkthrough);
  if (steps.length === 0) return null;
  return (
    <details className="rounded-[10px] border border-[#E4E2DC] bg-white px-3.5 py-2.5 text-[#16181A]">
      <summary className="min-h-[1.75rem] cursor-pointer text-[0.875rem] font-semibold text-[#0B5D6B]">
        Step through this equation: {steps.length} steps
        <span className="sr-only">{"\u00a0"}on Slide {slideNumber}</span>
      </summary>
      <ol className="mt-2 list-decimal space-y-3 pl-5 text-[0.9375rem]">
        {steps.map((step, index) => {
          const compiled = step.latex.trim()
            ? compileLatexToMathML(step.latex, { displayMode: true, annotate: true })
            : null;
          return (
            <li key={index}>
              <p className="text-pretty">{step.reason}</p>
              {compiled?.valid ? (
                <div
                  className="mt-1 overflow-x-auto overflow-y-hidden py-1"
                  dangerouslySetInnerHTML={{ __html: compiled.mathml ?? "" }}
                />
              ) : step.latex.trim() ? (
                <code className="font-mono text-[0.875rem]">{step.latex}</code>
              ) : null}
            </li>
          );
        })}
      </ol>
    </details>
  );
}
