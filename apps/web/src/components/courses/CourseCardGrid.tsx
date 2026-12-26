"use client";

import { useMemo } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Network,
  Plus,
  Sigma,
  Sparkles,
} from "lucide-react";
import { compileLatexToMathML } from "@/lib/temml";
import type { CourseCardItem } from "@/lib/mock-data";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import type { WorkspaceMode } from "@/types/database";

export type CourseFilterMode = "all" | WorkspaceMode;

export interface CourseCardGridProps {
  courses: readonly CourseCardItem[];
  totalCourseCount: number;
  allowCreate: boolean;
  isSeedingSample?: boolean;
  isLoadingDemo?: boolean;
  demoProgressLabel?: string | null;
  filterMode: CourseFilterMode;
  onFilterModeChange: (mode: CourseFilterMode) => void;
  searchQuery: string;
  onLoadFullDemo?: () => void;
  onAddSamplePptx: () => void;
  onCreateCourse: () => void;
  onJoinCourse: () => void;
  onClearFilter?: () => void;
}

function CoursePreviewCanvas({ course }: { course: CourseCardItem }) {
  const renderedMath = useMemo(() => {
    if (!course.previewLatex) return null;
    return compileLatexToMathML(course.previewLatex, {
      displayMode: true,
      annotate: false,
    });
  }, [course.previewLatex]);

  return (
    <div
      aria-hidden="true"
      className="relative flex h-[152px] w-full items-center justify-center overflow-hidden rounded-[12px] border border-[#E2EFF1] bg-[#F3F8F9] p-4 select-none"
      style={{
        backgroundImage: [
          "linear-gradient(to right, rgba(11, 93, 107, 0.05) 1px, transparent 1px)",
          "linear-gradient(to bottom, rgba(11, 93, 107, 0.05) 1px, transparent 1px)",
        ].join(", "),
        backgroundSize: "24px 24px",
      }}
    >
      {/* Top-Left Course Code & Mode Badge (Replaces Reference "New" Pill) */}
      <span
        className={cn(
          "absolute top-2.5 left-2.5 rounded-[7px] px-2.5 py-1 font-mono text-[0.75rem] font-semibold text-white shadow-xs",
          course.workspaceMode === "classroom_official"
            ? "bg-[#0B5D6B]"
            : "bg-[#92400E]"
        )}
      >
        {course.courseCode} &bull;{" "}
        {course.workspaceMode === "classroom_official" ? "Official" : "Private"}
      </span>

      {/* Center Domain Visual: Real Equations or Clean STEM Vector Schematic */}
      {renderedMath?.mathml ? (
        <div className="max-w-full overflow-hidden rounded-[10px] border border-[#0B5D6B]/15 bg-white/95 px-3.5 py-2.5 text-center text-[0.78rem] text-[#16181A] shadow-[0_6px_16px_-6px_rgba(11,93,107,0.16)]">
          <div dangerouslySetInnerHTML={{ __html: renderedMath.mathml }} />
        </div>
      ) : course.previewKind === "iot" ? (
        <div className="flex items-center gap-3 rounded-[10px] border border-[#0B5D6B]/15 bg-white/95 px-4 py-3 shadow-[0_6px_16px_-6px_rgba(11,93,107,0.16)]">
          <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#E6F2F4] text-[#0B5D6B]">
            <Cpu className="h-5 w-5" />
          </span>
          <div className="font-mono text-[0.75rem] leading-snug text-[#16181A]">
            <div className="font-semibold text-[#0B5D6B]">
              GPIO &bull; Pinout Diagram
            </div>
            <div className="text-[#5C646D]">12 Alt-Text Descriptions</div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-[10px] border border-[#0B5D6B]/15 bg-white/95 px-4 py-3 shadow-[0_6px_16px_-6px_rgba(11,93,107,0.16)]">
          <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#E6F2F4] text-[#0B5D6B]">
            <Network className="h-5 w-5" />
          </span>
          <div className="font-mono text-[0.75rem] leading-snug text-[#16181A]">
            <div className="font-semibold text-[#0B5D6B]">
              Headings, Lists &amp; Tables
            </div>
            <div className="text-[#5C646D]">Charts and Pictures Described</div>
          </div>
        </div>
      )}

      {/* Bottom-Right Deck & Slide Count Badge (Replaces Reference Duration Pill) */}
      <span className="absolute right-2.5 bottom-2.5 rounded-[7px] bg-[#16181A]/85 px-2 py-0.5 font-mono text-[0.75rem] font-medium text-white">
        {course.deckCount} {course.deckCount === 1 ? "Deck" : "Decks"} &bull;{" "}
        {course.slideCount} Slides
      </span>
    </div>
  );
}

/**
 * Bottom Center 2x2 Course Grid — 1:1 layout match to "Recommended Courses For You",
 * adapted to EqualDoc STEM courses with MathML/diagram previews and WCAG readiness badges.
 */
export function CourseCardGrid({
  courses,
  totalCourseCount,
  allowCreate,
  isSeedingSample = false,
  isLoadingDemo = false,
  demoProgressLabel = null,
  filterMode,
  onFilterModeChange,
  searchQuery,
  onLoadFullDemo,
  onAddSamplePptx,
  onCreateCourse,
  onJoinCourse,
  onClearFilter,
}: CourseCardGridProps) {
  const shouldReduceMotion = useReducedMotion();
  const isWorkspaceEmpty = totalCourseCount === 0;
  const filters: { id: CourseFilterMode; label: string }[] = [
    { id: "all", label: "All" },
    { id: "classroom_official", label: "Official" },
    { id: "private_accommodation", label: "Private" },
  ];

  return (
    <section
      aria-labelledby="classroom-courses-heading"
      data-tour="course-grid"
      className={isWorkspaceEmpty ? "mt-1" : "mt-7"}
    >
      <div
        data-eq-enter
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <h2
          id="classroom-courses-heading"
          className="text-[1.125rem] font-bold tracking-[-0.02em] text-[#16181A]"
        >
          Classroom Courses
        </h2>

        {/* Compact Filter Pills (hidden when workspace has 0 courses to keep blank slate clean) */}
        {!isWorkspaceEmpty && (
          <div
            role="group"
            aria-label="Filter courses by workspace mode"
            className="inline-flex items-center gap-1 rounded-[10px] border border-[#E4E2DC] bg-white p-1"
          >
            {filters.map((filter) => {
              const isActive = filterMode === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onFilterModeChange(filter.id)}
                  className={cn(
                    "relative min-h-[2rem] cursor-pointer rounded-[7px] px-3 py-1 text-[0.75rem] font-semibold transition-colors",
                    isActive
                      ? "text-white"
                      : "text-[#5C646D] hover:bg-[#F7F5F0] hover:text-[#16181A]"
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="courses-filter-pill"
                      aria-hidden="true"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 420, damping: 34 }
                      }
                      className="pointer-events-none absolute inset-0 rounded-[7px] bg-[#0B5D6B]"
                    />
                  )}
                  <span className="relative z-10">{filter.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {isWorkspaceEmpty ? (
        <div
          data-eq-enter
          className="mt-4 rounded-[20px] border border-[#E4E2DC] bg-white px-6 py-7 text-center shadow-[0_2px_14px_-6px_rgba(22,24,26,0.06)] sm:px-10 sm:py-8"
        >
          <div
            aria-hidden="true"
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] border border-[#0B5D6B]/15 bg-[#E6F2F4] text-[#0B5D6B]"
          >
            <div className="relative flex items-center justify-center">
              <FileSpreadsheet className="h-6 w-6" />
              <span className="absolute -right-2 -bottom-2 flex h-5 w-5 items-center justify-center rounded-full border border-white bg-[#0B5D6B] text-white">
                <Sigma className="h-3 w-3" />
              </span>
            </div>
          </div>

          <h3 className="mt-5 text-[1.125rem] font-bold tracking-[-0.02em] text-[#16181A]">
            No courses in your workspace yet
          </h3>
          <p className="mx-auto mt-2 max-w-[34rem] text-[0.875rem] leading-[1.6] text-[#5C646D]">
            {allowCreate
              ? "Load the full multi-user demo to explore every screen right away, or start fresh with 1 sample PowerPoint deck (.pptx) or a blank course."
              : "Load the full demo workspace to explore accessible lessons and student tools right away, or enter an invite code from your lecturer."}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            {onLoadFullDemo && (
              <button
                type="button"
                disabled={isLoadingDemo || isSeedingSample}
                onClick={onLoadFullDemo}
                data-equadoc-load-demo="true"
                className="inline-flex min-h-[2.75rem] cursor-pointer items-center justify-center gap-2 rounded-[11px] bg-[#0B5D6B] px-5 py-2.5 text-[0.875rem] font-semibold text-white transition-colors hover:bg-[#084853] disabled:cursor-wait disabled:opacity-75"
              >
                {isLoadingDemo ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    <span>{demoProgressLabel ?? "Loading Full Demo..."}</span>
                  </>
                ) : (
                  <>
                    <Sparkles aria-hidden="true" className="h-4 w-4" />
                    <span>Load Full Demo</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={isSeedingSample || isLoadingDemo}
              onClick={onAddSamplePptx}
              className="inline-flex min-h-[2.75rem] cursor-pointer items-center justify-center gap-2 rounded-[11px] border border-[#0B5D6B]/30 bg-[#F3F8F9] px-4 py-2.5 text-[0.875rem] font-semibold text-[#0B5D6B] transition-colors hover:border-[#0B5D6B] hover:bg-[#E6F2F4] disabled:cursor-wait disabled:opacity-75"
            >
              {isSeedingSample ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  <span>Inspecting 1 Sample .pptx...</span>
                </>
              ) : (
                <>
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  <span>
                    {allowCreate
                      ? "Add 1 Sample (.pptx)"
                      : "Join Sample (1 .pptx)"}
                  </span>
                </>
              )}
            </button>

            {allowCreate ? (
              <button
                type="button"
                disabled={isSeedingSample || isLoadingDemo}
                onClick={onCreateCourse}
                className="inline-flex min-h-[2.75rem] cursor-pointer items-center justify-center gap-2 rounded-[11px] border border-[#D4D1C9] bg-white px-4 py-2.5 text-[0.875rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:bg-[#F7F5F0] disabled:opacity-60"
              >
                <span>Create Blank Course</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isSeedingSample || isLoadingDemo}
                onClick={onJoinCourse}
                className="inline-flex min-h-[2.75rem] cursor-pointer items-center justify-center gap-2 rounded-[11px] border border-[#D4D1C9] bg-white px-4 py-2.5 text-[0.875rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:bg-[#F7F5F0] disabled:opacity-60"
              >
                <KeyRound aria-hidden="true" className="h-4 w-4 text-[#0B5D6B]" />
                <span>Enter Invite Code</span>
              </button>
            )}
          </div>

          <p className="mt-5 font-mono text-[0.75rem] text-[#5C646D]">
            Full Demo loads 3 courses (2 Official + 1 Private), 5 .pptx decks, 4 user roles, and student flags
          </p>
        </div>
      ) : courses.length === 0 ? (
        <div className="mt-4 rounded-[16px] border border-dashed border-[#C6C3BA] bg-white px-6 py-10 text-center">
          <p className="text-[0.9375rem] font-semibold text-[#16181A]">
            {searchQuery.trim()
              ? `No courses match "${searchQuery}"`
              : "No courses in this filter view"}
          </p>
          <p className="mt-1 text-[0.8125rem] text-[#5C646D]">
            Try another course code, switch back to All courses, or create a new
            course.
          </p>
          {onClearFilter && (
            <button
              type="button"
              onClick={onClearFilter}
              className="mt-4 inline-flex min-h-[2.25rem] cursor-pointer items-center rounded-[9px] border border-[#D4D1C9] bg-[#F7F5F0] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] hover:border-[#0B5D6B]"
            >
              Clear filter
            </button>
          )}
        </div>
      ) : (
        <div className="mt-3.5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {courses.map((course) => (
            <div key={course.id} data-eq-enter className="flex">
              <article className="flex w-full flex-col justify-between rounded-[18px] border border-[#E4E2DC] bg-white p-3.5 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)] transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#0B5D6B]/45 hover:shadow-[0_12px_28px_-12px_rgba(11,93,107,0.20)]">
              <div>
                <CoursePreviewCanvas course={course} />

                <h3 className="mt-3.5 text-[0.9375rem] font-bold leading-[1.35] tracking-[-0.015em] text-[#16181A]">
                  <Link
                    href={ROUTES.courseDetail(course.id)}
                    className="hover:text-[#0B5D6B]"
                  >
                    {course.courseName}
                  </Link>
                </h3>

                <p className="mt-1 text-[0.8125rem] font-medium text-[#5C646D]">
                  {course.coordinator} &bull; {course.assistantCount}{" "}
                  {course.assistantCount === 1 ? "Assistant" : "Assistants"}
                </p>
              </div>

              {/* Footer Row (Left: Icon + Text Status Badge | Right: Open Course CTA) */}
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0EEE8] pt-3">
                {course.status === "verified" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#0A7A5B]/25 bg-[#ECFDF5] px-2.5 py-1 text-[0.75rem] font-semibold text-[#0A5C44]">
                    <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{course.readinessScore}% Ready</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#D97706]/30 bg-[#FEF3C7] px-2.5 py-1 text-[0.75rem] font-semibold text-[#92400E]">
                    <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{course.readinessScore}% Ready</span>
                  </span>
                )}

                <Link
                  href={ROUTES.courseDetail(course.id)}
                  className="inline-flex min-h-[2rem] items-center gap-1 text-[0.8125rem] font-semibold text-[#0B5D6B] transition-colors hover:text-[#084853]"
                >
                  <span>Open Course</span>
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>
              </article>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
