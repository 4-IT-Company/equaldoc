import type { DocumentInspectionItem } from "@/lib/mock-data";

/** The item's description, or an honest note that nobody has written one yet. */
export function describeItem(item: DocumentInspectionItem): string {
  return item.latexOrText.trim() || "This image has no description yet.";
}
