import { compileLatexToMathML } from "@/lib/temml";
import type { ScanTextBlock } from "@/lib/scan-text";

/** A scanned slide's text the way students will get it, with its equations as real maths. */
export function ScanTextPreview({ blocks }: { blocks: readonly ScanTextBlock[] }) {
  return (
    <div className="mt-1.5 space-y-2 text-[0.9375rem] leading-[1.55] text-[#16181A]">
      {blocks.map((block, index) => {
        if (block.type !== "formula") {
          return (
            <p key={index} className={block.type === "heading" ? "font-bold" : undefined}>
              {block.type === "list_item" ? `• ${block.text}` : block.text}
            </p>
          );
        }
        const math = compileLatexToMathML(block.text, { displayMode: true, annotate: true });
        return math.valid && math.mathml ? (
          <div
            key={index}
            className="overflow-x-auto rounded-[10px] border border-[#E4E2DC] bg-white p-3 text-center"
            dangerouslySetInnerHTML={{ __html: math.mathml }}
          />
        ) : (
          <p key={index} className="font-semibold text-[#991B1B]">
            This equation has a LaTeX error: {block.text}
          </p>
        );
      })}
    </div>
  );
}
