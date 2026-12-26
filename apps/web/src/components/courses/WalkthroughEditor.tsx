"use client";

import { useState } from "react";
import { compileLatexToMathML } from "@/lib/temml";
import {
  MAX_WALKTHROUGH_STEPS,
  type Walkthrough,
  type WalkthroughStep,
} from "@/lib/walkthrough";

const BUTTON =
  "inline-flex min-h-[2.5rem] cursor-pointer items-center rounded-[9px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] hover:border-[#0B5D6B] disabled:cursor-not-allowed disabled:opacity-60";
const FIELD =
  "mt-1 w-full rounded-[10px] border border-[#8A8882] bg-white px-3 py-2 text-[1rem] text-[#16181A] sm:text-[0.875rem]";

/** Reviewer side of the walkthrough: draft, edit, then approve. Mount with key={item.id}. */
export function WalkthroughEditor({
  courseId,
  latex,
  context,
  equationVerified,
  value,
  onSave,
}: {
  courseId: string;
  latex: string;
  context: string;
  equationVerified: boolean;
  value: Walkthrough | null | undefined;
  onSave: (steps: WalkthroughStep[], approve: boolean) => Promise<string | null>;
}) {
  const [edited, setEdited] = useState<WalkthroughStep[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const steps = edited ?? value?.steps ?? [];
  const approved = edited === null && Boolean(value?.approvedBy);
  const invalid = steps.some(
    (s) => s.latex.trim() && !compileLatexToMathML(s.latex, { displayMode: true }).valid
  );
  const incomplete = steps.some((s) => !s.reason.trim());

  const change = (index: number, patch: Partial<WalkthroughStep>) =>
    setEdited(steps.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  const draft = async () => {
    setBusy(true);
    setMessage("Drafting steps…");
    const res = await fetch("/api/documents/draft-walkthrough", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId, latex, context: context.slice(0, 1500) }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as
      | { steps?: WalkthroughStep[]; error?: string }
      | null;
    if (res?.ok && body?.steps) {
      setEdited(body.steps);
      setMessage(`${body.steps.length} steps drafted. Check every one before approving.`);
    } else {
      setMessage(body?.error ?? "Could not draft steps. Add them by hand.");
    }
    setBusy(false);
  };

  const save = async (approve: boolean) => {
    setBusy(true);
    const error = await onSave(steps, approve);
    if (error) setMessage(error);
    else {
      setEdited(null);
      setMessage(
        approve ? "Approved. Students can now step through this equation." : "Draft saved."
      );
    }
    setBusy(false);
  };

  return (
    <section aria-labelledby="walkthrough-heading" className="mt-4 rounded-[12px] border border-[#E4E2DC] p-3.5">
      <h3 id="walkthrough-heading" className="text-[0.9375rem] font-bold">
        Equation walkthrough
      </h3>
      <p className="mt-1 text-[0.8125rem] text-[#5C646D]">
        {approved
          ? `Approved by ${value?.approvedBy}. Students can see these steps.`
          : "Optional. Students see these steps only after you approve them."}
      </p>

      {steps.map((step, index) => (
        <fieldset key={index} className="mt-3 rounded-[10px] border border-[#ECEAE4] p-3">
          <legend className="px-1 text-[0.8125rem] font-bold">Step {index + 1}</legend>
          <label className="block text-[0.75rem] font-semibold">
            Why this step, in plain words
            <textarea rows={2} className={FIELD} value={step.reason} onChange={(e) => change(index, { reason: e.target.value })} />
          </label>
          <label className="mt-2 block text-[0.75rem] font-semibold">
            Equation in LaTeX
            <input className={`${FIELD} font-mono`} spellCheck={false} value={step.latex} onChange={(e) => change(index, { latex: e.target.value })} />
          </label>
          <StepPreview latex={step.latex} />
          <button type="button" className={`${BUTTON} mt-2`} onClick={() => setEdited(steps.filter((_, i) => i !== index))}>
            Remove step {index + 1}
          </button>
        </fieldset>
      ))}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={BUTTON} disabled={busy} onClick={() => void draft()}>
          Draft with AI
        </button>
        <button type="button" className={BUTTON} disabled={busy || steps.length >= MAX_WALKTHROUGH_STEPS} onClick={() => setEdited([...steps, { reason: "", latex: "" }])}>
          Add step
        </button>
        <button type="button" className={BUTTON} disabled={busy || edited === null} onClick={() => void save(false)}>
          Save draft
        </button>
        <button
          type="button"
          className={BUTTON}
          disabled={busy || approved || steps.length === 0 || invalid || incomplete || !equationVerified}
          onClick={() => void save(true)}
        >
          Approve steps
        </button>
      </div>
      {!equationVerified && steps.length > 0 && (
        <p className="mt-2 text-[0.8125rem] text-[#92400E]">Verify the equation before approving its steps.</p>
      )}
      <p role="status" className="mt-2 text-[0.8125rem] font-semibold text-[#0B5D6B]">
        {message}
      </p>
    </section>
  );
}

function StepPreview({ latex }: { latex: string }) {
  if (!latex.trim()) return null;
  const compiled = compileLatexToMathML(latex, { displayMode: true, annotate: true });
  return compiled.valid ? (
    <div className="mt-2 overflow-x-auto overflow-y-hidden py-1" dangerouslySetInnerHTML={{ __html: compiled.mathml ?? "" }} />
  ) : (
    <p className="mt-2 text-[0.8125rem] font-semibold text-[#991B1B]">This LaTeX does not compile yet.</p>
  );
}
