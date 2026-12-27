/**
 * Equation Walkthrough: a solution broken into steps, each with a plain reason.
 * Students see the steps only after a person has approved them.
 */
export interface WalkthroughStep {
  reason: string;
  latex: string;
}

export interface Walkthrough {
  steps: WalkthroughStep[];
  /** Asked before the steps open, so the student thinks first. Approved with the steps. */
  question?: string;
  /** Name of the reviewer who approved these exact steps; null while a draft. */
  approvedBy: string | null;
}

export const MAX_WALKTHROUGH_STEPS = 12;

/** Accepts stored or client-sent JSON; drops empty or oversized content. */
export function normalizeWalkthrough(raw: unknown): Walkthrough | null {
  if (!raw || typeof raw !== "object") return null;
  const { steps, approvedBy, question } = raw as {
    steps?: unknown;
    approvedBy?: unknown;
    question?: unknown;
  };
  if (!Array.isArray(steps)) return null;
  const clean = steps.slice(0, MAX_WALKTHROUGH_STEPS).flatMap((step) => {
    const { reason, latex } = (step ?? {}) as { reason?: unknown; latex?: unknown };
    const r = typeof reason === "string" ? reason.slice(0, 600) : "";
    const l = typeof latex === "string" ? latex.slice(0, 1000) : "";
    return r.trim() || l.trim() ? [{ reason: r, latex: l }] : [];
  });
  if (clean.length === 0) return null;
  return {
    steps: clean,
    ...(typeof question === "string" && question.trim()
      ? { question: question.trim().slice(0, 300) }
      : {}),
    approvedBy: typeof approvedBy === "string" && approvedBy.trim() ? approvedBy : null,
  };
}

/** The steps a student may see. */
export function approvedSteps(walkthrough: Walkthrough | null | undefined): WalkthroughStep[] {
  return walkthrough?.approvedBy ? walkthrough.steps : [];
}

/** Applies a reviewer edit; steps approved for a different equation stop being approved. */
export function applyItemPatch<
  T extends { latexOrText: string; walkthrough?: Walkthrough | null },
>(item: T, patch: Partial<T>): T {
  const next = { ...item, ...patch };
  const equationChanged =
    patch.latexOrText !== undefined && patch.latexOrText !== item.latexOrText;
  if (equationChanged && patch.walkthrough === undefined && next.walkthrough) {
    next.walkthrough = { ...next.walkthrough, approvedBy: null };
  }
  return next;
}
