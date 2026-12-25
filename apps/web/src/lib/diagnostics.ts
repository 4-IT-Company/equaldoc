import type { DocumentInspectionItem } from "@/lib/mock-data";
import { formatHumanQualityNote } from "@/lib/quality-notes";
import { isFormulaIssue } from "@/types/database";

export type DiagnosticTier = "corrupted" | "needs_fix" | "verified";

export interface IssueDiagnosticClassification {
  tier: DiagnosticTier;
  badgeLabel: string;
  reasonSummary: string;
}

export interface DeckDiagnosticSummary {
  corruptedCount: number;
  needsFixCount: number;
  verifiedCount: number;
  totalCount: number;
  corruptedGlyphCount: number;
  imageOnlyCount: number;
  failedCompileCount: number;
}

const CORRUPTED_NOTE_PATTERN =
  /u\+0db1|න|sinhala|u\+fffd|replacement_char|private_use_area|linear_alt|linearized_alt|corrupted/i;

const CORRUPTED_GLYPH_TAG_LABELS: Record<string, string> = {
  "sinhala_integral_corruption_U+0DB1": "Integral sign corrupted into Sinhala 'න' (U+0DB1)",
  "replacement_char_U+FFFD": "Unreadable character U+FFFD in the PDF text layer",
  private_use_area_glyph: "Broken Private Use Area math glyph (U+E000..F8FF)",
  linearized_long_alt: "Long linear /Alt text cannot be explored term by term in a screen reader",
};

function describeCorruptedGlyphs(glyphs: readonly string[]): string {
  const mapped = glyphs.map((g) => CORRUPTED_GLYPH_TAG_LABELS[g] ?? g);
  return mapped.join("; ");
}

/**
 * Classifies any inspected element into strict diagnostic buckets
 * (`Corrupted` vs `Needs Fix` vs `Clean / Verified`) compatible with both
 * current FastAPI worker output and future Rayka pdf_parser enhancements.
 */
export function classifyIssueDiagnostic(
  item: DocumentInspectionItem
): IssueDiagnosticClassification {
  if (item.status === "verified") {
    return {
      tier: "verified",
      badgeLabel: "Clean",
      reasonSummary: "Verified and ready in the accessible reader.",
    };
  }

  const glyphs = item.corruptedGlyphs ?? [];
  const rawNote = item.qualityNote ?? "";
  const humanNote = formatHumanQualityNote(rawNote);

  if (
    item.diagnosticTier === "corrupted" ||
    item.issueType === "image_only_slide" ||
    !item.temmlCompilePassed ||
    glyphs.length > 0 ||
    CORRUPTED_NOTE_PATTERN.test(rawNote)
  ) {
    let reasonSummary = humanNote;
    if (!reasonSummary) {
      if (glyphs.length > 0) {
        reasonSummary = describeCorruptedGlyphs(glyphs);
      } else if (item.issueType === "image_only_slide") {
        reasonSummary =
          "Full-page scan with no text, so a screen reader cannot read it.";
      } else if (!item.temmlCompilePassed) {
        reasonSummary =
          "The draft LaTeX does not compile and must be edited.";
      } else {
        reasonSummary =
          "The source element is corrupted and must be fixed before publishing.";
      }
    }

    return {
      tier: "corrupted",
      badgeLabel: "Corrupted",
      reasonSummary,
    };
  }

  let needsFixReason = humanNote;
  if (!needsFixReason) {
    if (item.issueType === "chart_image") {
      needsFixReason =
        "This chart has no verified data table and alt text yet.";
    } else if (isFormulaIssue(item.issueType)) {
      needsFixReason =
        "This equation must be checked side by side with the original.";
    } else if (item.issueType === "missing_title") {
      needsFixReason =
        "This slide has no verified heading yet.";
    } else {
      needsFixReason =
        "This figure has no verified alt text yet.";
    }
  }

  return {
    tier: "needs_fix",
    badgeLabel: item.status === "flagged_by_student" ? "Flagged • Needs Fix" : "Needs Fix",
    reasonSummary: needsFixReason,
  };
}

export function summarizeDeckDiagnostics(
  items: readonly DocumentInspectionItem[]
): DeckDiagnosticSummary {
  let corruptedCount = 0;
  let needsFixCount = 0;
  let verifiedCount = 0;
  let corruptedGlyphCount = 0;
  let imageOnlyCount = 0;
  let failedCompileCount = 0;

  for (const item of items) {
    const cls = classifyIssueDiagnostic(item);
    if (cls.tier === "verified") {
      verifiedCount += 1;
      continue;
    }
    if (cls.tier === "corrupted") {
      corruptedCount += 1;
      if (
        (item.corruptedGlyphs?.length ?? 0) > 0 ||
        CORRUPTED_NOTE_PATTERN.test(item.qualityNote ?? "")
      ) {
        corruptedGlyphCount += 1;
      }
      if (item.issueType === "image_only_slide") {
        imageOnlyCount += 1;
      }
      if (!item.temmlCompilePassed) {
        failedCompileCount += 1;
      }
    } else {
      needsFixCount += 1;
    }
  }

  return {
    corruptedCount,
    needsFixCount,
    verifiedCount,
    totalCount: items.length,
    corruptedGlyphCount,
    imageOnlyCount,
    failedCompileCount,
  };
}
