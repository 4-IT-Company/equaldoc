/**
 * Helpers for the `{{math:<element_id>}}` markers the worker leaves in
 * paragraph text where an inline formula sits. Markers must never reach the
 * page or a screen reader as raw text.
 */

export type InlineSegment =
  | { type: "text"; text: string }
  | { type: "math"; id: string; latex: string };

/** How one marker is shown: as math in the sentence, as a pointer to the block below, or dropped. */
export type MarkerResolution =
  | { mode: "inline"; latex: string }
  | { mode: "reference" }
  | null;

export const EQUATION_BELOW_REFERENCE = "(see equation below)";

const MATH_MARKER_RE = /\{\{math:([^}]+)\}\}/g;
/** Worker ids as the old `context_text` wrote them, e.g. `[s7-math-1]`. */
const BRACKETED_MATH_ID_RE = /\[([a-z]?\d+-math-\d+)\]/gi;

export function hasMathMarkers(text: string): boolean {
  return /\{\{math:[^}]+\}\}/.test(text);
}

export function stripMathMarkers(text: string): string {
  return tidySpacing(text.replace(MATH_MARKER_RE, ""));
}

/** Collapses the gaps a removed marker leaves behind. */
function tidySpacing(text: string): string {
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/\s+([.,;:!?)])/g, "$1")
    .replace(/\(\s+/g, "(")
    .trim();
}

/**
 * Splits paragraph text into text and inline-math segments. `resolve` decides
 * per marker; markers it returns null for (no matching formula) are removed.
 */
export function splitInlineMath(
  text: string,
  resolve: (id: string) => MarkerResolution
): { segments: InlineSegment[]; plainText: string } {
  const pieces: InlineSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(MATH_MARKER_RE)) {
    const start = match.index ?? 0;
    if (start > last) pieces.push({ type: "text", text: text.slice(last, start) });
    last = start + match[0].length;

    const id = match[1].trim();
    const resolution = resolve(id);
    if (resolution?.mode === "inline" && resolution.latex.trim()) {
      pieces.push({ type: "math", id, latex: resolution.latex.trim() });
    } else if (resolution?.mode === "reference") {
      pieces.push({ type: "text", text: ` ${EQUATION_BELOW_REFERENCE} ` });
    }
  }
  if (last < text.length) pieces.push({ type: "text", text: text.slice(last) });

  // Merge neighbouring text pieces, then tidy only the spacing a dropped marker left
  const segments: InlineSegment[] = [];
  for (const piece of pieces) {
    const prev = segments[segments.length - 1];
    if (piece.type === "text" && prev?.type === "text") {
      prev.text += piece.text;
    } else {
      segments.push({ ...piece });
    }
  }
  segments.forEach((seg, idx) => {
    if (seg.type !== "text") return;
    let t = seg.text
      .replace(/[ \t]+/g, " ")
      .replace(/\s+([.,;:!?)])/g, "$1")
      .replace(/\(\s+/g, "(");
    if (idx === 0) t = t.trimStart();
    if (idx === segments.length - 1) t = t.trimEnd();
    seg.text = t;
  });
  const cleaned = segments.filter((s) => s.type === "math" || s.text.length > 0);

  const plainText = tidySpacing(
    cleaned.map((s) => (s.type === "text" ? s.text : s.latex)).join("")
  );
  return { segments: cleaned, plainText };
}

/**
 * Cleans an issue's context caption: `{{math:id}}` or `[id]` becomes the
 * item's own LaTeX when the id is its own, and is dropped otherwise.
 */
export function cleanMathCaption(
  caption: string,
  own?: { elementId?: string | null; latex?: string | null }
): string {
  if (!caption) return caption;
  if (!hasMathMarkers(caption) && !/\[[a-z]?\d+-math-\d+\]/i.test(caption)) {
    return caption;
  }
  const swap = (_: string, id: string) =>
    own?.elementId && own.elementId === id.trim() ? (own.latex ?? "").trim() : "";
  return tidySpacing(
    caption.replace(MATH_MARKER_RE, swap).replace(BRACKETED_MATH_ID_RE, swap)
  );
}
