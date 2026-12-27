import { CheckCircle2, Clock, Flag } from "lucide-react";
import type { IssueStatus } from "@/types/database";

/**
 * Whether a person has checked this item. "Verified" stays visual because it is the
 * normal case; the other two are spoken, so a screen reader user knows what to doubt.
 */
export function ItemStatusBadge({
  status,
  subject,
}: {
  status: IssueStatus;
  /** Names what is unchecked when the badge does not sit next to it, e.g. "Heading". */
  subject?: string;
}) {
  if (status === "verified") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
        <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
        <span aria-hidden="true">Verified</span>
      </span>
    );
  }
  if (status === "flagged_by_student") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2 py-0.5 text-[0.75rem] font-semibold text-[#991B1B]">
        <Flag aria-hidden="true" className="h-3.5 w-3.5" />
        <span aria-hidden="true">Flagged</span>
        <span className="sr-only">Flagged by a student for review.</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF3C7] px-2 py-0.5 text-[0.75rem] font-semibold text-[#92400E]">
      <Clock aria-hidden="true" className="h-3.5 w-3.5" />
      <span>
        {subject ? `${subject} not checked yet` : "Not checked yet"}
        <span className="sr-only">{" by a person."}</span>
      </span>
    </span>
  );
}
