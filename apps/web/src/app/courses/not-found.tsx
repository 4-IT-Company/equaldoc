import Link from "next/link";
import { ArrowLeft, KeyRound, ShieldAlert } from "lucide-react";
import { ROUTES } from "@/lib/routes";

export default function CoursesNotFound() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex flex-1 items-center justify-center bg-[#F7F5F0] px-4 py-12 text-[#16181A] focus:outline-none"
    >
      <section className="w-full max-w-[34rem] rounded-[20px] border border-[#E4E2DC] bg-white p-7 text-center shadow-[0_14px_34px_-12px_rgba(22,24,26,0.08)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#D97706]/25 bg-[#FEF3C7] text-[#92400E]">
          <ShieldAlert aria-hidden="true" className="h-6 w-6" />
        </div>
        <p className="mt-4 font-mono text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[#0B5D6B]">
          Workspace Access
        </p>
        <h1 className="mt-1.5 text-[1.375rem] font-bold tracking-[-0.02em] text-[#16181A]">
          Course or Lecture Deck Not Found
        </h1>
        <p className="mt-2 text-[0.875rem] leading-[1.6] text-[#5C646D]">
          This classroom or lecture deck was not found, or your active role is
          not enrolled in it yet. Return to Courses to open an available workspace
          or join with an invite code.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={ROUTES.courses}
            className="inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-[10px] bg-[#0B5D6B] px-5 py-2.5 text-[0.875rem] font-semibold text-white transition-colors hover:bg-[#084853]"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            <span>Back to Courses</span>
          </Link>
          <Link
            href={`${ROUTES.login}?switch=1`}
            className="inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-[10px] border border-[#D4D1C9] bg-white px-4 py-2.5 text-[0.875rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
          >
            <KeyRound aria-hidden="true" className="h-4 w-4" />
            <span>Switch Account</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
