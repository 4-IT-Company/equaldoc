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

const SPOKEN_COMMANDS: Record<string, string> = {
  equiv: "is congruent to",
  approx: "is about",
  neq: "is not equal to",
  ne: "is not equal to",
  leq: "is at most",
  le: "is at most",
  geq: "is at least",
  ge: "is at least",
  mid: "divides",
  bmod: "mod",
  cdot: "times",
  times: "times",
  bullet: "times",
  oplus: "XOR",
  to: "approaches",
  infty: "infinity",
  varphi: "phi",
  Delta: "delta",
  cos: "cosine",
  sin: "sine",
  ln: "natural log of",
  log: "log of",
  ...Object.fromEntries(
    ["exp", "phi", "sigma", "mu", "pi", "theta", "alpha", "beta", "gamma", "lambda"].map(
      (name) => [name, name]
    )
  ),
};

/**
 * Generates a readable spoken English preview approximating NVDA + MathCAT
 * speech output so sighted reviewers & students can inspect how expressions read aloud.
 */
export function buildMathCatSpeechPreview(latex: string): string {
  let cleaned = latex
    .replace(/\\(?:operatorname|mathrm|text)\*?\{([^{}]*)\}/g, " $1 ")
    .replace(/\\(?:left|right|bigl?|bigr|Bigl?|Bigr|displaystyle|quad|qquad)(?![a-zA-Z])|\\[,;:! ]/g, " ")
    .replace(/\\iint_\{([^}]+)\}/g, "double integral over $1 of ")
    .replace(/\\int_\{([^}]+)\}\^\{([^}]+)\}/g, "integral from $1 to $2 of ")
    .replace(/\\sum_\{([^}]+)\}\^\{([^}]+)\}/g, "sum from $1 to $2 of ")
    .replace(/\\prod_\{([^}]+)\}\^\{([^}]+)\}/g, "product from $1 to $2 of ")
    .replace(/\\sum_\{([^}]+)\}/g, "sum over $1 of ")
    .replace(/\\prod_\{([^}]+)\}/g, "product over $1 of ")
    .replace(/\\lim_\{([^}]+)\}/g, "limit as $1 of ")
    .replace(/\\vec\{([^}]+)\}/g, " vector $1 ")
    .replace(/\\pmod\s*\{([^}]+)\}/g, " mod $1 ")
    .replace(/\\([a-zA-Z]+)/g, (whole, name: string) =>
      name in SPOKEN_COMMANDS ? ` ${SPOKEN_COMMANDS[name]} ` : whole
    );

  cleaned = cleaned
    .replace(/\^(?:2(?!\d)|\{2\})/g, " squared ")
    .replace(/\^\{([^}]+)\}/g, " to the power of $1 ")
    .replace(/_\{([^}]+)\}/g, " sub $1 ")
    .replace(/_([a-zA-Z0-9])\^\*/g, " sub $1 star ")
    .replace(/([a-zA-Z0-9])\^\*/g, "$1 star ")
    .replace(/_([a-zA-Z0-9])/g, " sub $1 ")
    .replace(/\^([a-zA-Z0-9])/g, " to the power of $1 ");

  // Innermost first, so a fraction inside a root is resolved before the root itself
  for (let pass = 0; pass < 4; pass += 1) {
    cleaned = cleaned
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1) over ($2)")
      .replace(/\\sqrt\{([^{}]+)\}/g, " square root of $1, end root ");
  }

  cleaned = cleaned
    .replace(/\((\w+)\) over /g, "$1 over ")
    .replace(/ over \((\w+)\)/g, " over $1")
    .replace(/\\frac\s*/g, "")
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .replace(/=/g, " equals ")
    .replace(/\+/g, " plus ")
    .replace(/-/g, " minus ")
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/ ([),])/g, "$1")
    .trim();

  return cleaned || "Empty expression";
}
