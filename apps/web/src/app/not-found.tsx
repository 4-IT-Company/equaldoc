import Link from "next/link";
import { ArrowLeft, BookOpenCheck, Home } from "lucide-react";
import { ROUTES } from "@/lib/routes";

export default function GlobalNotFound() {
  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[#F7F5F0] px-4 py-12 text-[#16181A]">
      <main
        id="main-content"
        tabIndex={-1}
        className="w-full max-w-[32rem] rounded-[20px] border border-[#E4E2DC] bg-white p-7 text-center shadow-[0_14px_34px_-12px_rgba(22,24,26,0.10)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[#0B5D6B]"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#0B5D6B]/20 bg-[#E6F2F4] text-[#0B5D6B]">
          <BookOpenCheck aria-hidden="true" className="h-6 w-6" />
        </div>
        <p className="mt-4 font-mono text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[#0B5D6B]">
          EqualDoc • 404
        </p>
        <h1 className="mt-1.5 text-[1.5rem] font-bold tracking-[-0.025em] text-[#16181A]">
          Page Not Found
        </h1>
        <p className="mt-2 text-[0.9375rem] leading-[1.6] text-[#5C646D]">
          The classroom workspace or accessible lecture deck you requested does
          not exist or requires signing in with an enrolled account.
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
            href={ROUTES.home}
            className="inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-[10px] border border-[#D4D1C9] bg-[#FAF9F5] px-4 py-2.5 text-[0.875rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
          >
            <Home aria-hidden="true" className="h-4 w-4" />
            <span>Home</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
