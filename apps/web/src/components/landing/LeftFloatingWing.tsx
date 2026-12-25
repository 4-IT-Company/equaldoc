"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import { DraggableFloatingCard } from "@/components/landing/DraggableFloatingCard";

export interface FloatingWingProps {
  constraintsRef: React.RefObject<HTMLElement | null>;
  cardZ: Record<string, number>;
  onBringToFront: (cardId: string) => void;
}

/**
 * Left Floating Flank (1:1 EqualDoc visual hierarchy & tilt geometry,
 * upgraded with Tactile Editorial spring entrance, asynchronous idle float,
 * and 1:1 draggable physics).
 *
 * Strictly decorative (`aria-hidden="true"` with zero focusable elements)
 * per WCAG 2.2 AA and modern-web-guidance accessibility rules.
 */
export function LeftFloatingWing({
  constraintsRef,
  cardZ,
  onBringToFront,
}: FloatingWingProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <>
      {/* ── CARD 1: Top-Left Formula Verification Card (Clockwise +16deg, 0.45s) ── */}
      <DraggableFloatingCard
        constraintsRef={constraintsRef}
        className="top-[10%] left-[12px] w-[236px] xl:left-[34px]"
        scaleOriginClass="origin-top-left"
        initialRotate={16}
        entranceDelay={0.45}
        floatDuration={5.4}
        floatY={9}
        zIndex={cardZ.verify ?? 11}
        onBringToFront={() => onBringToFront("verify")}
      >
        <div className="relative">
          {/* Decorative Curly Loop Doodle on Top-Right Edge */}
          <svg
            viewBox="0 0 76 46"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute -top-6 right-1 h-11 w-[72px] text-[#0B5D6B]"
          >
            <path
              d="M4 14C14 4 27 4 28 14C29 22 20 26 17 20C14 14 25 6 38 11C49 15 51 28 44 31C38 33 36 24 44 21C52 18 64 24 70 36"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div className="relative rounded-[16px] border border-[#E4E2DC] bg-white px-4 pt-4 pb-4 shadow-[0_22px_44px_-12px_rgba(22,24,26,0.11)]">
            <div className="text-[0.5625rem] font-medium text-[#5C646D]">
              Equation 3 of 12
            </div>
            <div className="mt-1 text-[0.75rem] font-semibold leading-[1.35] tracking-[-0.01em] text-[#16181A]">
              Verify definite integral bounds before publishing to class?
            </div>

            {/* Option A (muted skeleton row) */}
            <div className="mt-3 flex items-center gap-2 rounded-[7px] bg-[#F5F4F0] px-2.5 py-2">
              <span className="text-[0.5625rem] font-semibold text-[#5C646D]">
                A.
              </span>
              <span className="h-1.5 w-24 rounded-full bg-[#E3E1DA]" />
            </div>

            {/* Option B — Signature Pop-Out Emerald Validation Bar */}
            <div className="relative z-10 -mx-7 my-2 flex items-center gap-2.5 rounded-[9px] bg-[#0A7A5B] px-3 py-2.5 text-white shadow-[0_10px_22px_-4px_rgba(10,122,91,0.42)]">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/20 text-[0.5625rem] font-bold">
                B
              </span>
              <span className="flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[-0.01em]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Temml MathML Validated
              </span>
              <span className="ml-auto h-1.5 w-10 rounded-full bg-white/30" />
            </div>

            {/* Option C & D (muted skeleton rows) */}
            <div className="flex items-center gap-2 rounded-[7px] bg-[#F5F4F0] px-2.5 py-2">
              <span className="text-[0.5625rem] font-semibold text-[#5C646D]">
                C.
              </span>
              <span className="h-1.5 w-28 rounded-full bg-[#E3E1DA]" />
            </div>
            <div className="mt-1.5 flex items-center gap-2 rounded-[7px] bg-[#F5F4F0] px-2.5 py-2">
              <span className="text-[0.5625rem] font-semibold text-[#5C646D]">
                D.
              </span>
              <span className="h-1.5 w-20 rounded-full bg-[#E3E1DA]" />
            </div>

            {/* Bottom Full-Width Primary Accent Bar */}
            <div className="mt-3 flex min-h-[1.875rem] items-center justify-center rounded-[8px] bg-[#0B5D6B] px-3 py-1.5 text-[0.625rem] font-semibold text-white shadow-[0_6px_14px_-3px_rgba(11,93,107,0.35)]">
              Verify Equation
            </div>
          </div>
        </div>
      </DraggableFloatingCard>

      {/* Decorative Wireframe Isometric Cube Accent Between Card 1 & Card 4 */}
      <motion.div
        aria-hidden="true"
        initial={
          shouldReduceMotion
            ? { opacity: 0, rotate: 18 }
            : { opacity: 0, scale: 0.7, rotate: 6 }
        }
        animate={
          shouldReduceMotion
            ? { opacity: 1, scale: 1, rotate: 18, y: 0 }
            : {
                opacity: 1,
                scale: 1,
                rotate: [18, 22, 18],
                y: [-3, 3, -3],
              }
        }
        transition={
          shouldReduceMotion
            ? { duration: 0.35 }
            : {
                opacity: { duration: 0.45, delay: 0.7 },
                scale: { type: "spring", stiffness: 260, damping: 20, delay: 0.7 },
                y: {
                  duration: 5.0,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: 1.1,
                },
                rotate: {
                  duration: 5.0,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: 1.1,
                },
              }
        }
        className="pointer-events-none absolute top-[47%] left-[204px] z-[12] hidden h-8 w-8 text-[#0B5D6B] lg:block xl:left-[242px]"
      >
        <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className="h-full w-full">
          <path
            d="M20 4L34 12V28L20 36L6 28V12L20 4Z"
            stroke="currentColor"
            strokeWidth="1.6"
            fill="#FFFFFF"
          />
          <path
            d="M6 12L20 20L34 12M20 20V36"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M13 8L27 16M27 8L13 16M13 16V32M27 16V32M6 20L20 28L34 20"
            stroke="currentColor"
            strokeWidth="0.9"
            strokeOpacity="0.65"
          />
        </svg>
      </motion.div>

      {/* ── CARD 4: Middle-Left Slide Alt-Text Inspection Card (Counter-Clockwise -3deg, 0.75s) ── */}
      <DraggableFloatingCard
        constraintsRef={constraintsRef}
        className="top-[53%] left-[18px] w-[256px] xl:left-[52px]"
        scaleOriginClass="origin-left"
        initialRotate={-3}
        entranceDelay={0.75}
        floatDuration={5.8}
        floatY={8}
        zIndex={cardZ.altText ?? 12}
        onBringToFront={() => onBringToFront("altText")}
      >
        <div className="rounded-[14px] border border-[#E4E2DC] bg-white p-3 shadow-[0_18px_38px_-10px_rgba(22,24,26,0.10)]">
          <div className="flex items-center gap-3">
            {/* Crisp STEM Coordinate Diagram Thumbnail */}
            <div className="flex h-[68px] w-[76px] shrink-0 items-center justify-center rounded-[10px] border border-[#E6F2F4] bg-[#F2F9FA] p-2">
              <svg viewBox="0 0 60 52" fill="none" aria-hidden="true" className="h-full w-full">
                {/* Coordinate axes */}
                <path
                  d="M8 44H54M8 44V6"
                  stroke="#0B5D6B"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                {/* Shaded integral area under curve */}
                <path
                  d="M16 44V26C23 16 32 14 44 22V44H16Z"
                  fill="#0B5D6B"
                  fillOpacity="0.18"
                />
                {/* Curve */}
                <path
                  d="M10 34C18 17 30 12 48 24"
                  stroke="#0B5D6B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                {/* Boundary dots */}
                <circle cx="16" cy="26" r="2.5" fill="#0F9D76" />
                <circle cx="44" cy="22" r="2.5" fill="#0F9D76" />
              </svg>
            </div>

            <div className="min-w-0 flex-1">
              <div className="space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-[#ECEAE4]" />
                <div className="h-1.5 w-4/5 rounded-full bg-[#ECEAE4]" />
              </div>
              <div className="mt-2 text-[0.5625rem] font-medium text-[#5C646D]">
                WCAG 2.2 AA &bull; Slide 14
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B5D6B] text-[0.5625rem] font-bold text-white">
                  TA
                </span>
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-[0.625rem] font-semibold text-[#16181A]">
                    Alt-Text Verified
                  </div>
                  <div className="text-[0.5rem] font-medium text-[#5C646D]">
                    Teaching Assistant
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DraggableFloatingCard>

      {/* ── CARD 5: Bottom-Left Solid Deep Ocean Teal Deck Progress Card (Clockwise +13deg, 0.85s) ── */}
      <DraggableFloatingCard
        constraintsRef={constraintsRef}
        className="bottom-[12%] left-[12px] w-[234px] xl:left-[28px]"
        scaleOriginClass="origin-bottom-left"
        initialRotate={13}
        entranceDelay={0.85}
        floatDuration={4.9}
        floatY={7}
        zIndex={cardZ.deck ?? 13}
        onBringToFront={() => onBringToFront("deck")}
      >
        <div className="rounded-[14px] bg-[#0B5D6B] px-5 py-4 text-center text-white shadow-[0_20px_38px_-8px_rgba(11,93,107,0.40)]">
          <div className="text-[0.6875rem] font-semibold tracking-[-0.01em] text-white/95">
            Deck 2 of 11
          </div>
          <div className="mt-3 space-y-2">
            <div className="mx-auto h-1.5 w-4/5 rounded-full bg-white/25" />
            <div className="mx-auto h-1.5 w-3/5 rounded-full bg-white/20" />
          </div>
        </div>
      </DraggableFloatingCard>
    </>
  );
}
