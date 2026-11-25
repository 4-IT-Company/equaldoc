/**
 * Translates raw backend diagnostic tags (e.g. `suggested_decorative:repeated_template_ornament; vision_error:`)
 * into clear, human-friendly explanations for lecturers, teaching assistants, and peer volunteers.
 */
export function formatHumanQualityNote(rawNote: string | null | undefined): string | null {
  if (!rawNote) return null;
  const trimmed = rawNote.trim();
  if (!trimmed) return null;

  // Preserve already human-written notes (offline sample mode or manual messages)
  const looksLikeRawDiagnostic =
    trimmed.includes("_") ||
    trimmed.includes(":") && trimmed.includes(";") ||
    trimmed.includes("vision_error");

  if (!looksLikeRawDiagnostic) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  const hints: string[] = [];

  if (lower.includes("sinhala_integral_corruption") || lower.includes("u+0db1")) {
    hints.push(
      "Detected a legacy PDF font symbol that may misread integrals — verify the equation carefully against the original slide crop."
    );
  }
  if (lower.includes("repeated_template_ornament") || lower.includes("suggested_decorative")) {
    hints.push(
      "Detected as a repeated slide decoration or header accent — safe to mark as decorative so screen readers skip it."
    );
  }
  if (lower.includes("auto_generated_filename_alt")) {
    hints.push(
      "The source slide used a raw filename as alt text; please provide a clear academic description."
    );
  }
  if (lower.includes("vision_error") && hints.length === 0) {
    hints.push(
      "Automated AI draft was unavailable for this element; enter a concise description manually below."
    );
  }

  if (hints.length > 0) {
    return hints.join(" ");
  }

  // Fallback sanitizer: strip empty `key:` tokens and underscores
  const cleaned = trimmed
    .replace(/\b[a-z_]+:\s*(?=;|$)/gi, "")
    .replace(/;/g, " • ")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || null;
}
