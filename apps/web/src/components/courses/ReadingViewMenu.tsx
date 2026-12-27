"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { ChevronDown, Contrast } from "lucide-react";
import {
  DEFAULT_READING_VIEW,
  parseReadingView,
  readReadingView,
  READING_VIEW_GROUPS,
  subscribeReadingView,
  writeReadingView,
  type ReadingView,
} from "@/lib/reading-view";

export function useReadingView(): ReadingView {
  const raw = useSyncExternalStore(subscribeReadingView, readReadingView, () => null);
  return useMemo(() => parseReadingView(raw), [raw]);
}

/** Changes the view without losing the reader's place in the lesson. */
function changeView(next: ReadingView) {
  const line = [
    ...document.querySelectorAll("[data-eq-stage] article :is(h1, h2, h3, p, li, math)"),
  ].find((el) => el.getBoundingClientRect().top >= 72);
  const before = line?.getBoundingClientRect().top;
  const readingLesson = window.scrollY > 40;
  writeReadingView(next);
  if (!line || before === undefined || !readingLesson) return;
  requestAnimationFrame(() =>
    window.scrollBy({ top: line.getBoundingClientRect().top - before, behavior: "instant" })
  );
}

/** The panel is placed against the nearest positioned parent, which is the reader toolbar. */
export function ReadingViewMenu({ view }: { view: ReadingView }) {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const closeFromOutside = (e: PointerEvent) => {
      const details = detailsRef.current;
      if (details?.open && !details.contains(e.target as Node)) details.open = false;
    };
    document.addEventListener("pointerdown", closeFromOutside);
    return () => document.removeEventListener("pointerdown", closeFromOutside);
  }, []);

  // A saved view is applied after the page loads, which moves the part a link pointed to.
  useEffect(() => {
    const linked = document.activeElement;
    if (linked?.id && window.location.hash === `#${linked.id}`) {
      linked.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [view]);

  // Keyboard users can only scroll a wide equation sideways if its box takes focus.
  useEffect(() => {
    const stage = document.querySelector("[data-eq-stage]");
    if (!stage) return;
    const update = () => {
      for (const box of stage.querySelectorAll(".overflow-x-auto:not([role='region']), .equadoc-math-inline")) {
        if (box.scrollWidth > box.clientWidth + 1) {
          box.setAttribute("tabindex", "0");
          box.setAttribute("role", "group");
          box.setAttribute("aria-label", "Wide equation, scrolls sideways");
        } else {
          for (const name of ["tabindex", "role", "aria-label"]) box.removeAttribute(name);
        }
      }
    };
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    for (const child of stage.querySelectorAll("article, section")) observer.observe(child);
    return () => observer.disconnect();
  }, []);

  return (
    <details
      ref={detailsRef}
      data-tour="reader-display-controls"
      className="group"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !detailsRef.current?.open) return;
        detailsRef.current.open = false;
        detailsRef.current.querySelector("summary")?.focus();
      }}
    >
      <summary className="inline-flex min-h-[2.25rem] cursor-pointer list-none items-center gap-1.5 rounded-[9px] border border-[#0B5D6B] bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#E6F2F4] [&::-webkit-details-marker]:hidden">
        <Contrast aria-hidden="true" className="h-4 w-4" />
        <span>Reading view</span>
        <ChevronDown
          aria-hidden="true"
          className="h-3.5 w-3.5 transition-transform group-open:rotate-180"
        />
      </summary>
      <div
        data-reader-panel
        className="absolute inset-x-4 top-full z-40 mt-2 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-[14px] border border-[#D4D1C9] bg-white p-5 text-[1rem] text-[#16181A] shadow-[0_16px_40px_-12px_rgba(22,24,26,0.3)] sm:left-auto sm:w-[33rem]"
      >
        <div className="grid gap-5 sm:grid-cols-2">
          {READING_VIEW_GROUPS.map((group) => (
            <fieldset key={group.name}>
              <legend className="mb-1 font-bold">{group.label}</legend>
              {group.options.map((option) => (
                <label
                  key={option.value}
                  className="flex min-h-[2.25rem] cursor-pointer items-center gap-2.5"
                >
                  <input
                    type="radio"
                    name={`reading-view-${group.name}`}
                    value={option.value}
                    checked={view[group.name] === option.value}
                    onChange={() =>
                      changeView({ ...view, [group.name]: option.value } as ReadingView)
                    }
                    className="h-5 w-5 shrink-0 accent-[#0B5D6B]"
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E2DC] pt-4">
          <p className="text-[0.875rem]">Saved in this browser only.</p>
          <button
            type="button"
            onClick={() => changeView(DEFAULT_READING_VIEW)}
            className="min-h-[2.25rem] cursor-pointer rounded-[9px] border border-[#8A8882] px-3.5 py-1.5 text-[0.875rem] font-semibold hover:border-[#0B5D6B]"
          >
            Reset
          </button>
        </div>
      </div>
    </details>
  );
}
