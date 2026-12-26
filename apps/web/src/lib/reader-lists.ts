import type { InlineSegment } from "@/lib/inline-math";

/** One list item as the parser found it, before nesting. */
export interface FlatListItem {
  id: string;
  /** Plain fallback with no markers (inline math as LaTeX) */
  text: string;
  segments: InlineSegment[];
  level: number;
  ordered: boolean;
  marker: string | null;
  start: number | null;
}

export interface ReaderListItem {
  id: string;
  text: string;
  segments: InlineSegment[];
  children: ReaderList[];
}

export interface ReaderList {
  ordered: boolean;
  marker: "1" | "a" | "A" | "i" | "I";
  start: number;
  items: ReaderListItem[];
}

const MARKERS = ["1", "a", "A", "i", "I"] as const;

function toMarker(raw: string | null): ReaderList["marker"] {
  return MARKERS.find((m) => m === raw) ?? "1";
}

/** Turns consecutive list items with levels into nested lists, keeping reading order. */
export function nestListItems(flat: readonly FlatListItem[]): ReaderList[] {
  let pos = 0;

  const parse = (level: number): ReaderList[] => {
    const lists: ReaderList[] = [];
    while (pos < flat.length && flat[pos].level >= level) {
      const next = flat[pos];
      const current = lists[lists.length - 1];
      if (next.level > level) {
        const parent = current?.items[current.items.length - 1];
        const nested = parse(next.level);
        // A deck may open with an indented item: it has no parent to sit under
        if (parent) parent.children.push(...nested);
        else lists.push(...nested);
        continue;
      }
      pos += 1;
      const item: ReaderListItem = {
        id: next.id,
        text: next.text,
        segments: next.segments,
        children: [],
      };
      if (current && current.ordered === next.ordered) {
        current.items.push(item);
      } else {
        lists.push({
          ordered: next.ordered,
          marker: toMarker(next.marker),
          start: next.start ?? 1,
          items: [item],
        });
      }
    }
    return lists;
  };

  return parse(0);
}

export function flattenLists(lists: readonly ReaderList[]): ReaderListItem[] {
  return lists.flatMap((list) =>
    list.items.flatMap((item) => [item, ...flattenLists(item.children)])
  );
}

export type OcrGroup<T> = { type: "list"; items: { block: T; index: number }[] } | { type: "single"; block: T; index: number };

/** Groups neighbouring OCR list items so a scanned page also gets a real list. */
export function groupOcrBlocks<T extends { type: string }>(blocks: readonly T[]): OcrGroup<T>[] {
  const groups: OcrGroup<T>[] = [];
  blocks.forEach((block, index) => {
    const last = groups[groups.length - 1];
    if (block.type !== "list_item") groups.push({ type: "single", block, index });
    else if (last?.type === "list") last.items.push({ block, index });
    else groups.push({ type: "list", items: [{ block, index }] });
  });
  return groups;
}
