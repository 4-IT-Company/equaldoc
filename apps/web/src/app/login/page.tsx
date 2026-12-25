import type { Metadata } from "next";
import { AuthFormCard } from "@/components/auth/AuthFormCard";
import { AuthShowcasePanel } from "@/components/auth/AuthShowcasePanel";

export const metadata: Metadata = {
  title: "Sign In | EqualDoc",
  description:
    "Sign in or create an account to remediate STEM lecture slides into accessible HTML5 and MathML.",
};

export default function LoginPage() {
  return (
    <main className="grid h-dvh max-h-dvh w-full grid-cols-1 gap-4 overflow-hidden bg-[#F7F5F0] p-3 lg:grid-cols-12 lg:gap-5 lg:p-4">
      {/* Left Split-Screen Rounded Showcase Panel (Desktop >= 1024px) */}
      <div className="hidden h-full min-h-0 lg:col-span-6 lg:flex">
        <AuthShowcasePanel />
      </div>

      {/* Right Split-Screen Authentication & Auto-Login Column */}
      <div className="flex h-full min-h-0 items-center justify-center lg:col-span-6">
        <AuthFormCard />
      </div>
    </main>
  );
}
