"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Keyboard,
  RotateCcw,
  X,
} from "lucide-react";
import {
  DEMO_ACCOUNTS,
  buildSessionFromAccount,
  getDemoSessionSnapshot,
  saveDemoSession,
  signInWithSupabaseDemoPersona,
  subscribeDemoSession,
  type DemoSession,
} from "@/lib/demo-auth";
import {
  clearClientWorkspaceCache,
  syncWorkspaceFromServer,
} from "@/lib/demo-store";
import { canUseDemoSwitcher } from "@/lib/rbac";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  PAGE_GUIDE_META,
  ROLE_GUIDEBOOKS,
  getTourStepsForPage,
  type TourPlacement,
  type TourStep,
  type WorkspacePageId,
} from "@/lib/workspace-guide-data";
import type { CourseRole } from "@/types/database";

const TOUR_STORAGE_KEY = "equadoc_tour_progress_v2";
const TOUR_STORAGE_EVENT = "equadoc-tour-progress-change";

interface TourProgressState {
  completedPages: Partial<Record<WorkspacePageId, string>>;
  introSeenByUser: Record<string, string>;
}

const DEFAULT_TOUR_PROGRESS: TourProgressState = {
  completedPages: {},
  introSeenByUser: {},
};

const DEFAULT_SESSION: DemoSession = buildSessionFromAccount(DEMO_ACCOUNTS[0]);

let cachedRawProgress: string | null | undefined;
let cachedParsedProgress: TourProgressState = DEFAULT_TOUR_PROGRESS;

function subscribeTourProgress(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(TOUR_STORAGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(TOUR_STORAGE_EVENT, handler);
  };
}

function getTourProgressSnapshot(): TourProgressState {
  if (typeof window === "undefined") return DEFAULT_TOUR_PROGRESS;
  try {
    const raw = window.localStorage.getItem(TOUR_STORAGE_KEY);
    if (raw === cachedRawProgress) {
      return cachedParsedProgress;
    }
    cachedRawProgress = raw;
    if (!raw) {
      cachedParsedProgress = DEFAULT_TOUR_PROGRESS;
      return cachedParsedProgress;
    }
    const parsed = JSON.parse(raw) as Partial<TourProgressState>;
    cachedParsedProgress = {
      completedPages: parsed.completedPages ?? {},
      introSeenByUser: parsed.introSeenByUser ?? {},
    };
    return cachedParsedProgress;
  } catch {
    return DEFAULT_TOUR_PROGRESS;
  }
}

function getServerTourProgressSnapshot(): TourProgressState {
  return DEFAULT_TOUR_PROGRESS;
}

function saveTourProgress(next: TourProgressState): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(next);
    cachedRawProgress = serialized;
    cachedParsedProgress = next;
    window.localStorage.setItem(TOUR_STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(TOUR_STORAGE_EVENT));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

interface CutoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

interface ResolvedStep {
  step: TourStep;
  element: HTMLElement;
}

interface WorkspaceGuideContextValue {
  activePageId: WorkspacePageId | null;
  activeRole: CourseRole;
  isTourOpen: boolean;
  isGuidebookOpen: boolean;
  registerActivePage: (pageId: WorkspacePageId) => () => void;
  startTour: (pageId?: WorkspacePageId) => void;
  openGuidebook: (pageId?: WorkspacePageId) => void;
  closeGuidebook: () => void;
  hasSeenPageTour: (pageId: WorkspacePageId) => boolean;
}

const WorkspaceGuideContext = createContext<WorkspaceGuideContextValue | null>(
  null
);

export function useWorkspaceGuide(): WorkspaceGuideContextValue {
  const ctx = useContext(WorkspaceGuideContext);
  if (!ctx) {
    throw new Error(
      "useWorkspaceGuide must be used within a WorkspaceGuideProvider"
    );
  }
  return ctx;
}

function isVisibleTarget(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  const inertAncestor = el.closest("[inert]");
  if (inertAncestor && inertAncestor.id !== "equadoc-app-shell") return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findVisibleTarget(selector: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const candidates = Array.from(document.querySelectorAll(selector));
  return candidates.find(isVisibleTarget) ?? null;
}

function getElementCutout(el: HTMLElement, padding = 8): CutoutRect {
  const rect = el.getBoundingClientRect();
  const computedRadius = Number.parseFloat(
    window.getComputedStyle(el).borderRadius || "14"
  );
  const clampedRadius = Number.isFinite(computedRadius)
    ? Math.min(20, Math.max(8, computedRadius + 2))
    : 14;

  const x = Math.max(6, rect.left - padding);
  const y = Math.max(6, rect.top - padding);
  const maxWidth = Math.max(32, window.innerWidth - x - 6);
  const maxHeight = Math.max(32, window.innerHeight - y - 6);

  return {
    x,
    y,
    width: Math.min(rect.width + padding * 2, maxWidth),
    height: Math.min(rect.height + padding * 2, maxHeight),
    radius: clampedRadius,
  };
}

interface PopoverCoordinates {
  left: number;
  top: number;
  width: number;
  isBottomSheet: boolean;
}

function computePopoverPosition(
  cutout: CutoutRect,
  preferred: TourPlacement = "bottom",
  popoverHeight = 236,
  preferredWidth = 352
): PopoverCoordinates {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const edgeMargin = 12;
  const gap = 14;

  if (vw < 640) {
    return {
      left: edgeMargin,
      top: Math.max(edgeMargin, vh - popoverHeight - edgeMargin),
      width: Math.max(260, vw - edgeMargin * 2),
      isBottomSheet: true,
    };
  }

  const cardWidth = Math.min(preferredWidth, vw - edgeMargin * 2);

  const fitsBottom = cutout.y + cutout.height + gap + popoverHeight <= vh - edgeMargin;
  const fitsTop = cutout.y - gap - popoverHeight >= edgeMargin;
  const fitsRight = cutout.x + cutout.width + gap + cardWidth <= vw - edgeMargin;
  const fitsLeft = cutout.x - gap - cardWidth >= edgeMargin;

  const order: TourPlacement[] =
    preferred === "right"
      ? ["right", "bottom", "left", "top"]
      : preferred === "left"
        ? ["left", "bottom", "right", "top"]
        : preferred === "top"
          ? ["top", "bottom", "right", "left"]
          : ["bottom", "top", "right", "left"];

  const chosen = order.find((p) => {
    if (p === "bottom") return fitsBottom;
    if (p === "top") return fitsTop;
    if (p === "right") return fitsRight;
    return fitsLeft;
  });

  if (!chosen) {
    // Place away from the cutout vertically so focused controls are never obscured
    const targetInBottomHalf = cutout.y + cutout.height / 2 > vh * 0.55;
    return {
      left: Math.min(
        Math.max(edgeMargin, cutout.x + cutout.width / 2 - cardWidth / 2),
        vw - cardWidth - edgeMargin
      ),
      top: targetInBottomHalf
        ? edgeMargin
        : Math.max(edgeMargin, vh - popoverHeight - edgeMargin),
      width: cardWidth,
      isBottomSheet: false,
    };
  }

  let left = cutout.x;
  let top = cutout.y + cutout.height + gap;

  if (chosen === "bottom") {
    left = cutout.x + cutout.width / 2 - cardWidth / 2;
    top = cutout.y + cutout.height + gap;
  } else if (chosen === "top") {
    left = cutout.x + cutout.width / 2 - cardWidth / 2;
    top = cutout.y - popoverHeight - gap;
  } else if (chosen === "right") {
    left = cutout.x + cutout.width + gap;
    top = cutout.y + cutout.height / 2 - popoverHeight / 2;
  } else {
    left = cutout.x - cardWidth - gap;
    top = cutout.y + cutout.height / 2 - popoverHeight / 2;
  }

  return {
    left: Math.min(Math.max(edgeMargin, left), vw - cardWidth - edgeMargin),
    top: Math.min(Math.max(edgeMargin, top), vh - popoverHeight - edgeMargin),
    width: cardWidth,
    isBottomSheet: false,
  };
}

interface GuidebookIntroOverlayProps {
  onDismiss: () => void;
  onOpenWrittenGuide: () => void;
  onStartPageTour: () => void;
  onAnnounce: (message: string) => void;
}

/**
 * One-time first-login spotlight highlighting the top-right Role Guidebook icon
 * and introducing the two help options: Interactive Page Tour & Written Guide.
 */
function GuidebookIntroOverlay({
  onDismiss,
  onOpenWrittenGuide,
  onStartPageTour,
  onAnnounce,
}: GuidebookIntroOverlayProps) {
  const maskId = useId();
  const rawShouldReduceMotion = useReducedMotion();
  const shouldReduceMotion = Boolean(rawShouldReduceMotion);
  const [cutout, setCutout] = useState<CutoutRect | null>(null);
  const [popoverHeight, setPopoverHeight] = useState(320);

  const popoverRef = useRef<HTMLDivElement>(null);
  const primaryButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const syncCutout = () => {
      const target = findVisibleTarget('[data-tour="guidebook-trigger"]');
      if (!target) {
        setCutout(null);
        return;
      }
      setCutout(getElementCutout(target, 8));
    };

    const rafId = window.requestAnimationFrame(syncCutout);
    window.addEventListener("resize", syncCutout);
    window.addEventListener("scroll", syncCutout, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", syncCutout);
      window.removeEventListener("scroll", syncCutout, true);
    };
  }, []);

  useEffect(() => {
    if (!cutout || !popoverRef.current) return;
    const rafId = window.requestAnimationFrame(() => {
      if (popoverRef.current) {
        const measured = popoverRef.current.getBoundingClientRect().height;
        if (measured > 0) setPopoverHeight(measured);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [cutout]);

  useEffect(() => {
    if (!cutout) return;
    onAnnounce(
      "Welcome to EqualDoc. Spotlight opened on the top-right Guidebook icon with two help modes: Interactive Page Tour or Written Guide."
    );
    const rafId = window.requestAnimationFrame(() => {
      primaryButtonRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [cutout, onAnnounce]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onDismiss]);

  if (!cutout) return null;

  const morphTransition = shouldReduceMotion
    ? { duration: 0.01 }
    : { type: "spring" as const, stiffness: 280, damping: 30, mass: 0.85 };

  const popoverPos = computePopoverPosition(cutout, "bottom", popoverHeight, 368);

  return (
    <div
      className="fixed inset-0 z-[90]"
      data-equadoc-guidebook-intro="true"
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 cursor-default"
        onClick={onDismiss}
      />

      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <motion.rect
              initial={false}
              animate={{
                x: cutout.x,
                y: cutout.y,
                width: cutout.width,
                height: cutout.height,
                rx: cutout.radius,
                ry: cutout.radius,
              }}
              transition={morphTransition}
              fill="black"
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(22, 24, 26, 0.56)"
          mask={`url(#${maskId})`}
        />
      </svg>

      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{
          left: cutout.x,
          top: cutout.y,
          width: cutout.width,
          height: cutout.height,
          borderRadius: cutout.radius,
        }}
        transition={morphTransition}
        className="pointer-events-none fixed z-[91] border-2 border-[#0B5D6B] shadow-[0_0_0_4px_rgba(11,93,107,0.24),0_16px_36px_-10px_rgba(11,93,107,0.38)]"
      />

      <motion.div
        ref={popoverRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="eq-intro-title"
        aria-describedby="eq-intro-desc"
        tabIndex={-1}
        initial={shouldReduceMotion ? false : { opacity: 0, y: 8, scale: 0.98 }}
        animate={{
          opacity: 1,
          y: 0,
          scale: 1,
          left: popoverPos.left,
          top: popoverPos.top,
          width: popoverPos.width,
        }}
        transition={
          shouldReduceMotion
            ? { duration: 0.01 }
            : { type: "spring", stiffness: 290, damping: 30 }
        }
        className="fixed z-[92] rounded-[16px] border border-[#E4E2DC] bg-white p-4 text-[#16181A] shadow-[0_22px_50px_-14px_rgba(22,24,26,0.38)] focus:outline-none sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[0.75rem] font-bold tracking-[0.06em] text-[#0B5D6B] uppercase">
              First-Time Guide
            </span>
            <span className="rounded-[6px] bg-[#E6F2F4] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#0B5D6B]">
              Top-Right Help
            </span>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss welcome guide"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[7px] text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3">
          <h2
            id="eq-intro-title"
            className="text-[1rem] font-bold leading-[1.3] tracking-[-0.015em] text-[#16181A]"
          >
            Ever feel lost? Open the Guidebook icon here.
          </h2>
          <p
            id="eq-intro-desc"
            className="mt-1.5 text-[0.8125rem] leading-[1.55] text-[#5C646D]"
          >
            This top-right bookmark icon is always available on every workspace page and gives you two ways to learn:
          </p>
        </div>

        <ul className="mt-3 space-y-2">
          <li className="flex items-start gap-2.5 rounded-[10px] border border-[#ECEAE4] bg-[#FAF9F6] px-3 py-2">
            <Compass
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-[#0B5D6B]"
            />
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-semibold text-[#16181A]">
                1. Interactive Page Tour
              </p>
              <p className="text-[0.75rem] leading-[1.45] text-[#5C646D]">
                Real-time step-by-step spotlights over live buttons on this screen.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-2.5 rounded-[10px] border border-[#ECEAE4] bg-[#FAF9F6] px-3 py-2">
            <BookOpen
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-[#0B5D6B]"
            />
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-semibold text-[#16181A]">
                2. Written Guide &amp; Summary
              </p>
              <p className="text-[0.75rem] leading-[1.45] text-[#5C646D]">
                Quick text summary of how this page works and your role permissions.
              </p>
            </div>
          </li>
        </ul>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0EEE8] pt-3">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[2.125rem] cursor-pointer rounded-[8px] px-2.5 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A]"
          >
            Got it
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenWrittenGuide}
              className="inline-flex min-h-[2.125rem] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D1C9] bg-white px-3 py-1 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:bg-[#F7F5F0]"
            >
              <BookOpen aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
              <span>Read Text Guide</span>
            </button>

            <button
              ref={primaryButtonRef}
              type="button"
              onClick={onStartPageTour}
              className="inline-flex min-h-[2.125rem] cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#0B5D6B] px-3 py-1 text-[0.75rem] font-semibold text-white transition-colors hover:bg-[#084853]"
            >
              <span>Start Page Tour</span>
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

interface SpotlightTourOverlayProps {
  pageId: WorkspacePageId;
  role: CourseRole;
  onComplete: () => void;
  onDismiss: () => void;
  onAnnounce: (message: string) => void;
}

function SpotlightTourOverlay({
  pageId,
  role,
  onComplete,
  onDismiss,
  onAnnounce,
}: SpotlightTourOverlayProps) {
  const maskId = useId();
  const rawShouldReduceMotion = useReducedMotion();
  const shouldReduceMotion = Boolean(rawShouldReduceMotion);

  const [resolvedSteps, setResolvedSteps] = useState<ResolvedStep[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [cutout, setCutout] = useState<CutoutRect | null>(null);
  const [popoverHeight, setPopoverHeight] = useState(236);

  const popoverRef = useRef<HTMLDivElement>(null);
  const primaryButtonRef = useRef<HTMLButtonElement>(null);

  const resolveStepsForCurrentPage = useCallback(() => {
    const rawSteps = getTourStepsForPage(pageId, role);
    const resolved: ResolvedStep[] = [];
    for (const step of rawSteps) {
      const target = findVisibleTarget(step.selector);
      if (target) {
        resolved.push({ step, element: target });
      }
    }
    return resolved;
  }, [pageId, role]);

  // Resolve available visible targets cleanly on mount
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const resolved = resolveStepsForCurrentPage();
      if (resolved.length === 0) {
        onDismiss();
        return;
      }
      setResolvedSteps(resolved);
      setStepIndex(0);
      setCutout(getElementCutout(resolved[0].element));
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [onDismiss, resolveStepsForCurrentPage]);

  const safeIndex =
    resolvedSteps.length > 0
      ? Math.min(stepIndex, resolvedSteps.length - 1)
      : 0;
  const activeEntry = resolvedSteps[safeIndex] ?? null;

  // Measure target rect & keep synced with ResizeObserver / scroll / resize
  useEffect(() => {
    if (!activeEntry) return;
    const target = activeEntry.element;

    const initialRect = target.getBoundingClientRect();
    const outOfView =
      initialRect.top < 78 || initialRect.bottom > window.innerHeight - 28;
    if (outOfView) {
      target.scrollIntoView({
        behavior: shouldReduceMotion ? "auto" : "smooth",
        block: "center",
      });
    }

    const syncRect = () => {
      if (!target.isConnected) return;
      setCutout(getElementCutout(target));
    };

    let frameId = 0;
    let ticks = 0;
    const settleLoop = () => {
      syncRect();
      ticks += 1;
      if (ticks < 28) {
        frameId = window.requestAnimationFrame(settleLoop);
      }
    };
    frameId = window.requestAnimationFrame(settleLoop);

    const resizeObserver = new ResizeObserver(syncRect);
    resizeObserver.observe(target);
    resizeObserver.observe(document.documentElement);

    const handleWindowChange = () => syncRect();
    window.addEventListener("resize", handleWindowChange, { passive: true });
    window.addEventListener("scroll", handleWindowChange, {
      passive: true,
      capture: true,
    });

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleWindowChange);
      window.removeEventListener("scroll", handleWindowChange, {
        capture: true,
      });
    };
  }, [activeEntry, shouldReduceMotion]);

  // Measure popover height dynamically so clamping is exact even with zoom / 200% text
  useEffect(() => {
    if (!popoverRef.current) return;
    const el = popoverRef.current;
    const updateHeight = () => {
      const next = el.getBoundingClientRect().height;
      if (next > 0) setPopoverHeight(next);
    };
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [safeIndex]);

  // Announce step change politely & route initial keyboard focus into popover
  useEffect(() => {
    if (!activeEntry) return;
    const total = resolvedSteps.length;
    onAnnounce(
      `Guided tour, step ${safeIndex + 1} of ${total}: ${activeEntry.step.title}. ${activeEntry.step.description}`
    );

    const focusTimer = window.requestAnimationFrame(() => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(document.activeElement)
      ) {
        primaryButtonRef.current?.focus();
      }
    });

    return () => window.cancelAnimationFrame(focusTimer);
  }, [activeEntry, resolvedSteps.length, safeIndex, onAnnounce]);

  const handleNext = useCallback(() => {
    if (safeIndex >= resolvedSteps.length - 1) {
      onComplete();
      return;
    }
    setStepIndex((prev) => Math.min(prev + 1, resolvedSteps.length - 1));
  }, [safeIndex, resolvedSteps.length, onComplete]);

  const handlePrev = useCallback(() => {
    setStepIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  // Keyboard navigation + Esc + Tab wrap focus trap inside the tour popover
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onDismiss();
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        handlePrev();
        return;
      }

      if (event.key === "Tab" && popoverRef.current) {
        const focusables = Array.from(
          popoverRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (!popoverRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
          return;
        }

        if (event.shiftKey && active === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onDismiss, handleNext, handlePrev]);

  if (!activeEntry || !cutout) return null;

  const morphTransition = shouldReduceMotion
    ? { duration: 0.01 }
    : { type: "spring" as const, stiffness: 280, damping: 30, mass: 0.85 };

  const popoverPos = computePopoverPosition(
    cutout,
    activeEntry.step.preferredPlacement,
    popoverHeight
  );
  const isLastStep = safeIndex === resolvedSteps.length - 1;
  const roleBadge = ROLE_GUIDEBOOKS[role].roleBadge;

  return (
    <div
      className="fixed inset-0 z-[90]"
      data-equadoc-tour-overlay="true"
    >
      {/* Click-absorbing backdrop so stray pointer events do not hit dimmed controls */}
      <div
        aria-hidden="true"
        className="fixed inset-0 cursor-default"
        onClick={onDismiss}
      />

      {/* Custom SVG Cutout Mask Backdrop */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <motion.rect
              initial={false}
              animate={{
                x: cutout.x,
                y: cutout.y,
                width: cutout.width,
                height: cutout.height,
                rx: cutout.radius,
                ry: cutout.radius,
              }}
              transition={morphTransition}
              fill="black"
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(22, 24, 26, 0.56)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Smooth Morphing Spotlight Highlight Ring */}
      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{
          left: cutout.x,
          top: cutout.y,
          width: cutout.width,
          height: cutout.height,
          borderRadius: cutout.radius,
        }}
        transition={morphTransition}
        className="pointer-events-none fixed z-[91] border-2 border-[#0B5D6B] shadow-[0_0_0_4px_rgba(11,93,107,0.22),0_16px_36px_-10px_rgba(11,93,107,0.34)]"
      />

      {/* Floating Editorial Step Popover */}
      <motion.div
        ref={popoverRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="eq-tour-title"
        aria-describedby="eq-tour-desc"
        tabIndex={-1}
        initial={false}
        animate={{
          left: popoverPos.left,
          top: popoverPos.top,
          width: popoverPos.width,
        }}
        transition={
          shouldReduceMotion
            ? { duration: 0.01 }
            : { type: "spring", stiffness: 290, damping: 32, mass: 0.85 }
        }
        className="fixed z-[92] rounded-[16px] border border-[#E4E2DC] bg-white p-4 text-[#16181A] shadow-[0_22px_50px_-14px_rgba(22,24,26,0.38)] focus:outline-none sm:p-5"
      >
        {/* Top Metadata Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[0.75rem] font-bold tracking-[0.06em] text-[#0B5D6B] uppercase">
              Step {safeIndex + 1} of {resolvedSteps.length}
            </span>
            <span className="rounded-[6px] bg-[#E6F2F4] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#0B5D6B]">
              {roleBadge}
            </span>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close guided tour"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[7px] text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        {/* Step Progress Segments */}
        <div
          aria-hidden="true"
          className="mt-2.5 flex items-center gap-1"
        >
          {resolvedSteps.map((entry, idx) => (
            <span
              key={entry.step.id}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors duration-200",
                idx <= safeIndex ? "bg-[#0B5D6B]" : "bg-[#ECEAE4]"
              )}
            />
          ))}
        </div>

        {/* Self-Contained Step Content */}
        <motion.div
          key={activeEntry.step.id}
          initial={shouldReduceMotion ? false : { opacity: 0.4, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.01 : 0.16 }}
          className="mt-3"
        >
          <h2
            id="eq-tour-title"
            className="text-[1rem] font-bold leading-[1.3] tracking-[-0.015em] text-[#16181A]"
          >
            {activeEntry.step.title}
          </h2>
          <p
            id="eq-tour-desc"
            className="mt-1.5 text-[0.8125rem] leading-[1.55] text-[#5C646D]"
          >
            {activeEntry.step.description}
          </p>
        </motion.div>

        {/* Footer Controls */}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0EEE8] pt-3">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[2.125rem] cursor-pointer rounded-[8px] px-2.5 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A]"
          >
            Skip
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrev}
              disabled={safeIndex === 0}
              aria-label="Previous step"
              className="inline-flex min-h-[2.125rem] min-w-[2.125rem] cursor-pointer items-center justify-center rounded-[8px] border border-[#D4D1C9] bg-white px-2 text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:bg-[#F7F5F0] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
            </button>

            <button
              ref={primaryButtonRef}
              type="button"
              onClick={handleNext}
              className="inline-flex min-h-[2.125rem] cursor-pointer items-center gap-1 rounded-[8px] bg-[#0B5D6B] px-3.5 py-1 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853]"
            >
              <span>{isLastStep ? "Done" : "Next"}</span>
              {isLastStep ? (
                <Check aria-hidden="true" className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

interface RoleGuidebookDialogProps {
  isOpen: boolean;
  pageId: WorkspacePageId;
  activeRole: CourseRole;
  allowDemoSwitch: boolean;
  hasSeenTour: boolean;
  onClose: () => void;
  onReplayTour: () => void;
}

function RoleGuidebookDialog({
  isOpen,
  pageId,
  activeRole,
  allowDemoSwitch,
  hasSeenTour,
  onClose,
  onReplayTour,
}: RoleGuidebookDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [roleOverride, setRoleOverride] = useState<CourseRole | null>(null);
  const selectedRole = roleOverride ?? activeRole;

  // Native <dialog> showModal() / close() lifecycle
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Handle close event + Safari closedby light-dismiss fallback (modern-web-guidance: dialog & light-dismiss-a-dialog)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      setRoleOverride(null);
      onClose();
    };

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype)) {
        pressedOutside = isOutside(e);
      }
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (
        !("closedBy" in HTMLDialogElement.prototype) &&
        pressedOutside &&
        isOutside(e)
      ) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onClose]);

  const roleGuide = ROLE_GUIDEBOOKS[selectedRole];
  const pageMeta = PAGE_GUIDE_META[pageId];
  const isViewingCurrentRole = selectedRole === activeRole;

  const handleSwitchDemoRole = async () => {
    if (!allowDemoSwitch) return;
    const account = DEMO_ACCOUNTS.find((a) => a.role === selectedRole);
    if (!account) return;
    if (isSupabaseConfigured()) {
      try {
        clearClientWorkspaceCache();
        await signInWithSupabaseDemoPersona(account.role);
        await syncWorkspaceFromServer();
        dialogRef.current?.close();
        window.location.reload();
        return;
      } catch {
        // Fallback below for offline demo mode
      }
    }
    saveDemoSession(buildSessionFromAccount(account));
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="eq-guidebook-title"
      className="equadoc-guide-drawer fixed inset-y-0 right-0 m-0 ml-auto h-dvh max-h-dvh w-full max-w-[27.5rem] border-l border-[#E4E2DC] bg-[#FAF9F5] p-0 text-[#16181A] shadow-[0_24px_60px_-16px_rgba(22,24,26,0.32)] backdrop:bg-[#16181A]/45"
    >
      <div className="flex h-full flex-col">
        {/* Sticky Sheet Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#E4E2DC] bg-white px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#0B5D6B]/15 bg-[#E6F2F4] text-[#0B5D6B]">
              <BookMarked aria-hidden="true" className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h2
                id="eq-guidebook-title"
                className="truncate text-[1rem] font-bold tracking-[-0.015em] text-[#16181A]"
              >
                User Guidebook
              </h2>
              <p className="truncate font-mono text-[0.75rem] font-medium text-[#5C646D]">
                {pageMeta.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            aria-label="Close guidebook"
            className="flex min-h-[2.375rem] min-w-[2.375rem] cursor-pointer items-center justify-center rounded-[9px] border border-[#E4E2DC] bg-white text-[#5C646D] transition-colors hover:border-[#0B5D6B] hover:bg-[#F7F5F0] hover:text-[#16181A]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Editorial Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* 1. Interactive Spotlight Tour Action Card */}
          <section
            aria-label="Page walkthrough"
            className="rounded-[16px] border border-[#0B5D6B]/20 bg-white p-4 shadow-[0_2px_10px_-4px_rgba(11,93,107,0.08)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 font-mono text-[0.75rem] font-semibold",
                    hasSeenTour
                      ? "bg-[#ECFDF5] text-[#0A5C44]"
                      : "bg-[#E6F2F4] text-[#0B5D6B]"
                  )}
                >
                  {hasSeenTour ? (
                    <>
                      <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
                      <span>Tour Completed</span>
                    </>
                  ) : (
                    <>
                      <Compass aria-hidden="true" className="h-3 w-3" />
                      <span>Interactive Tour</span>
                    </>
                  )}
                </span>
                <h2 className="mt-2 text-[0.9375rem] font-bold text-[#16181A]">
                  {pageMeta.title}
                </h2>
                <p className="mt-0.5 text-[0.75rem] leading-[1.45] text-[#5C646D]">
                  {pageMeta.subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onReplayTour}
              className="mt-3.5 inline-flex min-h-[2.5rem] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#0B5D6B] px-3.5 py-2 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853]"
            >
              {hasSeenTour ? (
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Compass aria-hidden="true" className="h-4 w-4" />
              )}
              <span>{hasSeenTour ? "Replay Tour" : "Start Page Tour"}</span>
            </button>
          </section>

          {/* 2. Role Switcher Tabs (All 4 EqualDoc Roles) */}
          <section aria-labelledby="guide-role-heading">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="guide-role-heading"
                className="text-[0.75rem] font-bold tracking-[0.05em] text-[#5C646D] uppercase"
              >
                Role Handbook
              </h2>
              <span className="font-mono text-[0.75rem] text-[#5C646D]">
                Active: {ROLE_GUIDEBOOKS[activeRole].roleBadge}
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Select user role guide"
              className="mt-2 grid grid-cols-4 gap-1 rounded-[11px] border border-[#E4E2DC] bg-white p-1"
            >
              {DEMO_ACCOUNTS.map((account) => {
                const isSelected = selectedRole === account.role;
                const isActive = activeRole === account.role;
                return (
                  <button
                    key={account.role}
                    type="button"
                    role="tab"
                    id={`guide-tab-${account.role}`}
                    aria-selected={isSelected}
                    aria-controls={`guide-panel-${account.role}`}
                    onClick={() => setRoleOverride(account.role)}
                    className={cn(
                      "relative inline-flex min-h-[2.25rem] cursor-pointer items-center justify-center gap-1 rounded-[8px] px-2 py-1 text-[0.75rem] font-semibold transition-colors",
                      isSelected
                        ? "bg-[#0B5D6B] text-white"
                        : "text-[#5C646D] hover:bg-[#F7F5F0] hover:text-[#16181A]"
                    )}
                  >
                    <span>{account.roleBadge}</span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isSelected ? "bg-[#6EE7B7]" : "bg-[#0A7A5B]"
                        )}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Role Tabpanel */}
            <div
              role="tabpanel"
              id={`guide-panel-${roleGuide.role}`}
              aria-labelledby={`guide-tab-${roleGuide.role}`}
              className="mt-3 rounded-[16px] border border-[#E4E2DC] bg-white p-4 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.04)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[0.9375rem] font-bold text-[#16181A]">
                    {roleGuide.roleLabel}
                  </h3>
                  <p className="font-mono text-[0.75rem] font-medium text-[#0B5D6B]">
                    {roleGuide.tagline}
                  </p>
                </div>

                {isViewingCurrentRole ? (
                  <span className="rounded-[6px] bg-[#ECFDF5] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#0A5C44]">
                    Current Role
                  </span>
                ) : allowDemoSwitch ? (
                  <button
                    type="button"
                    onClick={() => void handleSwitchDemoRole()}
                    className="inline-flex min-h-[2rem] cursor-pointer items-center gap-1 rounded-[8px] border border-[#0B5D6B]/30 bg-[#E6F2F4] px-2.5 py-1 text-[0.75rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#0B5D6B] hover:text-white"
                  >
                    <span>Use {roleGuide.roleBadge} Role</span>
                    <ArrowRight aria-hidden="true" className="h-3 w-3" />
                  </button>
                ) : null}
              </div>

              <p className="mt-2.5 text-[0.8125rem] leading-[1.55] text-[#5C646D]">
                {roleGuide.summary}
              </p>

              {/* Capabilities */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {roleGuide.capabilities.map((cap) => (
                  <span
                    key={cap}
                    className="rounded-[6px] border border-[#E4E2DC] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[0.75rem] font-medium text-[#16181A]"
                  >
                    {cap}
                  </span>
                ))}
              </div>

              {/* 3-Step Quick Workflow */}
              <ol className="mt-4 space-y-2.5 border-t border-[#F0EEE8] pt-3.5">
                {roleGuide.steps.map((step, index) => (
                  <li
                    key={step.title}
                    className="flex items-start gap-2.5 rounded-[11px] bg-[#FAF9F5] p-3"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-[#0B5D6B] font-mono text-[0.75rem] font-bold text-white">
                      0{index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[0.8125rem] font-bold text-[#16181A]">
                        {step.title}
                      </div>
                      <p className="mt-0.5 text-[0.75rem] leading-[1.45] text-[#5C646D]">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* 3. Contextual Tips for Active Page */}
          <section
            aria-labelledby="guide-tips-heading"
            className="rounded-[16px] border border-[#E4E2DC] bg-white p-4"
          >
            <h2
              id="guide-tips-heading"
              className="text-[0.8125rem] font-bold text-[#16181A]"
            >
              Tips for {pageMeta.title}
            </h2>
            <ul className="mt-2.5 space-y-2">
              {pageMeta.tips.map((tip) => (
                <li
                  key={tip}
                  className="flex items-start gap-2 text-[0.75rem] leading-[1.5] text-[#5C646D]"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0B5D6B]"
                  />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 4. Keyboard Shortcuts */}
          <section
            aria-labelledby="guide-shortcuts-heading"
            className="rounded-[16px] border border-[#E4E2DC] bg-white p-4"
          >
            <div className="flex items-center gap-1.5">
              <Keyboard aria-hidden="true" className="h-4 w-4 text-[#0B5D6B]" />
              <h2
                id="guide-shortcuts-heading"
                className="text-[0.8125rem] font-bold text-[#16181A]"
              >
                Keyboard Shortcuts
              </h2>
            </div>
            <ul className="mt-2.5 space-y-2">
              {pageMeta.shortcuts.map((shortcut) => (
                <li
                  key={shortcut.keys}
                  className="flex items-center justify-between gap-3 text-[0.75rem]"
                >
                  <span className="text-[#5C646D]">{shortcut.label}</span>
                  <kbd className="shrink-0 rounded-[6px] border border-[#D4D1C9] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#16181A]">
                    {shortcut.keys}
                  </kbd>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </dialog>
  );
}

export function WorkspaceGuideProvider({
  children,
}: {
  children: ReactNode;
}) {
  const rawSession = useSyncExternalStore(
    subscribeDemoSession,
    getDemoSessionSnapshot,
    () => null
  );

  const session = useMemo<DemoSession>(() => {
    if (!rawSession) return DEFAULT_SESSION;
    try {
      return JSON.parse(rawSession) as DemoSession;
    } catch {
      return DEFAULT_SESSION;
    }
  }, [rawSession]);

  const tourProgress = useSyncExternalStore(
    subscribeTourProgress,
    getTourProgressSnapshot,
    getServerTourProgressSnapshot
  );

  const [registeredPages, setRegisteredPages] = useState<WorkspacePageId[]>(
    []
  );
  const activePageId: WorkspacePageId | null =
    registeredPages.length > 0
      ? registeredPages[registeredPages.length - 1]
      : null;

  const [openTourPage, setOpenTourPage] = useState<WorkspacePageId | null>(null);
  const [openGuidebookPage, setOpenGuidebookPage] =
    useState<WorkspacePageId | null>(null);
  const [openIntroUserKey, setOpenIntroUserKey] = useState<string | null>(null);
  const [tourSessionId, setTourSessionId] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const introUserKey = rawSession
    ? (session.user.id || session.user.email || "guest").trim().toLowerCase()
    : null;

  const isTourOpen = openTourPage !== null && openTourPage === activePageId;
  const isGuidebookOpen =
    openGuidebookPage !== null && openGuidebookPage === activePageId;
  const isIntroOpen =
    activePageId === "courses" &&
    Boolean(introUserKey && openIntroUserKey === introUserKey) &&
    !isTourOpen &&
    !isGuidebookOpen;
  const tourPageId: WorkspacePageId = openTourPage ?? activePageId ?? "courses";
  const guidebookPageId: WorkspacePageId =
    openGuidebookPage ?? activePageId ?? "courses";

  const shellRef = useRef<HTMLDivElement>(null);
  const invokerRef = useRef<HTMLElement | null>(null);
  const autoTriggeredUsersRef = useRef<Set<string>>(new Set());

  const registerActivePage = useCallback((pageId: WorkspacePageId) => {
    setRegisteredPages((prev) => [...prev, pageId]);
    return () => {
      setRegisteredPages((prev) => {
        const idx = prev.lastIndexOf(pageId);
        if (idx === -1) return prev;
        return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
      });
    };
  }, []);

  // Toggle inert on background app shell while Spotlight Tour or First-Login Guidebook Intro is open (WCAG 2.2 AA)
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    shell.inert = isTourOpen || isIntroOpen;
    return () => {
      shell.inert = false;
    };
  }, [isTourOpen, isIntroOpen]);

  const restoreFocusAfterTour = useCallback(() => {
    const shell = shellRef.current;
    if (shell) shell.inert = false;

    window.requestAnimationFrame(() => {
      const invoker = invokerRef.current;
      if (invoker && invoker.isConnected && isVisibleTarget(invoker)) {
        invoker.focus();
      } else {
        document.getElementById("main-content")?.focus();
      }
      invokerRef.current = null;
    });
  }, []);

  const markPageCompleted = useCallback(
    (pageId: WorkspacePageId, userKeyToMark?: string | null) => {
      const latest = getTourProgressSnapshot();
      const nextIntroMap = { ...latest.introSeenByUser };
      if (userKeyToMark) {
        nextIntroMap[userKeyToMark] =
          nextIntroMap[userKeyToMark] ?? new Date().toISOString();
      }
      saveTourProgress({
        completedPages: {
          ...latest.completedPages,
          [pageId]: new Date().toISOString(),
        },
        introSeenByUser: nextIntroMap,
      });
    },
    []
  );

  const startTour = useCallback(
    (explicitPageId?: WorkspacePageId) => {
      const targetPage = explicitPageId ?? activePageId;
      if (!targetPage) return;

      if (
        !invokerRef.current &&
        document.activeElement instanceof HTMLElement
      ) {
        invokerRef.current = document.activeElement;
      }

      setOpenIntroUserKey(null);
      setOpenGuidebookPage(null);
      setTourSessionId((prev) => prev + 1);
      setOpenTourPage(targetPage);
    },
    [activePageId]
  );

  const handleCompleteTour = useCallback(() => {
    setOpenTourPage(null);
    markPageCompleted(tourPageId, introUserKey);
    setLiveAnnouncement("Guided tour completed.");
    restoreFocusAfterTour();
  }, [tourPageId, introUserKey, markPageCompleted, restoreFocusAfterTour]);

  const handleDismissTour = useCallback(() => {
    setOpenTourPage(null);
    markPageCompleted(tourPageId, introUserKey);
    setLiveAnnouncement("Guided tour closed.");
    restoreFocusAfterTour();
  }, [tourPageId, introUserKey, markPageCompleted, restoreFocusAfterTour]);

  const handleDismissIntro = useCallback(() => {
    setOpenIntroUserKey(null);
    if (introUserKey) {
      const latest = getTourProgressSnapshot();
      saveTourProgress({
        ...latest,
        introSeenByUser: {
          ...latest.introSeenByUser,
          [introUserKey]: new Date().toISOString(),
        },
      });
    }
    setLiveAnnouncement("Welcome guide closed.");
    restoreFocusAfterTour();
  }, [introUserKey, restoreFocusAfterTour]);

  const handleOpenGuidebookFromIntro = useCallback(() => {
    setOpenIntroUserKey(null);
    if (introUserKey) {
      const latest = getTourProgressSnapshot();
      saveTourProgress({
        ...latest,
        introSeenByUser: {
          ...latest.introSeenByUser,
          [introUserKey]: new Date().toISOString(),
        },
      });
    }
    setOpenGuidebookPage("courses");
  }, [introUserKey]);

  const handleStartTourFromIntro = useCallback(() => {
    setOpenIntroUserKey(null);
    if (introUserKey) {
      const latest = getTourProgressSnapshot();
      saveTourProgress({
        ...latest,
        introSeenByUser: {
          ...latest.introSeenByUser,
          [introUserKey]: new Date().toISOString(),
        },
      });
    }
    const guideTrigger = findVisibleTarget('[data-tour="guidebook-trigger"]');
    if (guideTrigger) {
      invokerRef.current = guideTrigger;
    }
    setTourSessionId((prev) => prev + 1);
    setOpenTourPage("courses");
  }, [introUserKey]);

  const openGuidebook = useCallback(
    (explicitPageId?: WorkspacePageId) => {
      const targetPage = explicitPageId ?? activePageId;
      if (!targetPage) return;
      setOpenIntroUserKey(null);
      if (isTourOpen) {
        setOpenTourPage(null);
      }
      setOpenGuidebookPage(targetPage);
    },
    [activePageId, isTourOpen]
  );

  const closeGuidebook = useCallback(() => {
    setOpenGuidebookPage(null);
  }, []);

  const handleReplayFromGuidebook = useCallback(() => {
    const targetPage = guidebookPageId;
    const guideTrigger = findVisibleTarget('[data-tour="guidebook-trigger"]');
    if (guideTrigger) {
      invokerRef.current = guideTrigger;
    }
    setOpenGuidebookPage(null);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setTourSessionId((prev) => prev + 1);
        setOpenTourPage(targetPage);
      });
    });
  }, [guidebookPageId]);

  const hasSeenPageTour = useCallback(
    (pageId: WorkspacePageId) =>
      Boolean(tourProgress.completedPages[pageId]),
    [tourProgress.completedPages]
  );

  // Auto-launch ONE-TIME Guidebook Spotlight on a user's first login to /courses
  useEffect(() => {
    if (activePageId !== "courses") return;
    if (!introUserKey) return;
    // Demo visitors came to see the product; the guide stays one click away
    if (canUseDemoSwitcher(session)) return;
    if (autoTriggeredUsersRef.current.has(introUserKey)) return;
    if (tourProgress.introSeenByUser[introUserKey]) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (document.querySelector("dialog[open]") || isGuidebookOpen) return;
      autoTriggeredUsersRef.current.add(introUserKey);
      const latest = getTourProgressSnapshot();
      saveTourProgress({
        ...latest,
        introSeenByUser: {
          ...latest.introSeenByUser,
          [introUserKey]: new Date().toISOString(),
        },
      });
      invokerRef.current = findVisibleTarget('[data-tour="guidebook-trigger"]');
      setOpenIntroUserKey(introUserKey);
    }, 750);

    return () => window.clearTimeout(timer);
  }, [
    activePageId,
    introUserKey,
    isGuidebookOpen,
    session,
    tourProgress.introSeenByUser,
  ]);

  // Global WCAG 2.1.4 modifier shortcut: Alt+Shift+G opens/closes the Role Guidebook
  useEffect(() => {
    if (!activePageId) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.altKey &&
        event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        event.key.toLowerCase() === "g"
      ) {
        event.preventDefault();
        if (isTourOpen) return;
        setOpenGuidebookPage((prev) =>
          prev === activePageId ? null : activePageId
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activePageId, isTourOpen]);

  const contextValue = useMemo<WorkspaceGuideContextValue>(
    () => ({
      activePageId,
      activeRole: session.role,
      isTourOpen,
      isGuidebookOpen,
      registerActivePage,
      startTour,
      openGuidebook,
      closeGuidebook,
      hasSeenPageTour,
    }),
    [
      activePageId,
      session.role,
      isTourOpen,
      isGuidebookOpen,
      registerActivePage,
      startTour,
      openGuidebook,
      closeGuidebook,
      hasSeenPageTour,
    ]
  );

  return (
    <WorkspaceGuideContext.Provider value={contextValue}>
      <div id="equadoc-app-shell" ref={shellRef} className="min-h-dvh">
        {children}
      </div>

      {/* Centralized Polite Live Region Outside Inert Shell (WCAG 4.1.3) */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {liveAnnouncement}
      </div>

      {/* First-Login Guidebook Icon Spotlight */}
      {isIntroOpen && (
        <GuidebookIntroOverlay
          onDismiss={handleDismissIntro}
          onOpenWrittenGuide={handleOpenGuidebookFromIntro}
          onStartPageTour={handleStartTourFromIntro}
          onAnnounce={setLiveAnnouncement}
        />
      )}

      {/* Spotlight Product Tour (Custom SVG Cutout Mask + Framer Motion) */}
      {isTourOpen && (
        <SpotlightTourOverlay
          key={tourSessionId}
          pageId={tourPageId}
          role={session.role}
          onComplete={handleCompleteTour}
          onDismiss={handleDismissTour}
          onAnnounce={setLiveAnnouncement}
        />
      )}

      {/* Native <dialog> Role-Aware Interactive Guidebook */}
      <RoleGuidebookDialog
        isOpen={isGuidebookOpen}
        pageId={guidebookPageId}
        activeRole={session.role}
        allowDemoSwitch={canUseDemoSwitcher(session)}
        hasSeenTour={hasSeenPageTour(guidebookPageId)}
        onClose={closeGuidebook}
        onReplayTour={handleReplayFromGuidebook}
      />
    </WorkspaceGuideContext.Provider>
  );
}

export interface WorkspaceGuideButtonProps {
  pageId: WorkspacePageId;
  className?: string;
  registerPage?: boolean;
}

/**
 * Clean non-AI-slop topbar icon button (BookMarked) anchored at the far right
 * of every workspace header to open the Role Guidebook & Spotlight Tour.
 */
export function WorkspaceGuideButton({
  pageId,
  className,
  registerPage = true,
}: WorkspaceGuideButtonProps) {
  const { registerActivePage, openGuidebook, hasSeenPageTour } =
    useWorkspaceGuide();

  useEffect(() => {
    if (!registerPage) return;
    return registerActivePage(pageId);
  }, [pageId, registerActivePage, registerPage]);

  const unseen = !hasSeenPageTour(pageId);

  return (
    <button
      type="button"
      data-tour="guidebook-trigger"
      onClick={() => openGuidebook(pageId)}
      aria-label="Open role guidebook and page tour"
      className={cn(
        "group/guide relative inline-flex min-h-[2.375rem] min-w-[2.375rem] shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-[#D4D1C9] bg-white text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:bg-[#E6F2F4] hover:text-[#0B5D6B] sm:min-h-[2.5rem] sm:min-w-[2.5rem]",
        className
      )}
    >
      <BookMarked aria-hidden="true" className="h-[1.0625rem] w-[1.0625rem]" />
      {unseen && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#0B5D6B] ring-2 ring-white"
        />
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-full right-0 z-50 mt-2 translate-y-1 whitespace-nowrap rounded-[8px] bg-[#16181A] px-2.5 py-1.5 text-[0.75rem] font-semibold text-white opacity-0 shadow-[0_10px_24px_-6px_rgba(22,24,26,0.32)] transition-all duration-150 group-hover/guide:translate-y-0 group-hover/guide:opacity-100 group-focus-visible/guide:translate-y-0 group-focus-visible/guide:opacity-100"
      >
        Role Guidebook
      </span>
    </button>
  );
}
