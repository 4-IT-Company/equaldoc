import type { DocumentInspectionItem } from "@/lib/mock-data";

/** The item's description, or an honest note that nobody has written one yet. */
export function describeItem(item: DocumentInspectionItem): string {
  return item.latexOrText.trim() || "This image has no description yet.";
}

export function getItemKindLabel(issueType: DocumentInspectionItem["issueType"]): string {
  if (issueType === "formula_omml" || issueType === "formula_bitmap") return "Equation";
  if (issueType === "missing_title") return "Heading";
  if (issueType === "chart_image") return "Chart";
  return "Image";
}
