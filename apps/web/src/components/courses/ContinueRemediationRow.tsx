import Link from "next/link";
import { ArrowRight, Clock, FileCheck2, ShieldCheck, Sigma } from "lucide-react";
import type { ActiveRemediationItem } from "@/lib/mock-data";
import { ROUTES } from "@/lib/routes";

export interface ContinueRemediationRowProps {
  items: readonly ActiveRemediationItem[];
}

/**
 * Top Center 2-Card Row — 1:1 structural match to "Continue Learning" in the reference,
 * showing active making STEM slides accessible progress with thick Ocean Teal progress bars.
 */
export function ContinueRemediationRow({ items }: ContinueRemediationRowProps) {
  return (
    <section
      aria-labelledby="continue-remediation-heading"
      data-tour="continue-remediation"
    >
      <h2
        id="continue-remediation-heading"
        data-eq-enter
        className="text-[1.125rem] font-bold tracking-[-0.02em] text-[#16181A]"
      >
        Continue Reviewing
      </h2>

      <div className="mt-3.5 grid grid-cols-1 gap-4 md:grid-cols-2">
        {items.map((item) => {
          const percent = Math.round((item.verifiedCount / item.totalCount) * 100);
          const Icon = item.iconKind === "integral" ? Sigma : ShieldCheck;

          return (
            <div key={item.id} data-eq-enter>
              <article className="rounded-[16px] border border-[#E4E2DC] bg-white p-4 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)] transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#0B5D6B]/45 hover:shadow-[0_10px_24px_-12px_rgba(11,93,107,0.22)]">
              {/* Top Icon + Title + Category */}
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#0B5D6B]/15 bg-[#E6F2F4] text-[#0B5D6B]">
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-[0.9375rem] font-bold tracking-[-0.015em] text-[#16181A]">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 font-mono text-[0.75rem] font-medium tracking-[0.03em] text-[#5C646D]">
                    {item.categoryLabel}
                  </p>
                </div>
              </div>

              {/* Thick Pill Progress Bar (1:1 Reference Style in Ocean Teal #0B5D6B) */}
              <div className="mt-4">
                <div
                  role="progressbar"
                  aria-label={`${item.title} verification progress`}
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2.5 w-full overflow-hidden rounded-full bg-[#ECEAE4]"
                >
                  <div
                    data-eq-fill
                    className="h-full rounded-full bg-[#0B5D6B] transition-[width]"
                    style={{ width: `${percent}%` }}
                  />
                </div>

                {/* Progress Counts Row */}
                <div className="mt-2.5 flex items-center justify-between gap-2 text-[0.75rem] font-medium text-[#5C646D]">
                  <span className="inline-flex items-center gap-1.5">
                    <FileCheck2
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-[#0B5D6B]"
                    />
                    <span>
                      {item.verifiedCount}/{item.totalCount} {item.itemUnit}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-[#D97706]"
                    />
                    <span>{item.pendingCount} pending</span>
                  </span>
                </div>
              </div>

              {/* Bottom Action Link */}
              <div className="mt-3.5 border-t border-[#F0EEE8] pt-3">
                <Link
                  href={ROUTES.documentReview(item.courseId, item.docId)}
                  className="inline-flex min-h-[2rem] items-center gap-1.5 text-[0.8125rem] font-semibold text-[#0B5D6B] transition-colors hover:text-[#084853]"
                >
                  <span>Resume Review</span>
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>
              </article>
            </div>
          );
        })}
      </div>
    </section>
  );
}
