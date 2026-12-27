import type { DocumentInspectionItem } from "@/lib/mock-data";
import { withReviewedScanText } from "@/lib/scan-text";
import { isFormulaIssue } from "@/types/database";
import {
  splitInlineMath,
  stripMathMarkers,
  type InlineSegment,
  type MarkerResolution,
} from "@/lib/inline-math";
import {
  flattenLists,
  nestListItems,
  type FlatListItem,
  type ReaderList,
} from "@/lib/reader-lists";
import type { SlideBlock, SlideDocument } from "@/types/worker";

export type UnifiedReaderBlock =
  | { kind: "subheading"; id: string; text: string }
  | {
      kind: "paragraph";
      id: string;
      /** Plain fallback with no markers (inline math as LaTeX) */
      text: string;
      /** Text and inline-math segments in reading order */
      segments: InlineSegment[];
    }
  | { kind: "list"; id: string; lists: ReaderList[] }
  | {
      kind: "table";
      id: string;
      headers: string[];
      rows: string[][];
    }
  | { kind: "formula_item"; id: string; item: DocumentInspectionItem }
  | { kind: "clean_math"; id: string; latex: string }
  | { kind: "visual_item"; id: string; item: DocumentInspectionItem }
  | { kind: "clean_figure"; id: string; altText: string }
  | { kind: "image_only_item"; id: string; item: DocumentInspectionItem; pictureShown?: boolean };

export interface UnifiedSlideSection {
  slideNumber: number;
  title: string;
  sectionId: string;
  headingId: string;
  titleItem?: DocumentInspectionItem;
  blocks: UnifiedReaderBlock[];
  speakerNotes: string | null;
  hasFormula: boolean;
  hasTable: boolean;
  hasFlagged: boolean;
  hasVerifiedItem: boolean;
  isCleanSlide: boolean;
}

export type UnifiedSlideReaderModel =
  | { mode: "full_slides"; slides: UnifiedSlideSection[] }
  | { mode: "legacy_items" };

const UUID_PREFIX_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-(.+)$/i;

function extractWorkerSuffix(rawId: string | undefined, docId: string): string | null {
  if (!rawId) return null;
  if (rawId.startsWith(`${docId}-`)) {
    return rawId.slice(docId.length + 1);
  }
  const uuidMatch = UUID_PREFIX_RE.exec(rawId);
  if (uuidMatch) return uuidMatch[1];
  return rawId;
}

function itemMatchesBlock(
  item: DocumentInspectionItem,
  blockElementId: string,
  docId: string
): boolean {
  if (item.workerElementId && item.workerElementId === blockElementId) {
    return true;
  }
  const origSuffix = extractWorkerSuffix(item.originalElementId, docId);
  if (origSuffix === blockElementId) return true;
  const idSuffix = extractWorkerSuffix(item.id, docId);
  if (idSuffix === blockElementId) return true;
  return false;
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

function appendItemAsBlock(
  blocks: UnifiedReaderBlock[],
  item: DocumentInspectionItem,
  slideNumber: number
): void {
  if (item.isDecorative) return;
  if (isFormulaIssue(item.issueType)) {
    blocks.push({ kind: "formula_item", id: `item-${item.id}`, item });
    return;
  }
  if (item.issueType === "image_only_slide") {
    blocks.push({ kind: "image_only_item", id: `item-${item.id}`, item });
    return;
  }
  if (item.issueType === "missing_title") {
    // Missing title is already promoted as the slide heading
    return;
  }
  blocks.push({ kind: "visual_item", id: `item-${item.id}`, item });
  void slideNumber;
}

interface ListRun {
  items: FlatListItem[];
  /** Equation cards that belong to the run; shown after it so the list stays whole. */
  after: UnifiedReaderBlock[];
}

function listFieldsOf(block: SlideBlock): Omit<FlatListItem, "id" | "text" | "segments"> | null {
  if (typeof block.list_level !== "number") return null;
  return {
    level: Math.max(0, block.list_level),
    ordered: Boolean(block.list_ordered),
    marker: block.list_marker ?? null,
    start: block.list_start ?? null,
  };
}

function flushListRun(run: ListRun, blocks: UnifiedReaderBlock[]): void {
  const { items, after } = run;
  if (items.length === 1 && !items[0].ordered) {
    // "List with 1 item" adds noise and no structure
    const [only] = items;
    blocks.push({ kind: "paragraph", id: only.id, text: only.text, segments: only.segments });
  } else if (items.length > 0) {
    blocks.push({ kind: "list", id: `list-${items[0].id}`, lists: nestListItems(items) });
  }
  blocks.push(...after);
  run.items = [];
  run.after = [];
}

/**
 * Unifies full `SlideDocument[]` AST reading order with remediated/verified
 * `DocumentInspectionItem[]` records so /read and Export HTML5 present complete
 * lecture slides rather than issue-only excerpts. Falls back to `legacy_items`
 * when a deck has no persisted `slides_json` (such as the static public showcase).
 */
export function buildUnifiedSlideReaderModel(params: {
  docId: string;
  slides: readonly SlideDocument[];
  items: readonly DocumentInspectionItem[];
}): UnifiedSlideReaderModel {
  const { docId, slides } = params;
  const items = params.items.map(withReviewedScanText);
  if (!Array.isArray(slides) || slides.length === 0) {
    return { mode: "legacy_items" };
  }

  const orderedSlides = [...slides].sort(
    (a, b) => a.slide_index - b.slide_index
  );
  const itemsBySlide = new Map<number, DocumentInspectionItem[]>();
  const decorativeHashes = new Set<string>();

  for (const item of items) {
    if (item.isDecorative && item.imageSha256) {
      decorativeHashes.add(item.imageSha256);
    }
    const list = itemsBySlide.get(item.slideNumber) ?? [];
    list.push(item);
    itemsBySlide.set(item.slideNumber, list);
  }

  const consumedItemIds = new Set<string>();
  const sections: UnifiedSlideSection[] = [];

  for (const slide of orderedSlides) {
    const slideNum = slide.slide_index;
    const slideItems = itemsBySlide.get(slideNum) ?? [];

    const titleItem = slideItems.find((i) => i.issueType === "missing_title");
    if (titleItem) consumedItemIds.add(titleItem.id);

    const imageOnlyItem = slideItems.find(
      (i) => i.issueType === "image_only_slide"
    );
    if (imageOnlyItem) consumedItemIds.add(imageOnlyItem.id);

    const resolvedTitle =
      (titleItem && !titleItem.isDecorative && titleItem.latexOrText.trim()) ||
      slide.title_text?.trim() ||
      slide.title_candidate?.trim() ||
      `Slide ${slideNum}`;
    const normalizedTitle = normalizeText(resolvedTitle);

    const blocks: UnifiedReaderBlock[] = [];
    const inlineFormulaItems: DocumentInspectionItem[] = [];
    let skippedPrimaryHeading = false;
    const run: ListRun = { items: [], after: [] };
    // Top-level numbering continues when an equation on its own line splits a numbered list
    let numbered = 0;

    for (const block of slide.blocks ?? []) {
      const bType = block.block_type;
      const listFields = listFieldsOf(block);
      if (!listFields || bType !== "paragraph") flushListRun(run, blocks);
      if (!listFields) numbered = 0;
      else if (listFields.level === 0) {
        numbered = listFields.ordered ? (listFields.start ?? numbered + 1) : 0;
      }

      if (bType === "heading") {
        const text = stripMathMarkers(block.text ?? "");
        if (!text) continue;
        const isPrimaryId =
          block.element_id === `s${slideNum}-title` ||
          block.element_id === `p${slideNum}-title` ||
          block.element_id.endsWith("-title");
        if (
          !skippedPrimaryHeading &&
          (isPrimaryId || normalizeText(text) === normalizedTitle)
        ) {
          skippedPrimaryHeading = true;
          continue;
        }
        blocks.push({
          kind: "subheading",
          id: `blk-${slideNum}-${block.element_id}`,
          text,
        });
        continue;
      }

      if (bType === "paragraph") {
        const rawText = String(block.text ?? "").trim();
        // Same rule as the worker: a formula with words/digits around it sits in the sentence
        const strippedSurrounding = stripMathMarkers(rawText);
        const hasSurroundingText = /[\p{L}\p{N}]/u.test(strippedSurrounding);
        const markerIds = Array.from(
          new Set([
            ...(Array.isArray(block.inline_math_ids) ? block.inline_math_ids : []),
            ...Array.from(rawText.matchAll(/\{\{math:([^}]+)\}\}/g), (m: RegExpMatchArray) =>
              m[1].trim()
            ),
          ])
        );

        const resolutions = new Map<string, MarkerResolution>();
        const formulaBlocksAfter: UnifiedReaderBlock[] = [];
        for (const mathId of markerIds) {
          const matched = slideItems.find(
            (i) =>
              !consumedItemIds.has(i.id) && itemMatchesBlock(i, mathId, docId)
          );
          if (!matched) {
            resolutions.set(mathId, null);
            continue;
          }
          consumedItemIds.add(matched.id);
          if (matched.isDecorative) {
            resolutions.set(mathId, null);
            continue;
          }
          const latex = matched.latexOrText.trim();
          const isInline =
            matched.isInline ??
            (matched.displayMode ? matched.displayMode === "inline" : hasSurroundingText);
          // Only verified inline formulas move into the sentence; drafts and flagged
          // ones keep their block so the status badge and Flag Element stay reachable
          if (isInline && hasSurroundingText && latex && matched.status === "verified") {
            resolutions.set(mathId, { mode: "inline", latex });
            inlineFormulaItems.push(matched);
          } else {
            resolutions.set(mathId, { mode: "reference" });
            formulaBlocksAfter.push({
              kind: "formula_item",
              id: `item-${matched.id}`,
              item: matched,
            });
          }
        }

        const { segments, plainText } = splitInlineMath(
          rawText,
          (id) => resolutions.get(id) ?? null
        );
        // Only emit the paragraph when real words surround the markers; pure-formula
        // lines with draft items render only their interactive formula cards below.
        if (hasSurroundingText && plainText && listFields) {
          const startsRun = run.items.length === 0;
          run.items.push({
            id: `blk-${slideNum}-${block.element_id}`,
            text: plainText,
            segments,
            ...listFields,
            start:
              listFields.start ??
              (startsRun && listFields.ordered && listFields.level === 0 ? numbered : null),
          });
          run.after.push(...formulaBlocksAfter);
          continue;
        }
        if (hasSurroundingText && plainText) {
          blocks.push({
            kind: "paragraph",
            id: `blk-${slideNum}-${block.element_id}`,
            text: plainText,
            segments,
          });
        }
        blocks.push(...formulaBlocksAfter);
        continue;
      }

      if (bType === "list") {
        const cleanItems = Array.isArray(block.items)
          ? block.items
              .map((line: string) => stripMathMarkers(String(line ?? "")))
              .filter((line: string) => line.length > 0)
          : [];
        if (cleanItems.length > 0) {
          const id = `blk-${slideNum}-${block.element_id}`;
          blocks.push({
            kind: "list",
            id,
            lists: nestListItems(
              cleanItems.map((text: string, idx: number) => ({
                id: `${id}-${idx}`,
                text,
                segments: [{ type: "text", text }],
                level: 0,
                ordered: false,
                marker: null,
                start: null,
              }))
            ),
          });
        }
        continue;
      }

      if (bType === "table") {
        const headers = Array.isArray(block.headers)
          ? block.headers.map((h: string) => String(h ?? "").trim())
          : [];
        if (headers.length > 0) {
          blocks.push({
            kind: "table",
            id: `blk-${slideNum}-${block.element_id}`,
            headers,
            rows: Array.isArray(block.rows) ? block.rows : [],
          });
        }
        continue;
      }

      if (bType === "math_block") {
        const matched = slideItems.find(
          (i) =>
            !consumedItemIds.has(i.id) &&
            itemMatchesBlock(i, block.element_id, docId)
        );
        if (matched) {
          consumedItemIds.add(matched.id);
          if (!matched.isDecorative) {
            blocks.push({
              kind: "formula_item",
              id: `item-${matched.id}`,
              item: matched,
            });
          }
        } else if (block.latex && block.latex.trim().length > 0) {
          blocks.push({
            kind: "clean_math",
            id: `blk-${slideNum}-${block.element_id}`,
            latex: block.latex.trim(),
          });
        }
        continue;
      }

      if (bType === "image" || bType === "chart") {
        if (
          block.is_decorative ||
          (block.image_sha256 && decorativeHashes.has(block.image_sha256))
        ) {
          const decorativeMatch = slideItems.find(
            (i) =>
              !consumedItemIds.has(i.id) &&
              itemMatchesBlock(i, block.element_id, docId)
          );
          if (decorativeMatch) consumedItemIds.add(decorativeMatch.id);
          continue;
        }

        const matched = slideItems.find(
          (i) =>
            !consumedItemIds.has(i.id) &&
            itemMatchesBlock(i, block.element_id, docId)
        );
        if (matched) {
          consumedItemIds.add(matched.id);
          if (!matched.isDecorative) {
            blocks.push({
              // An equation saved as a picture is read as an equation, never as its code
              kind: isFormulaIssue(matched.issueType) ? "formula_item" : "visual_item",
              id: `item-${matched.id}`,
              item: matched,
            });
          }
          continue;
        }

        if (imageOnlyItem && !block.alt_text?.trim()) {
          // Scanned page render is represented cleanly via `imageOnlyItem` + OCR blocks
          continue;
        }

        if (block.alt_text && block.alt_text.trim().length > 0) {
          blocks.push({
            kind: "clean_figure",
            id: `blk-${slideNum}-${block.element_id}`,
            altText: block.alt_text.trim(),
          });
        }
      }
    }

    flushListRun(run, blocks);

    if (imageOnlyItem && !imageOnlyItem.isDecorative) {
      const hasOcrBlocks =
        Array.isArray(imageOnlyItem.ocrTextBlocks) &&
        imageOnlyItem.ocrTextBlocks.length > 0;
      const normalizedImageOnlyText = normalizeText(imageOnlyItem.latexOrText);
      const duplicatesVisualAlt =
        !hasOcrBlocks &&
        normalizedImageOnlyText.length > 0 &&
        blocks.some(
          (b) =>
            (b.kind === "visual_item" &&
              normalizeText(b.item.latexOrText) === normalizedImageOnlyText) ||
            (b.kind === "clean_figure" &&
              normalizeText(b.altText) === normalizedImageOnlyText)
        );
      if (!duplicatesVisualAlt) {
        blocks.push({
          kind: "image_only_item",
          id: `item-${imageOnlyItem.id}`,
          item: imageOnlyItem,
          pictureShown: slideItems.some(
            (i) =>
              i.id !== imageOnlyItem.id &&
              !i.isDecorative &&
              Boolean(i.imageSha256) &&
              i.imageSha256 === imageOnlyItem.imageSha256
          ),
        });
      }
    }

    // Residual items belonging to this slide (e.g., figure regions not present in `slide.blocks`)
    for (const item of slideItems) {
      if (consumedItemIds.has(item.id)) continue;
      consumedItemIds.add(item.id);
      appendItemAsBlock(blocks, item, slideNum);
    }

    const slideRelatedItems: DocumentInspectionItem[] = [
      ...(titleItem ? [titleItem] : []),
      ...inlineFormulaItems,
      ...blocks.flatMap((b) =>
        b.kind === "formula_item" ||
        b.kind === "visual_item" ||
        b.kind === "image_only_item"
          ? [b.item]
          : []
      ),
    ];

    const hasFormula = blocks.some(
      (b) =>
        b.kind === "formula_item" ||
        b.kind === "clean_math" ||
        (b.kind === "paragraph" &&
          b.segments.some((seg) => seg.type === "math")) ||
        (b.kind === "list" &&
          flattenLists(b.lists).some((li) =>
            li.segments.some((seg) => seg.type === "math")
          )) ||
        (b.kind === "image_only_item" &&
          Boolean(
            b.item.ocrTextBlocks?.some((ocr) => ocr.type === "formula")
          ))
    );
    const hasTable = blocks.some(
      (b) =>
        b.kind === "table" ||
        (b.kind === "visual_item" &&
          Boolean(
            b.item.chartTable &&
              b.item.chartTable.headers.length > 0 &&
              b.item.chartTable.rows.length > 0
          ))
    );
    const hasFlagged = slideRelatedItems.some(
      (i) => !i.isDecorative && i.status === "flagged_by_student"
    );
    const hasVerifiedItem = slideRelatedItems.some(
      (i) => !i.isDecorative && i.status === "verified"
    );

    sections.push({
      slideNumber: slideNum,
      title: resolvedTitle,
      sectionId: `reader-slide-${slideNum}`,
      headingId: `reader-slide-heading-${slideNum}`,
      titleItem: titleItem && !titleItem.isDecorative ? titleItem : undefined,
      blocks,
      speakerNotes: slide.speaker_notes?.trim() || null,
      hasFormula,
      hasTable,
      hasFlagged,
      hasVerifiedItem,
      isCleanSlide: slideRelatedItems.filter((i) => !i.isDecorative).length === 0,
    });
  }

  // Fallback for any non-decorative items whose slideNumber wasn't in `slides`
  const orphanBySlide = new Map<number, DocumentInspectionItem[]>();
  for (const item of items) {
    if (consumedItemIds.has(item.id) || item.isDecorative) continue;
    consumedItemIds.add(item.id);
    const arr = orphanBySlide.get(item.slideNumber) ?? [];
    arr.push(item);
    orphanBySlide.set(item.slideNumber, arr);
  }
  for (const [slideNum, orphanItems] of Array.from(orphanBySlide.entries()).sort(
    (a, b) => a[0] - b[0]
  )) {
    const blocks: UnifiedReaderBlock[] = [];
    for (const item of orphanItems) {
      appendItemAsBlock(blocks, item, slideNum);
    }
    const title = orphanItems[0]?.slideTitle || `Slide ${slideNum}`;
    sections.push({
      slideNumber: slideNum,
      title,
      sectionId: `reader-slide-${slideNum}`,
      headingId: `reader-slide-heading-${slideNum}`,
      blocks,
      speakerNotes: null,
      hasFormula: blocks.some((b) => b.kind === "formula_item"),
      hasTable: blocks.some(
        (b) => b.kind === "visual_item" && Boolean(b.item.chartTable)
      ),
      hasFlagged: orphanItems.some((i) => i.status === "flagged_by_student"),
      hasVerifiedItem: orphanItems.some((i) => i.status === "verified"),
      isCleanSlide: false,
    });
  }

  return { mode: "full_slides", slides: sections };
}
