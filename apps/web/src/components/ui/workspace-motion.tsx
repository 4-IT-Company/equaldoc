"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { cn } from "@/lib/utils";

gsap.registerPlugin(useGSAP);

const NUMBER_FORMATTER = new Intl.NumberFormat("en-US");

function formatMetric(value: number, prefix: string, suffix: string): string {
  return `${prefix}${NUMBER_FORMATTER.format(Math.round(value))}${suffix}`;
}

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useWorkspaceReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  );
}

/**
 * Pure GSAP entrance choreography extracted from the GlassyDashboard animation
 * grammar (focus-in stage, staggered cards/sections, horizontal meter scaleX,
 * and vertical chart bars scaleY) — strictly non-intrusive: runs once per
 * mount/route arrival and clears all inline props immediately after settling.
 */
export function useWorkspaceEntrance(
  scopeRef: React.RefObject<HTMLElement | null>,
  deps: readonly unknown[] = []
) {
  const reduced = useWorkspaceReducedMotion();

  useGSAP(
    () => {
      const root = scopeRef.current;
      if (!root || reduced) return;

      const stage = [
        ...(root.matches("[data-eq-stage]") ? [root] : []),
        ...Array.from(root.querySelectorAll<HTMLElement>("[data-eq-stage]")),
      ];
      const columns = Array.from(
        root.querySelectorAll<HTMLElement>("[data-eq-column]")
      );
      const fills = root.querySelectorAll<HTMLElement>("[data-eq-fill]");
      const bars = root.querySelectorAll<HTMLElement>("[data-eq-bar]");

      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

      if (stage.length > 0) {
        tl.fromTo(
          stage,
          { opacity: 0.84, filter: "blur(2px)" },
          {
            opacity: 1,
            filter: "blur(0px)",
            duration: 0.26,
            clearProps: "opacity,filter",
          },
          0
        );
      }

      const animateEnterGroup = (
        elements: HTMLElement[],
        startAt: number
      ) => {
        if (elements.length === 0) return;
        const step = Math.min(0.055, 0.28 / Math.max(1, elements.length - 1));
        tl.from(
          elements,
          {
            y: 12,
            opacity: 0,
            stagger: step,
            duration: 0.42,
            clearProps: "transform,opacity",
          },
          startAt
        );
      };

      if (columns.length > 0) {
        // Animate top-level elements outside columns first, then cascade each column in parallel
        const columnElementsSet = new Set<HTMLElement>();
        const columnGroups: HTMLElement[][] = [];

        for (const col of columns) {
          const colEnters = Array.from(
            col.querySelectorAll<HTMLElement>("[data-eq-enter]")
          );
          for (const el of colEnters) columnElementsSet.add(el);
          if (colEnters.length > 0) columnGroups.push(colEnters);
        }

        const standaloneEnters = Array.from(
          root.querySelectorAll<HTMLElement>("[data-eq-enter]")
        ).filter((el) => !columnElementsSet.has(el));

        animateEnterGroup(standaloneEnters, 0.02);
        const colStart = standaloneEnters.length > 0 ? 0.06 : 0.02;
        for (const group of columnGroups) {
          animateEnterGroup(group, colStart);
        }
      } else {
        const enters = Array.from(
          root.querySelectorAll<HTMLElement>("[data-eq-enter]")
        );
        animateEnterGroup(enters, 0.02);
      }

      if (fills.length > 0) {
        tl.from(
          fills,
          {
            scaleX: 0,
            transformOrigin: "left center",
            stagger: 0.04,
            duration: 0.5,
            clearProps: "transform",
          },
          0.14
        );
      }

      if (bars.length > 0) {
        tl.from(
          bars,
          {
            scaleY: 0,
            transformOrigin: "center bottom",
            stagger: 0.045,
            duration: 0.46,
            clearProps: "transform",
          },
          0.14
        );
      }
    },
    { scope: scopeRef, dependencies: [reduced, ...deps] }
  );
}

/**
 * Screen-reader-safe animated numeric counter (`tabular-nums` prevents horizontal
 * jitter; NVDA reads the final value immediately via `.sr-only`). Cancels and
 * retargets smoothly whenever `value` updates asynchronously from API sync.
 */
export function AnimatedCounter({
  value,
  prefix = "",
  suffix = "",
  className,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const reduced = useWorkspaceReducedMotion();
  const displayRef = useRef<HTMLSpanElement>(null);
  const currentRenderedRef = useRef<number>(0);
  const hasAnimatedOnceRef = useRef(false);

  const formatted = formatMetric(value, prefix, suffix);

  useEffect(() => {
    const el = displayRef.current;
    if (!el) return;

    if (reduced || !Number.isFinite(value)) {
      currentRenderedRef.current = value;
      el.textContent = formatMetric(value, prefix, suffix);
      hasAnimatedOnceRef.current = true;
      return;
    }

    const startVal = hasAnimatedOnceRef.current ? currentRenderedRef.current : 0;
    const isInitial = !hasAnimatedOnceRef.current;
    hasAnimatedOnceRef.current = true;

    if (startVal === value) {
      el.textContent = formatMetric(value, prefix, suffix);
      return;
    }

    const state = { val: startVal };
    const tween = gsap.to(state, {
      val: value,
      duration: isInitial ? 0.62 : 0.36,
      delay: isInitial ? 0.08 : 0,
      ease: "power3.out",
      onUpdate: () => {
        currentRenderedRef.current = state.val;
        if (displayRef.current) {
          displayRef.current.textContent = formatMetric(
            state.val,
            prefix,
            suffix
          );
        }
      },
      onComplete: () => {
        currentRenderedRef.current = value;
        if (displayRef.current) {
          displayRef.current.textContent = formatMetric(value, prefix, suffix);
        }
      },
    });

    return () => {
      tween.kill();
    };
  }, [value, prefix, suffix, reduced]);

  return (
    <span className={cn("tabular-nums", className)}>
      <span ref={displayRef} aria-hidden="true">
        {formatted}
      </span>
      <span className="sr-only">{formatted}</span>
    </span>
  );
}
