/**
 * Redacts query-string `key=...` or sensitive Gemini URL tokens from historical
 * or error-derived diagnostic strings before persisting or displaying in UI.
 */
export function sanitizeQualityNote(rawNote: string | null | undefined): string | null {
  if (!rawNote) return null;
  const trimmed = rawNote.trim();
  if (!trimmed) return null;

  const redacted = trimmed
    .replace(/([?&]key=)[^&\s'"\n]+/gi, "$1[REDACTED]")
    .replace(
      /vision_error:[^\n;]*generativelanguage\.googleapis\.com[^\n;]*/gi,
      "vision_error:http_503"
    );

  return redacted;
}

/**
 * Translates raw backend diagnostic tags (e.g. `suggested_decorative:repeated_template_ornament; vision_error:`)
 * into clear, human-friendly explanations for lecturers, teaching assistants, and peer volunteers.
 */
export function formatHumanQualityNote(rawNote: string | null | undefined): string | null {
  const sanitized = sanitizeQualityNote(rawNote);
  if (!sanitized) return null;
  const trimmed = sanitized;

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

  if (lower.includes("sinhala_integral_corruption") || lower.includes("u+0db1") || trimmed.includes("න")) {
    hints.push(
      "Detected corrupted PDF integral symbol (Sinhala U+0DB1 'න') — verify the equation carefully against the original slide crop."
    );
  }
  if (lower.includes("replacement_char") || lower.includes("u+fffd")) {
    hints.push(
      "Detected unreadable Unicode replacement characters (U+FFFD) from broken PDF font mapping."
    );
  }
  if (lower.includes("private_use_area")) {
    hints.push(
      "Detected Private Use Area (U+E000..F8FF) glyphs where math symbols fail screen-reader pronunciation."
    );
  }
  if (lower.includes("linear_alt") || lower.includes("linearized_alt")) {
    hints.push(
      "Detected non-navigable linearized PDF /Alt text lacking MathML term structure."
    );
  }
  if (lower.includes("image_only") || lower.includes("scanned_page")) {
    hints.push(
      "Detected full-page scanned image with no selectable text layer; review heading and summary description carefully."
    );
  }
  if (
    lower.includes("repeated_template_ornament") ||
    lower.includes("suggested_decorative") ||
    lower.includes("vision_ornament")
  ) {
    hints.push(
      "Detected as a repeated or ornamental slide decoration — safe to mark as decorative so screen readers skip it."
    );
  }
  if (lower.includes("auto_generated_filename_alt")) {
    hints.push(
      "The source slide used a raw filename as alt text; please provide a clear academic description."
    );
  }
  if (lower.includes("vision_error:quota_exceeded") && hints.length === 0) {
    hints.push(
      "The AI limit was reached before this image was described. Write a short description below, or ask for the missing drafts again."
    );
  }
  if (/vision_error:(timeout|time_limit)/.test(lower) && hints.length === 0) {
    hints.push(
      "The AI took too long to describe this image. Write a short description below, or ask for the missing drafts again."
    );
  }
  if (lower.includes("vision_error") && hints.length === 0) {
    hints.push(
      "The AI could not describe this image. Write a short description below."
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
