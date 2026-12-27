"use client";

import { useEffect, useRef } from "react";
import { compileLatexToMathML } from "@/lib/temml";
import { approvedSteps, type Walkthrough } from "@/lib/walkthrough";

/** Approved steps as a native list, so screen reader list and math keys work unchanged. */
export function WalkthroughSteps({
  walkthrough,
  slideNumber,
  headingId,
}: {
  walkthrough: Walkthrough | null | undefined;
  slideNumber: number;
  /** A link to this heading (#id) also opens the steps. */
  headingId?: string;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!headingId || !detailsRef.current) return;
    if (window.location.hash !== `#${headingId}`) return;
    detailsRef.current.open = true;
    const heading = document.getElementById(headingId);
    // focus() alone does not scroll when the heading is already just inside the window
    heading?.scrollIntoView({ block: "start" });
    heading?.focus();
  }, [headingId]);
  const steps = approvedSteps(walkthrough);
  if (steps.length === 0) return null;
  const question = walkthrough?.question;
  const answerId = `walkthrough-answer-${slideNumber}`;
  return (
    <div className="space-y-2.5">
      {question && (
        <div className="rounded-[10px] border border-[#0B5D6B]/25 bg-[#F3F8F9] px-3.5 py-3 text-[#16181A]">
          <label htmlFor={answerId} className="block text-[1rem] font-bold">
            Think first: {question}
          </label>
          <p id={`${answerId}-hint`} className="mt-1 text-[0.8125rem] text-[#5C646D]">
            Writing an answer is optional. It is not saved or sent. Then compare it with the steps below.
          </p>
          <textarea
            id={answerId}
            aria-describedby={`${answerId}-hint`}
            rows={2}
            className="mt-2 w-full rounded-[10px] border border-[#8A8882] bg-white px-3 py-2 text-[1rem]"
          />
        </div>
      )}
    <details ref={detailsRef} className="rounded-[10px] border border-[#E4E2DC] bg-white px-3.5 py-2.5 text-[#16181A]">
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
    </div>
  );
}
