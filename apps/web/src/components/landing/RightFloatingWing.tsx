"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Clock, Flame } from "lucide-react";
import { DraggableFloatingCard } from "@/components/landing/DraggableFloatingCard";
import type { FloatingWingProps } from "@/components/landing/LeftFloatingWing";

export interface RightFloatingWingProps extends FloatingWingProps {
  sampleIntegralMathMl: string | null;
}

/**
 * Right Floating Flank (1:1 EqualDoc visual hierarchy, deterministic Temml MathML
 * flashcard stack, and tilt geometry, upgraded with Tactile Editorial spring
 * entrance, asynchronous idle float, and 1:1 draggable physics).
 *
 * Strictly decorative (`aria-hidden="true"` with zero focusable elements)
 * per WCAG 2.2 AA and modern-web-guidance accessibility rules.
 */
export function RightFloatingWing({
  constraintsRef,
  cardZ,
  onBringToFront,
  sampleIntegralMathMl,
}: RightFloatingWingProps) {
  return (
    <>
      {/* ── CARD 3: Top-Right Metric Badge Card (Clockwise +11deg, 0.65s) ── */}
      <DraggableFloatingCard
        constraintsRef={constraintsRef}
        className="top-[12%] right-[16px] w-[178px] xl:right-[38px]"
        scaleOriginClass="origin-top-right"
        initialRotate={11}
        entranceDelay={0.65}
        floatDuration={4.6}
        floatY={7}
        zIndex={cardZ.audit ?? 14}
        onBringToFront={() => onBringToFront("audit")}
      >
        <div className="rounded-[14px] border border-[#E4E2DC] border-t-4 border-t-[#D97706] bg-white px-4 py-3.5 shadow-[0_18px_36px_-10px_rgba(22,24,26,0.10)]">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D97706]">
              <Flame className="h-4.5 w-4.5" />
            </span>
            <div className="leading-none">
              <div className="text-[1.625rem] font-bold tracking-[-0.03em] text-[#16181A]">
                831
              </div>
              <div className="mt-1 text-[0.625rem] font-medium text-[#5C646D]">
                Equations in our audit
              </div>
            </div>
          </div>
        </div>
      </DraggableFloatingCard>

      {/* ── CARD 2: Middle-Right Layered MathML Flashcard Stack (Counter-Clockwise -14deg, 0.55s) ── */}
      <DraggableFloatingCard
        constraintsRef={constraintsRef}
        className="top-[33%] -right-[22px] w-[274px] xl:-right-[14px]"
        scaleOriginClass="origin-right"
        initialRotate={-14}
        entranceDelay={0.55}
        floatDuration={6.1}
        floatY={10}
        zIndex={cardZ.mathml ?? 15}
        onBringToFront={() => onBringToFront("mathml")}
      >
        <div className="relative">
          {/* Back stack layer 2 */}
          <div className="absolute inset-0 translate-x-4 -translate-y-2.5 rotate-[5deg] rounded-[20px] border border-[#EAE8E2] bg-white/75 shadow-sm" />
          {/* Back stack layer 1 */}
          <div className="absolute inset-0 translate-x-2 -translate-y-1.5 rotate-[2.5deg] rounded-[20px] border border-[#E6E4DE] bg-white/90 shadow-md" />

          {/* Decorative Puzzle Piece Vector Overlapping Left Edge */}
          <svg
            viewBox="0 0 48 48"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[46px] -left-[30px] z-20 h-11 w-11 -rotate-[12deg] text-[#0B5D6B]"
          >
            <path
              d="M14 10H22C22 7 24.5 5 27 5C29.5 5 32 7 32 10H38V18C41 18 43 20.5 43 23C43 25.5 41 28 38 28V38H28C28 35 25.5 33 23 33C20.5 33 18 35 18 38H10V28C13 28 15 25.5 15 23C15 20.5 13 18 10 18V10H14Z"
              fill="#FFFFFF"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>

          {/* Foreground Primary Card */}
          <div className="relative z-10 rounded-[20px] border border-[#E4E2DC] bg-white p-4 shadow-[0_24px_48px_-12px_rgba(22,24,26,0.13)]">
            {/* Inner MathML Canvas */}
            <div className="flex h-[168px] flex-col items-center justify-between rounded-[13px] border border-[#E2EFF1] bg-gradient-to-b from-[#FAFDFD] to-[#F1F8F9] p-3.5">
              <div className="flex w-full items-center justify-between">
                <span className="rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[0.5625rem] font-semibold text-[#0B5D6B]">
                  Native MathML
                </span>
                <span className="font-mono text-[0.5625rem] font-medium text-[#5C646D]">
                  NVDA + MathCAT
                </span>
              </div>

              {/* Real Deterministic Temml Presentation MathML Output */}
              <div className="w-full overflow-hidden rounded-[9px] border border-[#0B5D6B]/20 bg-white px-2.5 py-3 text-center text-[0.78rem] text-[#16181A] shadow-[0_4px_12px_-4px_rgba(11,93,107,0.12)]">
                {sampleIntegralMathMl ? (
                  <div
                    dangerouslySetInnerHTML={{ __html: sampleIntegralMathMl }}
                  />
                ) : (
                  <span className="font-mono text-xs">
                    &int; 3x dx = 19/6
                  </span>
                )}
              </div>

              <div className="flex w-full items-center justify-between text-[0.5625rem] font-medium text-[#5C646D]">
                <span>Term-by-term speech</span>
                <span className="font-semibold text-[#0A7A5B]">ID &bull; EN</span>
              </div>
            </div>

            {/* Caption & Skeleton Lines */}
            <div className="mt-3.5 text-center text-[0.75rem] font-semibold tracking-[-0.01em] text-[#16181A]">
              Equation 2 of 52
            </div>
            <div className="mt-2.5 space-y-1.5 px-4 pb-1">
              <div className="mx-auto h-1.5 w-full rounded-full bg-[#ECEAE4]" />
              <div className="mx-auto h-1.5 w-3/4 rounded-full bg-[#F2F0EA]" />
            </div>
          </div>
        </div>
      </DraggableFloatingCard>

      {/* ── CARD 6: Bottom-Right Segmented Status Pill Bar (Clockwise +14deg, 0.95s) ── */}
      <DraggableFloatingCard
        constraintsRef={constraintsRef}
        className="right-[18px] bottom-[11%] xl:right-[44px]"
        scaleOriginClass="origin-bottom-right"
        initialRotate={14}
        entranceDelay={0.95}
        floatDuration={5.2}
        floatY={6}
        zIndex={cardZ.status ?? 16}
        onBringToFront={() => onBringToFront("status")}
      >
        <div className="inline-flex items-center gap-1.5 rounded-[14px] border border-[#E4E2DC] bg-white p-2 shadow-[0_16px_32px_-8px_rgba(22,24,26,0.11)]">
          {/* Flagged (Icon + Text) */}
          <span className="inline-flex items-center gap-1 rounded-[9px] border border-[#F1EFE9] bg-[#FAF9F6] px-2.5 py-1.5 text-[0.6875rem] font-semibold text-[#16181A]">
            Flagged
            <AlertCircle className="h-3.5 w-3.5 text-[#DC2626]" />
          </span>

          {/* Pending (Icon + Text) */}
          <span className="inline-flex items-center gap-1 rounded-[9px] border border-[#F1EFE9] bg-[#FAF9F6] px-2.5 py-1.5 text-[0.6875rem] font-semibold text-[#16181A]">
            Pending
            <Clock className="h-3.5 w-3.5 text-[#D97706]" />
          </span>

          {/* Verified (Active Emerald Border + Icon + Text) */}
          <span className="inline-flex items-center gap-1 rounded-[9px] border-[1.5px] border-[#0A7A5B] bg-[#ECFDF5] px-2.5 py-1.5 text-[0.6875rem] font-semibold text-[#16181A]">
            Verified
            <CheckCircle2 className="h-3.5 w-3.5 text-[#0A7A5B]" />
          </span>
        </div>
      </DraggableFloatingCard>
    </>
  );
}
