import type { DocumentInspectionItem } from "@/lib/mock-data";

export type ScanTextBlock = NonNullable<DocumentInspectionItem["ocrTextBlocks"]>[number];

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * The blocks of a scanned slide after a reviewer edited its text, one block per line.
 * A line keeps the type of the original block it came from.
 */
export function scanBlocksFromText(
  text: string,
  original: readonly ScanTextBlock[]
): ScanTextBlock[] {
  if (squash(text) === squash(original.map((block) => block.text).join("\n"))) return [...original];
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  return lines.map((line, index) => {
    const same = original.find((block) => squash(block.text) === squash(line));
    const type =
      same?.type ??
      (lines.length === original.length ? original[index].type : undefined) ??
      (/\\[a-zA-Z]+/.test(line) ? "formula" : "paragraph");
    return { type, text: line };
  });
}

/** Students must get the text the reviewer approved, not the first machine reading of the scan. */
export function withReviewedScanText(item: DocumentInspectionItem): DocumentInspectionItem {
  if (!item.ocrTextBlocks?.length || !item.latexOrText.trim()) return item;
  return { ...item, ocrTextBlocks: scanBlocksFromText(item.latexOrText, item.ocrTextBlocks) };
}
