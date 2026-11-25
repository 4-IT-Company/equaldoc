import temml from "temml";

export interface MathCompileResult {
  valid: boolean;
  mathml: string | null;
  latex: string;
  error: string | null;
}

export interface CompileMathOptions {
  displayMode?: boolean;
  annotate?: boolean;
}

/**
 * Deterministic LaTeX -> Presentation MathML compiler & validator (SSOT ADR-002).
 * Shared identically between Node.js Route Handlers and Client live preview.
 *
 * Uses `throwOnError: true` to strictly reject malformed LaTeX drafts and
 * `annotate: true` to emit `<annotation encoding="application/x-tex">` for
 * accessible Copy LaTeX and NVDA + MathCAT workflows (SSOT Section 11.3).
 */
export function compileLatexToMathML(
  latex: string,
  options: CompileMathOptions = {}
): MathCompileResult {
  const trimmed = latex.trim();
  if (!trimmed) {
    return {
      valid: false,
      mathml: null,
      latex: trimmed,
      error: "LaTeX expression cannot be empty.",
    };
  }

  try {
    const mathml = temml.renderToString(trimmed, {
      displayMode: options.displayMode ?? true,
      annotate: options.annotate ?? true,
      throwOnError: true,
      xml: true,
      strict: false,
    });

    return {
      valid: true,
      mathml,
      latex: trimmed,
      error: null,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown Temml compilation error";

    return {
      valid: false,
      mathml: null,
      latex: trimmed,
      error: message,
    };
  }
}

/**
 * Generates a readable spoken English preview approximating NVDA + MathCAT
 * speech output so sighted reviewers & students can inspect how expressions read aloud.
 */
export function buildMathCatSpeechPreview(latex: string): string {
  let cleaned = latex
    .replace(/\\iint_\{([^}]+)\}/g, "double integral over $1 of ")
    .replace(/\\int_\{([^}]+)\}\^\{([^}]+)\}/g, "integral from $1 to $2 of ")
    .replace(/\\sum_\{([^}]+)\}\^\{([^}]+)\}/g, "sum from $1 to $2 of ")
    .replace(/\\lim_\{([^}]+)\}/g, "limit as $1 of ")
    .replace(/\\exp/g, "exp")
    .replace(/\\sqrt\{([^}]+)\}/g, "square root of $1, end root")
    .replace(/\\pmod\{([^}]+)\}/g, " mod $1 ")
    .replace(/\\equiv/g, " is congruent to ")
    .replace(/\\cdot/g, " times ")
    .replace(/\\to/g, " approaches ")
    .replace(/\\infty/g, "infinity")
    .replace(/\\sigma/g, "sigma")
    .replace(/\\mu/g, "mu")
    .replace(/\\pi/g, "pi")
    .replace(/\\theta/g, "theta")
    .replace(/\\alpha/g, "alpha")
    .replace(/\\beta/g, "beta")
    .replace(/\\Delta/g, "delta ")
    .replace(/\\oplus/g, " XOR ")
    .replace(/\\bullet/g, " times ")
    .replace(/\\cos/g, " cosine ")
    .replace(/\\sin/g, " sine ")
    .replace(/\\left|\\right|\\bigl|\\bigr|\\quad|\\,|\\;/g, " ");

  cleaned = cleaned
    .replace(/\^2/g, " squared")
    .replace(/\^\{([^}]+)\}/g, " to the power of $1")
    .replace(/_\{([^}]+)\}/g, " sub $1")
    .replace(/_([a-zA-Z0-9])\^\*/g, " sub $1 star")
    .replace(/([a-zA-Z0-9])\^\*/g, "$1 star")
    .replace(/_([a-zA-Z0-9])/g, " sub $1");

  // Resolve innermost \frac{num}{den} passes cleanly even when nested or beside symbols
  for (let pass = 0; pass < 3; pass += 1) {
    cleaned = cleaned.replace(
      /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
      "($1) over ($2)"
    );
  }

  cleaned = cleaned
    .replace(/\\frac\s*/g, "")
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .replace(/=/g, " equals ")
    .replace(/\+/g, " plus ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || "Empty expression";
}
