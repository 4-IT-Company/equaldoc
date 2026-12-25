/**
 * P1-02: Deterministic Formula Risk Highlighter & Structural Summarizer.
 * Zero LLM calls — inspects LaTeX tokens instantaneously in browser and server
 * to alert assistants to visually confusable operators (-, ^, _, \le, \frac)
 * and generate concise plain-English structure previews.
 */

export type FormulaRiskCategory =
  | "corrupted_glyph"
  | "inequality"
  | "fraction"
  | "superscript"
  | "subscript"
  | "minus_sign";

export interface FormulaRiskToken {
  id: string;
  category: FormulaRiskCategory;
  token: string;
  start: number;
  end: number;
  shortLabel: string;
  guidance: string;
}

export interface HighlightSegment {
  text: string;
  riskToken: FormulaRiskToken | null;
}

export interface FormulaRiskAnalysis {
  summary: string;
  tokens: FormulaRiskToken[];
  riskCount: number;
  countsByCategory: Record<FormulaRiskCategory, number>;
}

const RISK_META: Record<
  FormulaRiskCategory,
  { shortLabel: string; guidance: string }
> = {
  corrupted_glyph: {
    shortLabel: "Corrupted glyph",
    guidance:
      "Contains a corrupted PDF character (such as U+0DB1 න or U+FFFD) that must be replaced with valid LaTeX.",
  },
  inequality: {
    shortLabel: "Relation",
    guidance:
      "Symbols such as \\le and \\ge can lose their lower bar in a scanned PDF and read as < or >.",
  },
  fraction: {
    shortLabel: "Fraction",
    guidance:
      "Check that the numerator and denominator are complete and not swapped.",
  },
  superscript: {
    shortLabel: "Superscript (^)",
    guidance:
      "Exponents and upper limits can drop to the baseline or lose digits.",
  },
  subscript: {
    shortLabel: "Subscript (_)",
    guidance:
      "Indices and lower limits of integrals or sums can be swapped.",
  },
  minus_sign: {
    shortLabel: "Minus (-)",
    guidance:
      "Small minus signs in scans can disappear or be read as plus.",
  },
};

function scanFormulaRiskTokens(latex: string): FormulaRiskToken[] {
  const tokens: FormulaRiskToken[] = [];
  const occupied: Array<{ start: number; end: number }> = [];

  const overlaps = (start: number, end: number) =>
    occupied.some((r) => start < r.end && end > r.start);

  const pushMatch = (
    category: FormulaRiskCategory,
    start: number,
    end: number,
    token: string
  ) => {
    if (start >= end || overlaps(start, end)) return;
    occupied.push({ start, end });
    const meta = RISK_META[category];
    tokens.push({
      id: `${category}-${start}-${end}`,
      category,
      token,
      start,
      end,
      shortLabel: meta.shortLabel,
      guidance: meta.guidance,
    });
  };

  // 1. Corrupted PDF glyphs (priority highest)
  for (let i = 0; i < latex.length; i += 1) {
    const code = latex.charCodeAt(i);
    if (
      code === 0x0db1 ||
      code === 0xfffd ||
      (code >= 0xe000 && code <= 0xf8ff)
    ) {
      pushMatch("corrupted_glyph", i, i + 1, latex[i]);
    }
  }

  // 2. Inequalities & relation operators
  const ineqRegex = /\\(?:leq?|geq?|neq|equiv|approx|subseteq?|supseteq?)(?![a-zA-Z])|[<>≤≥≠≡]/g;
  for (const m of latex.matchAll(ineqRegex)) {
    const start = m.index ?? 0;
    pushMatch("inequality", start, start + m[0].length, m[0]);
  }

  // 3. Fractions (\frac, \dfrac, \tfrac, \cfrac)
  const fracRegex = /\\(?:d|t|c)?frac(?![a-zA-Z])/g;
  for (const m of latex.matchAll(fracRegex)) {
    const start = m.index ?? 0;
    pushMatch("fraction", start, start + m[0].length, m[0]);
  }

  // 4. Superscripts (^x or ^{...})
  const supRegex = /\^(?:\{[^{}]*\}|\\[a-zA-Z]+|[a-zA-Z0-9+-])/g;
  for (const m of latex.matchAll(supRegex)) {
    const start = m.index ?? 0;
    pushMatch("superscript", start, start + m[0].length, m[0]);
  }

  // 5. Subscripts (_x or _{...})
  const subRegex = /_(?:\{[^{}]*\}|\\[a-zA-Z]+|[a-zA-Z0-9])/g;
  for (const m of latex.matchAll(subRegex)) {
    const start = m.index ?? 0;
    pushMatch("subscript", start, start + m[0].length, m[0]);
  }

  // 6. Minus signs (-) not inside escape sequence
  for (let i = 0; i < latex.length; i += 1) {
    if (latex[i] !== "-") continue;
    const prev = i > 0 ? latex[i - 1] : "";
    const next = i + 1 < latex.length ? latex[i + 1] : "";
    if (prev === "\\" || next === ">") continue;
    if (!overlaps(i, i + 1)) {
      pushMatch("minus_sign", i, i + 1, "-");
    }
  }

  return tokens.sort((a, b) => a.start - b.start);
}

/** Extracts top-level brace-delimited argument starting at `openIdx` (where latex[openIdx] === '{'). */
function readBraceGroup(
  latex: string,
  openIdx: number
): { content: string; endIdx: number } | null {
  if (openIdx >= latex.length || latex[openIdx] !== "{") return null;
  let depth = 0;
  for (let i = openIdx; i < latex.length; i += 1) {
    if (latex[i] === "{") depth += 1;
    else if (latex[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        return {
          content: latex.slice(openIdx + 1, i),
          endIdx: i + 1,
        };
      }
    }
  }
  return null;
}

function skipWhitespace(str: string, idx: number): number {
  let i = idx;
  while (i < str.length && /\s/.test(str[i])) i += 1;
  return i;
}

function cleanBoundLabel(raw: string): string {
  return raw
    .replace(/\\infty/g, "infinity")
    .replace(/\\alpha/g, "alpha")
    .replace(/\\beta/g, "beta")
    .replace(/\\theta/g, "theta")
    .replace(/\\pi/g, "pi")
    .replace(/\\sigma/g, "sigma")
    .replace(/\\mu/g, "mu")
    .replace(/\\to/g, " to ")
    .replace(/[{}\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFirstFractionArgs(
  latex: string
): { numerator: string; denominator: string } | null {
  const m = /\\(?:d|t|c)?frac(?![a-zA-Z])/.exec(latex);
  if (!m) return null;
  const p1 = skipWhitespace(latex, m.index + m[0].length);
  const g1 = readBraceGroup(latex, p1);
  if (!g1) return null;
  const p2 = skipWhitespace(latex, g1.endIdx);
  const g2 = readBraceGroup(latex, p2);
  if (!g2) return null;
  return { numerator: g1.content, denominator: g2.content };
}

/**
 * Produces a deterministic, concise plain-English summary of a LaTeX expression's
 * mathematical structure for quick human visual inspection & screen-reader fallback.
 */
export function summarizeFormulaStructure(latex: string): string {
  const trimmed = latex.trim();
  if (!trimmed) {
    return "Empty LaTeX expression.";
  }

  let kind = "Math expression";
  if (/\\equiv(?![a-zA-Z])/.test(trimmed) || /\\pmod(?![a-zA-Z])/.test(trimmed)) {
    kind = "Modular congruence";
  } else if (
    /\\(?:leq?|geq?|neq)(?![a-zA-Z])|[<>≤≥≠]/.test(trimmed)
  ) {
    kind = "Inequality";
  } else if (trimmed.includes("=")) {
    kind = "Equation";
  }

  const parts: string[] = [];
  const fracCount = (trimmed.match(/\\(?:d|t|c)?frac(?![a-zA-Z])/g) ?? []).length;
  const firstFrac = extractFirstFractionArgs(trimmed);
  const intCount = (trimmed.match(/\\(?:iiint|iint|oint|int)(?![a-zA-Z])/g) ?? [])
    .length;
  const hasDoubleInt = /\\iint(?![a-zA-Z])/.test(trimmed);
  const hasSum = /\\sum(?![a-zA-Z])/.test(trimmed);
  const hasLim = /\\lim(?![a-zA-Z])/.test(trimmed);
  const hasSqrt = /\\sqrt(?![a-zA-Z])/.test(trimmed);
  const hasExp = /\\exp(?![a-zA-Z])|e\^/.test(trimmed);
  const hasTrig = /\\(?:sin|cos|tan|sec|csc|cot)(?![a-zA-Z])/.test(trimmed);
  const hasVector = /\\(?:nabla|partial|vec|mathbf)(?![a-zA-Z])/.test(trimmed);

  if (fracCount > 0 && firstFrac) {
    const numHasInt = /\\(?:iint|int)(?![a-zA-Z])/.test(firstFrac.numerator);
    const numHasSum = /\\sum(?![a-zA-Z])/.test(firstFrac.numerator);
    const denHasSqrt = /\\sqrt(?![a-zA-Z])/.test(firstFrac.denominator);
    if (numHasInt) {
      parts.push("a fraction with an integral in the numerator");
    } else if (numHasSum) {
      parts.push("a fraction with a sum in the numerator");
    } else if (denHasSqrt) {
      parts.push("a fraction with a square root in the denominator");
    } else if (fracCount > 1) {
      parts.push(`${fracCount} fractions`);
    } else {
      parts.push("a fraction");
    }
  }

  // Definite integral bounds extraction when top-level or explicit
  const definiteIntMatch = /\\int\s*_\{([^{}]{1,20})\}\s*\^\{([^{}]{1,20})\}/.exec(
    trimmed
  );
  if (intCount > 0) {
    if (hasDoubleInt) {
      parts.push("a double integral");
    } else if (definiteIntMatch && intCount === 1) {
      const low = cleanBoundLabel(definiteIntMatch[1]);
      const high = cleanBoundLabel(definiteIntMatch[2]);
      if (low && high && low.length <= 14 && high.length <= 14) {
        parts.push(`a definite integral from ${low} to ${high}`);
      } else {
        parts.push("a definite integral");
      }
    } else if (intCount > 1) {
      parts.push(`${intCount} integrals`);
    } else if (/\\int_/.test(trimmed)) {
      parts.push("a definite integral");
    } else {
      parts.push("an indefinite integral");
    }
  }

  if (hasSum) parts.push("a sum");
  if (hasLim) parts.push("a limit");
  if (hasSqrt && !(firstFrac && /\\sqrt/.test(firstFrac.denominator))) {
    parts.push("a square root");
  }
  if (hasExp) {
    if (/\\exp.*?-|\^\{-[^}]*\}|\^-[a-zA-Z0-9]/.test(trimmed)) {
      parts.push("an exponential with a negative exponent");
    } else {
      parts.push("an exponential");
    }
  }
  if (hasTrig) parts.push("a trigonometric function");
  if (hasVector) parts.push("vectors or derivatives");

  const hasNeg = /(?:^|[^\\])-(?!>)/.test(trimmed);
  // Limits of integrals, sums and products are not exponents or subscripts.
  const withoutLimits = trimmed.replace(
    /(\\(?:iiint|iint|oint|int|sum|prod))\s*(?:\\limits)?(?:\s*[_^]\s*(?:\{[^{}]*\}|\\[a-zA-Z]+|\w)){1,2}/g,
    "$1"
  );
  const hasPow = /\^/.test(withoutLimits);
  const hasSub = /_/.test(withoutLimits);
  if (parts.length === 0) {
    if (hasPow) parts.push("exponents");
    if (hasSub) parts.push("subscripts");
    if (hasNeg) parts.push("a minus sign");
  } else {
    const extras: string[] = [];
    if (hasPow && !parts.some((p) => p.includes("exponent"))) {
      extras.push("exponents");
    }
    if (hasSub && intCount === 0 && !hasSum) extras.push("subscripts");
    if (hasNeg && !parts.some((p) => p.includes("negative"))) {
      extras.push("a minus sign");
    }
    if (extras.length > 0 && parts.length <= 2) {
      parts.push(extras.join(" and "));
    }
  }

  const hasCorrupt = /[\u0DB1\uFFFD\uE000-\uF8FF]/.test(trimmed);
  const body =
    parts.length > 0
      ? `${kind} with ${parts.join(", ")}`
      : `${kind} with no special structure`;

  return hasCorrupt
    ? `${body} (Warning: still contains corrupted PDF characters that must be fixed)`
    : body;
}

/** Splits `latex` into non-overlapping segments mapped to their detected risk tokens. */
export function buildHighlightedLatexSegments(
  latex: string,
  tokens: readonly FormulaRiskToken[]
): HighlightSegment[] {
  if (!latex) return [];
  if (tokens.length === 0) return [{ text: latex, riskToken: null }];

  const segments: HighlightSegment[] = [];
  let cursor = 0;

  for (const tok of tokens) {
    if (tok.start > cursor) {
      segments.push({
        text: latex.slice(cursor, tok.start),
        riskToken: null,
      });
    }
    segments.push({
      text: latex.slice(tok.start, tok.end),
      riskToken: tok,
    });
    cursor = tok.end;
  }

  if (cursor < latex.length) {
    segments.push({
      text: latex.slice(cursor),
      riskToken: null,
    });
  }

  return segments;
}

export function analyzeFormulaRisk(latex: string): FormulaRiskAnalysis {
  const tokens = scanFormulaRiskTokens(latex);
  const countsByCategory: Record<FormulaRiskCategory, number> = {
    corrupted_glyph: 0,
    inequality: 0,
    fraction: 0,
    superscript: 0,
    subscript: 0,
    minus_sign: 0,
  };

  for (const tok of tokens) {
    countsByCategory[tok.category] += 1;
  }

  return {
    summary: summarizeFormulaStructure(latex),
    tokens,
    riskCount: tokens.length,
    countsByCategory,
  };
}
