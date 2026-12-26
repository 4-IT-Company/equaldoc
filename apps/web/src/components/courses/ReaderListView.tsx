import type { InlineSegment } from "@/lib/inline-math";
import type { ReaderList } from "@/lib/reader-lists";
import { cn } from "@/lib/utils";

/** Text with inline equations; compiled MathML is looked up as `${id}-inline-${index}`. */
export function ReaderSegments({
  id,
  segments,
  mathById,
}: {
  id: string;
  segments: readonly InlineSegment[];
  mathById: ReadonlyMap<string, string | null>;
}) {
  return segments.map((seg, idx) => {
    if (seg.type === "text") return seg.text;
    const mathMl = mathById.get(`${id}-inline-${idx}`);
    return mathMl ? (
      <span
        key={`${id}-m-${idx}`}
        className="equadoc-math-inline"
        dangerouslySetInnerHTML={{ __html: mathMl }}
      />
    ) : (
      <code key={`${id}-m-${idx}`} className="font-mono text-[0.9em]">
        {seg.latex}
      </code>
    );
  });
}

/**
 * Slide lists with native semantics. The bullet is a CSS shape (`.reader-list`), so screen
 * readers do not say "bullet"; role="list" keeps the list in Safari once the marker is gone.
 */
export function ReaderListView({
  lists,
  mathById,
  className,
}: {
  lists: readonly ReaderList[];
  mathById: ReadonlyMap<string, string | null>;
  className?: string;
}) {
  return lists.map((list) => {
    const items = list.items.map((item) => (
      <li key={item.id}>
        <ReaderSegments id={item.id} segments={item.segments} mathById={mathById} />
        {item.children.length > 0 && (
          <ReaderListView lists={item.children} mathById={mathById} />
        )}
      </li>
    ));
    const key = list.items[0].id;
    return list.ordered ? (
      <ol key={key} type={list.marker} start={list.start} className={cn("reader-list", className)}>
        {items}
      </ol>
    ) : (
      <ul key={key} role="list" className={cn("reader-list", className)}>
        {items}
      </ul>
    );
  });
}
