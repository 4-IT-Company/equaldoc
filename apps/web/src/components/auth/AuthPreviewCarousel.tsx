"use client";

import React, { useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  MotionConfig,
} from "framer-motion";
import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { useWorkspaceReducedMotion } from "@/components/ui/workspace-motion";

const AUTO_SWITCH_MS = 3500;
const CARD_COUNT = 3;

const SPRING_TRANSITION = {
  type: "spring" as const,
  stiffness: 260,
  damping: 26,
};

const EXIT_EASE = [0.22, 1, 0.36, 1] as const;

interface AuthPreviewCarouselProps {
  integralMathMl: string | null;
  cipherMathMl: string | null;
}

interface PreviewCardConfig {
  id: string;
  title: string;
  badge: string;
  bannerText: string;
  shortcut: string;
  activeChip: "flagged" | "pending" | "verified";
  footerNote: string;
}

const PREVIEW_CARDS: PreviewCardConfig[] = [
  {
    id: "definite-integral",
    title: "Slide 8 • Definite Integral",
    badge: "Slides → MathML",
    bannerText: "MathML Validated • Screen-Reader Ready",
    shortcut: "Alt+Shift+A",
    activeChip: "verified",
    footerNote: "No bulk approval",
  },
  {
    id: "legacy-pdf-cipher",
    title: "Page 1 • Legacy PDF Crop",
    badge: "PDF Scan → MathML",
    bannerText: "Formula Symbols Repaired • Auto-Fix Verified",
    shortcut: "Alt+Shift+A",
    activeChip: "verified",
    footerNote: "Print-ready scan",
  },
  {
    id: "semantic-alt-table",
    title: "Slide 10 • STEM Data & Figure",
    badge: "Alt-Text & Table",
    bannerText: "Alt-Text & Table Checks Passed",
    shortcut: "Alt+Shift+E",
    activeChip: "verified",
    footerNote: "Screen-reader ready",
  },
];

function PreviewCardBody({
  card,
  integralMathMl,
  cipherMathMl,
}: {
  card: PreviewCardConfig;
  integralMathMl: string | null;
  cipherMathMl: string | null;
}) {
  return (
    <div className="relative rounded-[16px] border border-[#E4E2DC] bg-white p-4 text-[#16181A] shadow-[0_24px_48px_-12px_rgba(8,40,48,0.35)]">
      {/* Row 1: Slide Label & Pipeline Tag */}
      <div className="flex items-center justify-between gap-2 text-[0.75rem]">
        <span className="truncate font-semibold text-[#16181A]">
          {card.title}
        </span>
        <span className="shrink-0 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-[#0B5D6B]">
          {card.badge}
        </span>
      </div>

      {/* Row 2: Consistent-Height Content Preview Box */}
      <div className="mt-2.5 flex h-[4.75rem] items-center justify-center overflow-hidden rounded-[10px] border border-[#E2EFF1] bg-[#FAFDFD] px-3 py-2 text-center text-[0.875rem] text-[#16181A]">
        {card.id === "definite-integral" &&
          (integralMathMl ? (
            <div dangerouslySetInnerHTML={{ __html: integralMathMl }} />
          ) : (
            <span className="font-mono text-sm">&int; 3x dx = 19/6</span>
          ))}

        {card.id === "legacy-pdf-cipher" && (
          <div className="flex w-full flex-col items-center justify-center gap-1">
            <span className="rounded bg-[#FEF3C7] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#92400E]">
              Repaired Legacy Symbol &rarr; Native MathML
            </span>
            {cipherMathMl ? (
              <div
                className="text-[0.8125rem]"
                dangerouslySetInnerHTML={{ __html: cipherMathMl }}
              />
            ) : (
              <span className="font-mono text-xs">
                C_i = E_K(P_i &oplus; C_(i-1))
              </span>
            )}
          </div>
        )}

        {card.id === "semantic-alt-table" && (
          <div className="flex w-full flex-col justify-center gap-1.5 text-left">
            <div className="flex items-center justify-between font-mono text-[0.75rem] font-semibold text-[#0B5D6B]">
              <span>Accessible Figure &amp; Data Table</span>
              <span className="text-[#0A7A5B]">11/11 Slide Titles</span>
            </div>
            <p className="line-clamp-2 text-[0.75rem] leading-[1.35] font-medium text-[#16181A]">
              Curve y = 3x intersects y = 4 &minus; x&sup2; at (1, 3); bounded
              integral region equals 19/6 across 3 comparison rows.
            </p>
          </div>
        )}
      </div>

      {/* Row 3: Signature Pop-Out Emerald Validation Bar (#FFFFFF on #0A7A5B = 5.25:1) */}
      <div className="relative -mx-6 my-2.5 flex items-center justify-between rounded-[9px] bg-[#0A7A5B] px-3.5 py-2 text-white shadow-[0_10px_22px_-4px_rgba(10,122,91,0.45)]">
        <span className="inline-flex items-center gap-1.5 text-[0.75rem] font-semibold">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          {card.bannerText}
        </span>
        <span className="shrink-0 font-mono text-[0.75rem] text-white">
          {card.shortcut}
        </span>
      </div>

      {/* Row 4: Status Chips Row (Icon + Text, locked single-row for uniform stack height) */}
      <div className="flex flex-nowrap items-center justify-between gap-2 pt-0.5">
        <div className="inline-flex shrink-0 items-center gap-1.5">
          <span
            className={
              card.activeChip === "flagged"
                ? "inline-flex items-center gap-1 rounded-[7px] border-[1.5px] border-[#DC2626] bg-[#FEF2F2] px-2 py-0.5 text-[0.75rem] font-semibold text-[#16181A]"
                : "inline-flex items-center gap-1 rounded-[7px] border border-[#F1EFE9] bg-[#FAF9F6] px-2 py-0.5 text-[0.75rem] font-semibold text-[#16181A]"
            }
          >
            Flagged
            <AlertCircle className="h-3 w-3 text-[#DC2626]" />
          </span>
          <span
            className={
              card.activeChip === "pending"
                ? "inline-flex items-center gap-1 rounded-[7px] border-[1.5px] border-[#D97706] bg-[#FEF3C7] px-2 py-0.5 text-[0.75rem] font-semibold text-[#16181A]"
                : "inline-flex items-center gap-1 rounded-[7px] border border-[#F1EFE9] bg-[#FAF9F6] px-2 py-0.5 text-[0.75rem] font-semibold text-[#16181A]"
            }
          >
            Pending
            <Clock className="h-3 w-3 text-[#D97706]" />
          </span>
          <span
            className={
              card.activeChip === "verified"
                ? "inline-flex items-center gap-1 rounded-[7px] border-[1.5px] border-[#0A7A5B] bg-[#ECFDF5] px-2 py-0.5 text-[0.75rem] font-semibold text-[#16181A]"
                : "inline-flex items-center gap-1 rounded-[7px] border border-[#F1EFE9] bg-[#FAF9F6] px-2 py-0.5 text-[0.75rem] font-semibold text-[#16181A]"
            }
          >
            Verified
            <CheckCircle2 className="h-3 w-3 text-[#0A7A5B]" />
          </span>
        </div>
        <span className="truncate whitespace-nowrap font-mono text-[0.75rem] text-[#5C646D]">
          {card.footerNote}
        </span>
      </div>
    </div>
  );
}

function AuthPreviewCarouselInner({
  integralMathMl,
  cipherMathMl,
}: AuthPreviewCarouselProps) {
  const shouldReduceMotion = useWorkspaceReducedMotion();
  const [step, setStep] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const activeIndex = step % CARD_COUNT;

  // Auto-switch every 3.5s; resets automatically whenever `step` changes (click/dot),
  // pauses on hover/focus, and disables completely under prefers-reduced-motion.
  useEffect(() => {
    if (shouldReduceMotion || isPaused) return;
    const timer = window.setInterval(() => {
      setStep((prev) => prev + 1);
    }, AUTO_SWITCH_MS);
    return () => window.clearInterval(timer);
  }, [step, isPaused, shouldReduceMotion]);

  const handleNext = () => {
    setStep((prev) => prev + 1);
  };

  const handleSelectDot = (targetIndex: number) => {
    const delta = (targetIndex - activeIndex + CARD_COUNT) % CARD_COUNT;
    if (delta === 0) return;
    setStep((prev) => prev + delta);
  };

  // Slots rendered back-to-front: slot 2 (back), slot 1 (middle), slot 0 (active front)
  const visibleSlots = shouldReduceMotion ? [0] : [2, 1, 0];

  const getSlotStyle = (slot: number) => {
    if (slot === 0) {
      return { x: 0, y: 0, scale: 1, opacity: 1, zIndex: 30 };
    }
    if (slot === 1) {
      return { x: 0, y: 12, scale: 0.95, opacity: 0.55, zIndex: 20 };
    }
    return { x: 0, y: 22, scale: 0.9, opacity: 0.25, zIndex: 10 };
  };

  return (
    <div
      className="relative z-10 my-auto flex flex-col items-center justify-center py-2 select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
    >
      {/* Stacked Card Deck Stage */}
      <div className="relative h-[13.75rem] w-full max-w-[24.5rem]">
        <AnimatePresence initial={false}>
          {visibleSlots.map((slot) => {
            const cardStep = step + slot;
            const card = PREVIEW_CARDS[cardStep % CARD_COUNT];
            const isFront = slot === 0;
            const target = getSlotStyle(slot);

            return (
              <motion.div
                key={cardStep}
                aria-hidden={!isFront ? true : undefined}
                onClick={isFront ? handleNext : undefined}
                initial={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { x: 0, y: 30, scale: 0.86, opacity: 0, zIndex: 5 }
                }
                animate={
                  shouldReduceMotion
                    ? { opacity: 1, zIndex: 30 }
                    : target
                }
                exit={
                  shouldReduceMotion
                    ? { opacity: 0, transition: { duration: 0.2 } }
                    : {
                        x: 28,
                        y: -10,
                        opacity: 0,
                        scale: 0.96,
                        zIndex: 40,
                        transition: { duration: 0.34, ease: EXIT_EASE },
                      }
                }
                transition={
                  shouldReduceMotion
                    ? { duration: 0.2 }
                    : SPRING_TRANSITION
                }
                style={{ transformOrigin: "center bottom" }}
                className={
                  isFront
                    ? "absolute inset-x-0 top-0 cursor-pointer"
                    : "pointer-events-none absolute inset-x-0 top-0"
                }
              >
                {isFront ? (
                  <PreviewCardBody
                    card={card}
                    integralMathMl={integralMathMl}
                    cipherMathMl={cipherMathMl}
                  />
                ) : (
                  /* Peeking back cards use identical card silhouette without exposed low-contrast text */
                  <div className="h-[13.25rem] rounded-[16px] border border-[#E4E2DC] bg-white shadow-[0_18px_36px_-12px_rgba(8,40,48,0.28)]" />
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Subtle Interactive Pagination Dots Below Stack */}
      <div
        role="group"
        aria-label="Workflow preview slides"
        className="mt-7 flex items-center justify-center gap-1.5"
      >
        {PREVIEW_CARDS.map((card, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleSelectDot(idx)}
              aria-label={`Show preview ${idx + 1} of ${CARD_COUNT}: ${card.title}`}
              aria-current={isActive ? "true" : undefined}
              className="group flex min-h-[24px] min-w-[24px] h-7 w-7 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span
                className={
                  isActive
                    ? "block h-1.5 w-5 rounded-full bg-white transition-all duration-300"
                    : "block h-1.5 w-1.5 rounded-full bg-white/40 transition-all duration-300 group-hover:bg-white/75"
                }
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AuthPreviewCarousel({
  integralMathMl,
  cipherMathMl,
}: AuthPreviewCarouselProps) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthPreviewCarouselInner
        integralMathMl={integralMathMl}
        cipherMathMl={cipherMathMl}
      />
    </MotionConfig>
  );
}
