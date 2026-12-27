"use client";

import {
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  Loader2,
  PanelRightClose,
  RotateCcw,
  Sigma,
  Sparkles,
} from "lucide-react";
import { DemoRoleSwitcher } from "@/components/courses/DemoRoleSwitcher";
import { AnimatedCounter } from "@/components/ui/workspace-motion";
import { type DemoSession } from "@/lib/demo-auth";
import { canUseDemoSwitcher } from "@/lib/rbac";
import type {
  CourseCardItem,
  CourseDocumentItem,
  WeeklyScheduleDay,
} from "@/lib/mock-data";
import { cn } from "@/lib/utils";

export interface WorkspaceRightPanelProps {
  session: DemoSession;
  isSessionResolved?: boolean;
  courses: readonly CourseCardItem[];
  documents?: readonly CourseDocumentItem[];
  schedule: readonly WeeklyScheduleDay[];
  scheduleMonth?: string;
  openFlagCount: number;
  isLoadingDemo?: boolean;
  onClosePanel: () => void;
  onResetWorkspace?: () => void;
  onLoadFullDemo?: () => void;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Collapsible Right Workspace Details Column (1:1 structural match to the
 * 4 stacked cards in the reference right column: Profile+Stats, Weekly Strip,
 * 2 Summary Cards, and 4-Bar Readiness Chart).
 */
export function WorkspaceRightPanel({
  session,
  isSessionResolved = true,
  courses,
  documents,
  schedule,
  scheduleMonth = "Dec 2026",
  openFlagCount,
  isLoadingDemo = false,
  onClosePanel,
  onResetWorkspace,
  onLoadFullDemo,
}: WorkspaceRightPanelProps) {
  const showDemoSwitcher = isSessionResolved && canUseDemoSwitcher(session);
  const hasExplicitDocs = Array.isArray(documents);
  const totalDecks = hasExplicitDocs
    ? documents.length
    : courses.reduce((acc, c) => acc + c.deckCount, 0);
  const totalEquations = hasExplicitDocs
    ? documents.reduce((acc, d) => acc + d.equationsTotal, 0)
    : courses.reduce((acc, c) => acc + c.equationCount, 0);
  const reviewingDecks = hasExplicitDocs
    ? documents.filter((d) => d.status !== "published").length
    : courses
        .filter((c) => c.status === "reviewing")
        .reduce((acc, c) => acc + c.deckCount, 0);
  const publishedDecks = hasExplicitDocs
    ? documents.filter((d) => d.status === "published").length
    : Math.max(0, totalDecks - reviewingDecks);

  const chartCourses = courses.slice(0, 4);
  const topScore = Math.max(...chartCourses.map((c) => c.readinessScore), 100);
  const highestCourseId =
    chartCourses.reduce(
      (best, cur) => (cur.readinessScore > best.readinessScore ? cur : best),
      chartCourses[0]
    )?.id ?? "";

  return (
    <aside
      aria-label="Workspace details"
      data-eq-column
      className="h-full w-full shrink-0 border-t border-[#E4E2DC] bg-[#FAF9F5] p-5 xl:w-[320px] xl:border-t-0 xl:border-l"
    >
      {/* Top Collapse Toggle (1:1 "Close Details" Action) */}
      <div data-eq-enter className="flex items-center justify-between">
        <button
          type="button"
          onClick={onClosePanel}
          className="inline-flex min-h-[2rem] cursor-pointer items-center gap-1.5 rounded-[8px] px-1.5 text-[0.75rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#E6F2F4]"
        >
          <PanelRightClose aria-hidden="true" className="h-4 w-4" />
          <span>Close Details</span>
        </button>
        <span className="font-mono text-[0.75rem] font-medium text-[#5C646D]">
          {session.isSimulated ? "Preview Role" : "Signed In"}
        </span>
      </div>

      {/* CARD 1: Active Profile + 3 Real Audit Metrics + Quick Role Switcher */}
      <section
        data-eq-enter
        data-tour="role-switcher"
        className="mt-3.5 rounded-[16px] border border-[#E4E2DC] bg-white p-4 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#0B5D6B]/20 bg-[#E6F2F4] text-[0.9375rem] font-bold text-[#0B5D6B]">
            {getInitials(session.user.full_name)}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[0.9375rem] font-bold text-[#16181A]">
              {session.user.full_name}
            </h2>
            <p className="truncate text-[0.75rem] font-medium text-[#5C646D]">
              {session.roleLabel}
            </p>
            <p className="truncate font-mono text-[0.75rem] text-[#0B5D6B]">
              {session.user.email}
            </p>
          </div>
        </div>

        {/* 3 Metrics Row (Replaces Streak / Goals / 2nd Place) */}
        <div className="mt-4 grid grid-cols-3 divide-x divide-[#ECEAE4] rounded-[12px] bg-[#F7F5F0] py-2.5 text-center">
          <div className="px-1">
            <div className="flex items-center justify-center gap-1 text-[0.9375rem] font-bold text-[#16181A]">
              <FileText aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
              <AnimatedCounter value={totalDecks} />
            </div>
            <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
              Decks
            </div>
          </div>
          <div className="px-1">
            <div className="flex items-center justify-center gap-1 text-[0.9375rem] font-bold text-[#16181A]">
              <Sigma aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
              <AnimatedCounter value={totalEquations} />
            </div>
            <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
              Equations
            </div>
          </div>
          <div className="px-1">
            <div className="flex items-center justify-center gap-1 text-[0.9375rem] font-bold text-[#16181A]">
              <Flag aria-hidden="true" className="h-3.5 w-3.5 text-[#DC2626]" />
              <AnimatedCounter value={openFlagCount} />
            </div>
            <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
              Flags
            </div>
          </div>
        </div>

        {/* Quick Demo Role Switcher (Visible strictly for authorized demo personas) */}
        <div className="mt-3.5 border-t border-[#F0EEE8] pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="whitespace-nowrap text-[0.75rem] font-semibold text-[#5C646D]">
              {showDemoSwitcher ? "Preview role" : "Signed-in account"}
            </p>
            <div className="flex items-center gap-1.5">
              {courses.length === 0 && onLoadFullDemo && (
                <button
                  type="button"
                  disabled={isLoadingDemo}
                  onClick={onLoadFullDemo}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[6px] bg-[#E6F2F4] px-2 py-0.5 text-[0.75rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#0B5D6B] hover:text-white disabled:opacity-60"
                >
                  {isLoadingDemo ? (
                    <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles aria-hidden="true" className="h-3 w-3" />
                  )}
                  <span>{isLoadingDemo ? "Loading..." : "Load Demo"}</span>
                </button>
              )}
              {showDemoSwitcher && onResetWorkspace && (
                <button
                  type="button"
                  onClick={onResetWorkspace}
                  aria-label="Reset workspace to empty"
                  title="Reset workspace to empty"
                  className="inline-flex min-h-6 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[6px] px-1.5 py-0.5 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A]"
                >
                  <RotateCcw aria-hidden="true" className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
          {showDemoSwitcher ? (
            <DemoRoleSwitcher session={session} variant="panel" />
          ) : (
            <p className="mt-1 font-mono text-[0.75rem] text-[#5C646D]">
              {session.roleLabel}
            </p>
          )}
        </div>
      </section>

      {/* CARD 2: Weekly Remediation Schedule (1:1 Layout of 7-Day Pill Strip) */}
      <section
        data-eq-enter
        className="mt-4 rounded-[16px] border border-[#E4E2DC] bg-white p-4 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[0.875rem] font-bold text-[#16181A]">
            This Week
          </h2>
          <span className="rounded-[7px] border border-[#E4E2DC] bg-[#F7F5F0] px-2 py-0.5 font-mono text-[0.75rem] font-medium text-[#5C646D]">
            {scheduleMonth}
          </span>
        </div>

        <p className="mt-2 text-[0.75rem] font-medium text-[#5C646D]">
          {totalDecks === 0
            ? "No decks scheduled yet"
            : reviewingDecks === 0
              ? "Every deck is published"
              : `${reviewingDecks} ${reviewingDecks === 1 ? "deck" : "decks"} still in review`}
        </p>

        <div className="mt-3 grid grid-cols-7 gap-1 text-center">
          {schedule.map((day) => (
            <div
              key={day.dateNum}
              aria-label={day.label}
              className={cn(
                "flex flex-col items-center justify-center rounded-[9px] py-2",
                day.isActive
                  ? "bg-[#0B5D6B] text-white"
                  : "bg-[#F7F5F0] text-[#16181A]"
              )}
            >
              <span
                className={cn(
                  "text-[0.75rem] font-medium",
                  day.isActive ? "text-white/85" : "text-[#5C646D]"
                )}
              >
                {day.dayShort}
              </span>
              <span className="mt-0.5 text-[0.75rem] font-bold">
                {day.dateNum}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* CARD 3: Two Side-by-Side Deck Summary Cards (1:1 Reference Pattern) */}
      <div data-eq-enter className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-[16px] border border-[#E4E2DC] bg-white p-3.5 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]">
          <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#FEF3C7] text-[#92400E]">
            <Clock aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="mt-3 text-[1rem] font-bold text-[#16181A]">
            <AnimatedCounter
              value={reviewingDecks}
              suffix={reviewingDecks === 1 ? " Deck" : " Decks"}
            />
          </div>
          <div className="text-[0.75rem] font-medium text-[#5C646D]">
            In Review
          </div>
        </div>

        <div className="rounded-[16px] border border-[#E4E2DC] bg-white p-3.5 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]">
          <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#ECFDF5] text-[#0A5C44]">
            <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="mt-3 text-[1rem] font-bold text-[#16181A]">
            <AnimatedCounter
              value={publishedDecks}
              suffix={publishedDecks === 1 ? " Deck" : " Decks"}
            />
          </div>
          <div className="text-[0.75rem] font-medium text-[#5C646D]">
            Published
          </div>
        </div>
      </div>

      {/* CARD 4: WCAG Readiness by Course Bar Chart (1:1 Reference Bottom Chart) */}
      <section
        data-eq-enter
        className="mt-4 rounded-[16px] border border-[#E4E2DC] bg-white p-4 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[0.875rem] font-bold text-[#16181A]">
            Readiness by Course
          </h2>
          <span className="font-mono text-[0.75rem] font-semibold text-[#0B5D6B]">
            Accessibility
          </span>
        </div>

        {chartCourses.length === 0 ? (
          <div className="mt-4 rounded-[12px] border border-dashed border-[#D4D1C9] bg-[#FAF9F5] px-3.5 py-5 text-center">
            <p className="text-[0.75rem] leading-[1.5] font-medium text-[#5C646D]">
              Add a course or a sample deck to track accessibility
              readiness.
            </p>
          </div>
        ) : (
          <div
            className={cn(
              "mt-6 grid items-end gap-3 px-1",
              chartCourses.length === 1
                ? "grid-cols-1"
                : chartCourses.length === 2
                  ? "grid-cols-2"
                  : chartCourses.length === 3
                    ? "grid-cols-3"
                    : "grid-cols-4"
            )}
          >
            {chartCourses.map((course) => {
              const barHeight = Math.max(
                course.readinessScore > 0 ? 18 : 10,
                Math.round((course.readinessScore / topScore) * 86)
              );
              const isTop =
                course.id === highestCourseId && course.readinessScore > 0;
              return (
                <div
                  key={course.id}
                  className={cn(
                    "flex flex-col items-center gap-1.5",
                    chartCourses.length === 1 && "mx-auto w-20"
                  )}
                >
                  <span
                    className={cn(
                      "rounded-[6px] px-1.5 py-0.5 font-mono text-[0.75rem] font-semibold",
                      isTop
                        ? "bg-[#16181A] text-white"
                        : "text-[#5C646D]"
                    )}
                  >
                    <AnimatedCounter value={course.readinessScore} suffix="%" />
                  </span>
                  <div className="flex h-[88px] w-full items-end justify-center rounded-[8px] bg-[#F7F5F0] p-1">
                    <div
                      data-eq-bar
                      className={cn(
                        "w-full rounded-[6px] transition-[height,background-color] duration-200",
                        isTop ? "bg-[#0B5D6B]" : "bg-[#0B5D6B]/30"
                      )}
                      style={{ height: `${barHeight}px` }}
                    />
                  </div>
                  <span className="font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                    {course.courseCode}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </aside>
  );
}
