"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import { LogoPlaceholder } from "@/components/brand/LogoPlaceholder";
import { HeroBackground } from "@/components/landing/HeroBackground";
import { LeftFloatingWing } from "@/components/landing/LeftFloatingWing";
import { RightFloatingWing } from "@/components/landing/RightFloatingWing";
import { MobileShowcaseStrip } from "@/components/landing/MobileShowcaseStrip";
import { ROUTES } from "@/lib/routes";

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const;

const INITIAL_CARD_Z: Record<string, number> = {
  verify: 11,
  altText: 12,
  deck: 13,
  audit: 14,
  mathml: 15,
  status: 16,
};

interface HeroSectionClientProps {
  sampleIntegralMathMl: string | null;
}

function HeroSectionInner({ sampleIntegralMathMl }: HeroSectionClientProps) {
  const containerRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useReducedMotion();

  // Dynamic Z-index: starts below Center Hero (z-20) and rises above (>= 30) on grab
  const topZRef = useRef(29);
  const [cardZ, setCardZ] = useState<Record<string, number>>(INITIAL_CARD_Z);

  const bringToFront = (cardId: string) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setCardZ((curr) => ({ ...curr, [cardId]: nextZ }));
  };

  const heroInitial = shouldReduceMotion
    ? { opacity: 0 }
    : { opacity: 0, y: 18, filter: "blur(6px)" };

  const heroVisible = (delay: number, duration = 0.65) =>
    shouldReduceMotion
      ? { opacity: 1, transition: { duration: 0.25 } }
      : {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          transition: { duration, ease: EDITORIAL_EASE, delay },
        };

  return (
    <main
      ref={containerRef}
      className="relative flex h-dvh max-h-dvh w-full flex-col items-center justify-center overflow-hidden px-6 py-6 lg:py-0"
    >
      {/* Subtle 64px Grid + Warm Paper Glow + Left Halftone Dot Matrix */}
      <HeroBackground />

      {/* Desktop Draggable & Floating Cards Stage (Shared Root Stacking Context, >= 1024px) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden overflow-hidden select-none lg:block"
      >
        <LeftFloatingWing
          constraintsRef={containerRef}
          cardZ={cardZ}
          onBringToFront={bringToFront}
        />
        <RightFloatingWing
          constraintsRef={containerRef}
          cardZ={cardZ}
          onBringToFront={bringToFront}
          sampleIntegralMathMl={sampleIntegralMathMl}
        />
      </div>

      {/* Center Hero Focal Column (Static / Non-Draggable, z-20) */}
      <section className="relative z-20 mx-auto flex w-full max-w-[50rem] flex-col items-center text-center">
        {/* 1. Top-Center Floating Logo Orb (0.00s) */}
        <motion.div
          initial={heroInitial}
          animate={heroVisible(0.0, 0.6)}
          className="mb-4 flex h-[3.5rem] w-[3.5rem] items-center justify-center rounded-full border border-[#0B5D6B]/10 bg-white shadow-[0_14px_34px_-4px_rgba(11,93,107,0.16),0_4px_10px_-2px_rgba(22,24,26,0.05)] sm:mb-7 sm:h-[4.25rem] sm:w-[4.25rem]"
        >
          <LogoPlaceholder size={48} />
        </motion.div>

        {/* 2. Main 2-Line Geometric Headline (Staggered Line Reveal: 0.08s -> 0.18s) */}
        <h1
          id="main-content"
          tabIndex={-1}
          className="text-balance text-[clamp(1.875rem,1.1rem+2.6vw,3.5rem)] font-bold leading-[1.12] tracking-[-0.035em] text-[#16181A] focus:outline-none focus-visible:outline-[3px]"
        >
          <motion.span
            initial={heroInitial}
            animate={heroVisible(0.08)}
            className="block"
          >
            Slides and PDFs,{" "}
          </motion.span>
          <motion.span
            initial={heroInitial}
            animate={heroVisible(0.18)}
            className="block"
          >
            <span className="text-[#0B5D6B]">equal</span> for every student
          </motion.span>
        </h1>

        {/* 3. Concise Lead Paragraph (0.28s) */}
        <motion.p
          initial={heroInitial}
          animate={heroVisible(0.28)}
          className="mt-3.5 mb-6 max-w-[38rem] text-pretty text-[clamp(0.9375rem,0.88rem+0.25vw,1.0625rem)] font-medium leading-[1.55] tracking-[-0.01em] text-[#5C646D] sm:mt-5 sm:mb-9"
        >
          EqualDoc helps teaching assistants and peer volunteers turn lecture
          slides and PDFs into web pages that screen readers can read, with
          every equation checked by a person before it reaches students.
          Equations can also carry the reasoning, step by step.
        </motion.p>

        {/* 4. Dual CTA Button Row with Tactile Spring Hover/Tap (0.36s) */}
        <motion.div
          initial={heroInitial}
          animate={heroVisible(0.36)}
          className="flex flex-wrap items-center justify-center gap-3 sm:gap-3.5"
        >
          <motion.div
            whileHover={shouldReduceMotion ? undefined : { y: -2, scale: 1.02 }}
            whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
            transition={{ type: "spring", stiffness: 450, damping: 25 }}
          >
            <Link
              href={ROUTES.courses}
              className="inline-flex min-h-[3rem] min-w-[11.5rem] items-center justify-center rounded-[10px] bg-[#0B5D6B] px-[1.625rem] py-3 text-[0.875rem] font-semibold tracking-[-0.01em] text-white shadow-[0_10px_22px_-4px_rgba(11,93,107,0.38)] transition-colors hover:bg-[#084853]"
            >
              Upload a lecture deck
            </Link>
          </motion.div>

          <motion.div
            whileHover={shouldReduceMotion ? undefined : { y: -2, scale: 1.02 }}
            whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
            transition={{ type: "spring", stiffness: 450, damping: 25 }}
          >
            <Link
              href={`${ROUTES.documentRead("calc-2", "bab-4-integral")}#reader-heading-calc4-eq-08`}
              className="inline-flex min-h-[3rem] min-w-[11.5rem] items-center justify-center rounded-[10px] border border-[#E2E0D8] bg-white px-[1.625rem] py-3 text-[0.875rem] font-semibold tracking-[-0.01em] text-[#16181A] shadow-[0_2px_6px_rgba(22,24,26,0.04)] transition-colors hover:border-[#CBC8BE] hover:bg-[#FAF9F6]"
            >
              See a sample lesson
            </Link>
          </motion.div>
        </motion.div>

        {/* 5. Subtle Direct Entry to Demo Accounts / Sign In (0.44s) */}
        <motion.p
          initial={heroInitial}
          animate={heroVisible(0.44, 0.55)}
          className="mt-3.5 text-[0.8125rem] font-medium text-[#5C646D] sm:mt-4"
        >
          Want to try it? No account needed.{" "}
          <Link
            href={ROUTES.login}
            className="font-semibold text-[#0B5D6B] underline underline-offset-4 transition-colors hover:text-[#084853]"
          >
            Open the demo
          </Link>
        </motion.p>

        {/* 6. Clean Non-Overlapping Card Preview Strip on Tablet & Mobile (< 1024px) */}
        <motion.div
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
          animate={
            shouldReduceMotion
              ? { opacity: 1, transition: { duration: 0.25 } }
              : {
                  opacity: 1,
                  y: 0,
                  transition: { duration: 0.6, ease: EDITORIAL_EASE, delay: 0.48 },
                }
          }
          className="flex w-full justify-center lg:hidden"
        >
          <MobileShowcaseStrip />
        </motion.div>
      </section>
    </main>
  );
}

export function HeroSectionClient({
  sampleIntegralMathMl,
}: HeroSectionClientProps) {
  return (
    <MotionConfig reducedMotion="user">
      <HeroSectionInner sampleIntegralMathMl={sampleIntegralMathMl} />
    </MotionConfig>
  );
}
