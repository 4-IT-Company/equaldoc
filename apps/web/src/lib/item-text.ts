import type { DocumentInspectionItem } from "@/lib/mock-data";

/** The item's description, or an honest note that nobody has written one yet. */
export function describeItem(item: DocumentInspectionItem): string {
  return item.latexOrText.trim() || "This image has no description yet.";
}

/** Draft text for a repeated ornament. Verifying it unchanged means "yes, skip this picture". */
export const ORNAMENT_DRAFT = "Repeated decorative graphic or slide template element.";

/** Under a scanned slide whose text is already on the page, repeating that text would be noise. */
export function describeScan(item: DocumentInspectionItem): string {
  return item.ocrTextBlocks?.length
    ? "Picture of this slide. Its text is written out above."
    : describeItem(item);
}

export function getItemKindLabel(issueType: DocumentInspectionItem["issueType"]): string {
  if (issueType === "formula_omml" || issueType === "formula_bitmap") return "Equation";
  if (issueType === "missing_title") return "Heading";
  if (issueType === "chart_image") return "Chart";
  return "Image";
}
