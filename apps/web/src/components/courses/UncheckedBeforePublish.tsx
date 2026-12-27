import Link from "next/link";
import { getItemKindLabel } from "@/lib/item-text";
import type { DocumentInspectionItem } from "@/lib/mock-data";
import { uncheckedNonEquations } from "@/lib/publish-check";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

/** What students would get unchecked if this deck is published now. Renders nothing when all is checked. */
export function UncheckedBeforePublish({
  courseId,
  docId,
  items,
  published,
  className,
}: {
  courseId: string;
  docId: string;
  items: readonly DocumentInspectionItem[];
  published: boolean;
  className?: string;
}) {
  const unchecked = uncheckedNonEquations(items);
  if (unchecked.length === 0) return null;
  const one = unchecked.length === 1;
  return (
    <details
      className={cn(
        "rounded-[12px] border border-[#D97706]/30 bg-[#FEF3C7]/45 px-3.5 py-2.5 text-[0.8125rem] text-[#16181A]",
        className
      )}
    >
      <summary className="cursor-pointer font-semibold text-[#92400E]">
        {unchecked.length} {one ? "description or heading is" : "descriptions and headings are"} not
        checked yet. {published ? "Students see" : "If you publish now, students will see"}{" "}
        {one ? "it" : "them"} marked &ldquo;Not checked yet&rdquo;.
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {unchecked.map((item) => (
          <li key={item.id}>
            <Link
              href={`${ROUTES.documentReview(courseId, docId)}?item=${encodeURIComponent(item.id)}`}
              className="font-medium text-[#0B5D6B] underline underline-offset-4"
            >
              Slide {item.slideNumber}: {getItemKindLabel(item.issueType)}, {item.slideTitle}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
