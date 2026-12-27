import type { DocumentInspectionItem } from "@/lib/mock-data";
import { isFormulaIssue } from "@/types/database";

type CheckableItem = Pick<
  DocumentInspectionItem,
  "issueType" | "status" | "temmlCompilePassed" | "ocrTextBlocks"
>;

/** A scanned slide whose equations were read as page text, so they have no item of their own. */
export function isScanWithEquation(
  item: Pick<DocumentInspectionItem, "issueType" | "ocrTextBlocks">
): boolean {
  return (
    item.issueType === "image_only_slide" &&
    (item.ocrTextBlocks ?? []).some((block) => block.type === "formula")
  );
}

/** True while an equation on this item has not been checked by a person. Blocks publishing. */
export function hasUncheckedEquation(item: CheckableItem): boolean {
  if (isFormulaIssue(item.issueType)) {
    return item.status !== "verified" || item.temmlCompilePassed === false;
  }
  return isScanWithEquation(item) && item.status !== "verified";
}

/** Items students would get unchecked. They do not block publishing, but must be labelled. */
export function uncheckedNonEquations<
  T extends CheckableItem & Pick<DocumentInspectionItem, "isDecorative">,
>(items: readonly T[]): T[] {
  return items.filter(
    (item) =>
      !item.isDecorative &&
      item.status !== "verified" &&
      !isFormulaIssue(item.issueType) &&
      !isScanWithEquation(item)
  );
}
