import { AlertCircle, CheckCircle2, Clock, Flame } from "lucide-react";

/**
 * Clean responsive showcase strip rendered below the Hero CTAs on viewports
 * smaller than 1024px (`lg:hidden`) so floating cards never collide with text.
 */
export function MobileShowcaseStrip() {
  return (
    <div
      aria-hidden="true"
      className="mt-6 grid w-full max-w-[34rem] grid-cols-1 gap-2.5 sm:mt-10 sm:grid-cols-3 sm:gap-3 lg:hidden"
    >
      {/* Metric Preview */}
      <div className="rounded-[14px] border border-[#E4E2DC] border-t-4 border-t-[#D97706] bg-white p-3.5 text-left shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D97706]">
            <Flame className="h-4 w-4" />
          </span>
          <div className="leading-none">
            <div className="text-[1.25rem] font-bold tracking-[-0.03em] text-[#16181A]">
              87.5%
            </div>
            <div className="mt-1 text-[0.6875rem] font-medium text-[#5C646D]">
              of audited images had no alt text
            </div>
          </div>
        </div>
      </div>

      {/* Deterministic Validation Preview */}
      <div className="flex flex-col justify-between rounded-[14px] bg-[#0B5D6B] p-3.5 text-left text-white shadow-sm">
        <div className="flex items-center gap-1.5 text-[0.75rem] font-semibold">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5EEAD4]" />
          <span>Equations</span>
        </div>
        <div className="mt-2 text-[0.6875rem] text-white/85">
          Explore equations with a screen reader
        </div>
      </div>

      {/* Status Verification Preview */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-[14px] border border-[#E4E2DC] bg-white p-3 shadow-sm">
        <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#FAF9F6] px-2 py-1 text-[0.6875rem] font-semibold text-[#16181A]">
          Flagged
          <AlertCircle className="h-3 w-3 text-[#DC2626]" />
        </span>
        <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#FAF9F6] px-2 py-1 text-[0.6875rem] font-semibold text-[#16181A]">
          Pending
          <Clock className="h-3 w-3 text-[#D97706]" />
        </span>
        <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#0F9D76] bg-[#ECFDF5] px-2 py-1 text-[0.6875rem] font-semibold text-[#16181A]">
          Verified
          <CheckCircle2 className="h-3 w-3 text-[#0F9D76]" />
        </span>
      </div>
    </div>
  );
}
