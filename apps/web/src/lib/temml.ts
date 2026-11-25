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
