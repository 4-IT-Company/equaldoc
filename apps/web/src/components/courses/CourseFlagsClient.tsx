"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Flag,
  Heading2,
  Image as ImageIcon,
  Menu,
  RotateCcw,
  Search,
  Sigma,
  Upload,
  Users,
} from "lucide-react";
import { DemoRoleSwitcher } from "@/components/courses/DemoRoleSwitcher";
import { UploadDeckModal } from "@/components/courses/UploadDeckModal";
import { useWorkspaceShell } from "@/components/courses/WorkspaceLayoutShell";
import {
  AnimatedCounter,
  useWorkspaceEntrance,
  useWorkspaceReducedMotion,
} from "@/components/ui/workspace-motion";
import { WorkspaceGuideButton } from "@/components/ui/workspace-guide";
import {
  DEMO_ACCOUNTS,
  buildSessionFromAccount,
  getDemoSessionSnapshot,
  subscribeDemoSession,
  syncAuthSessionFromServer,
  type DemoSession,
} from "@/lib/demo-auth";
import {
  getCourseRoleCapabilities,
  resolveClientCourseRole,
} from "@/lib/rbac";
import {
  getMembersByCourseId,
  type CourseCardItem,
  type CourseDocumentItem,
  type CourseFlagItem,
} from "@/lib/mock-data";
import {
  recordUploadedDocumentInStore,
  selectCourseById,
  selectDocumentsByCourseId,
  selectFlagsByCourseId,
  selectMembersByCourseId,
  toggleCourseFlagStatusInStore,
  useWorkspaceStore,
} from "@/lib/demo-store";
import { ROUTES } from "@/lib/routes";
import { compileLatexToMathML } from "@/lib/temml";
import { cn } from "@/lib/utils";
import type { ReaderReportCategory } from "@/types/database";

type FlagStatusFilter = "all" | "open" | "resolved";

export interface CourseFlagsClientProps {
  course: CourseCardItem;
  documents: readonly CourseDocumentItem[];
  initialFlags: readonly CourseFlagItem[];
}

const DEFAULT_SESSION: DemoSession = buildSessionFromAccount(DEMO_ACCOUNTS[0]);

function getCategoryLabel(category: ReaderReportCategory): string {
  switch (category) {
    case "math_readout_issue":
      return "Math Readout Issue";
    case "unclear_alt":
      return "Unclear Figure Alt-Text";
    case "broken_order":
      return "Broken Reading Order";
  }
}

export function CourseFlagsClient({
  course: initialCourse,
  documents: initialDocuments,
  initialFlags,
}: CourseFlagsClientProps) {
  const router = useRouter();

  const rawSession = useSyncExternalStore(
    subscribeDemoSession,
    getDemoSessionSnapshot,
    () => null
  );

  useEffect(() => {
    void syncAuthSessionFromServer();
  }, []);

  const session = useMemo<DemoSession>(() => {
    if (!rawSession) return DEFAULT_SESSION;
    try {
      return JSON.parse(rawSession) as DemoSession;
    } catch {
      return DEFAULT_SESSION;
    }
  }, [rawSession]);

  const workspaceState = useWorkspaceStore();
  const course = useMemo(
    () => selectCourseById(workspaceState, initialCourse.id, initialCourse),
    [workspaceState, initialCourse]
  );
  const documents = useMemo(
    () => selectDocumentsByCourseId(workspaceState, course.id, initialDocuments),
    [workspaceState, course.id, initialDocuments]
  );
  const flags = useMemo(
    () => selectFlagsByCourseId(workspaceState, course.id, initialFlags),
    [workspaceState, course.id, initialFlags]
  );
  const courseMembers = useMemo(
    () =>
      selectMembersByCourseId(
        workspaceState,
        course.id,
        getMembersByCourseId(course.id)
      ),
    [workspaceState, course.id]
  );
  const effectiveRole = resolveClientCourseRole({
    session,
    courseMembers,
  });
  const isCourseCreator =
    Boolean(course.createdBy) && course.createdBy === session.user.id;
  const caps = getCourseRoleCapabilities(
    effectiveRole,
    course.workspaceMode,
    isCourseCreator
  );

  const [statusFilter, setStatusFilter] = useState<FlagStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [statusAnnouncement, setStatusAnnouncement] = useState<string | null>(
    null
  );

  const mainRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useWorkspaceReducedMotion();
  useWorkspaceEntrance(mainRef);

  const allowEdit = caps.canResolveFlags;
  const allowUpload = caps.canUpload;
  const isStudent = !allowEdit;

  const openCount = useMemo(
    () => flags.filter((flag) => flag.status === "open").length,
    [flags]
  );
  const resolvedCount = useMemo(
    () => flags.filter((flag) => flag.status === "resolved").length,
    [flags]
  );
  const mathCount = useMemo(
    () => flags.filter((flag) => flag.category === "math_readout_issue").length,
    [flags]
  );
  const altCount = useMemo(
    () => flags.filter((flag) => flag.category === "unclear_alt").length,
    [flags]
  );

  const compiledMathMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const flag of flags) {
      if (flag.isFormula) {
        const res = compileLatexToMathML(flag.latexOrText, {
          displayMode: false,
          annotate: true,
        });
        map.set(flag.id, res.valid ? res.mathml : null);
      }
    }
    return map;
  }, [flags]);

  const filteredFlags = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return flags.filter((flag) => {
      if (statusFilter !== "all" && flag.status !== statusFilter) return false;
      if (!q) return true;
      return (
        `slide ${flag.slideNumber}`.includes(q) ||
        flag.slideTitle.toLowerCase().includes(q) ||
        flag.docTitle.toLowerCase().includes(q) ||
        flag.studentNote.toLowerCase().includes(q) ||
        flag.reportedBy.toLowerCase().includes(q) ||
        getCategoryLabel(flag.category).toLowerCase().includes(q)
      );
    });
  }, [flags, statusFilter, searchQuery]);

  const [statusTone, setStatusTone] = useState<"success" | "error">("success");

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(course.inviteCode);
    } catch {
      // Clipboard fallback
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleToggleFlagStatus = async (target: CourseFlagItem) => {
    if (!allowEdit) return;
    const res = await toggleCourseFlagStatusInStore({
      courseId: course.id,
      fallbackFlags: initialFlags,
      flagId: target.id,
      resolvedBy: session.user.full_name,
    });
    if (!res.ok) {
      setStatusTone("error");
      setStatusAnnouncement(
        res.error ?? "Could not update flag status in database. Please try again."
      );
      return;
    }
    const nextStatus =
      res.updatedTarget?.status ??
      (target.status === "open" ? "resolved" : "open");

    setStatusTone("success");
    setStatusAnnouncement(
      nextStatus === "resolved"
        ? `Marked Slide ${target.slideNumber} (${target.slideTitle}) as resolved.`
        : `Reopened student flag for Slide ${target.slideNumber} (${target.slideTitle}).`
    );
  };

  const totalSlides = documents.reduce((sum, d) => sum + d.slideCount, 0);
  const featuredDocId = documents[0]?.id ?? course.featuredDocId;

  const subTabs = [
    {
      label: `Lecture Decks (${documents.length})`,
      href: ROUTES.courseDetail(course.id),
      icon: FileText,
      active: false,
      action: null as (() => void) | null,
    },
    ...(allowUpload
      ? [
          {
            label: "Upload Slides",
            href: null as string | null,
            icon: Upload,
            active: false,
            action: () => setIsUploadOpen(true),
          },
        ]
      : []),
    {
      label: `Student Flags (${openCount})`,
      href: ROUTES.courseFlags(course.id),
      icon: Flag,
      active: true,
      action: null as (() => void) | null,
    },
    {
      label: "Members & Access",
      href: ROUTES.courseMembers(course.id),
      icon: Users,
      active: false,
      action: null as (() => void) | null,
    },
  ];

  const handleOpenUploadModal = useCallback(() => setIsUploadOpen(true), []);
  const { openMobileMenu } = useWorkspaceShell({
    activeNav: "flags",
    currentCourseId: course.id,
    currentDocId: featuredDocId,
    openFlagCount: openCount,
    allowStaffTools: allowEdit,
    onOpenUpload: allowUpload ? handleOpenUploadModal : undefined,
  });

  return (
    <>
      {/* Sticky Top Header with 3-Level Semantic Breadcrumbs */}
      <header className="sticky top-0 z-30 flex flex-col gap-2.5 border-b border-[#E4E2DC] bg-white px-4 py-2.5 sm:min-h-[4.25rem] sm:flex-row sm:items-center sm:justify-between lg:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={openMobileMenu}
            aria-label="Open navigation menu"
            className="flex min-h-[2.5rem] min-w-[2.5rem] shrink-0 cursor-pointer items-center justify-center rounded-[9px] border border-[#E4E2DC] text-[#16181A] hover:bg-[#F7F5F0] lg:hidden"
          >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumbs" className="equadoc-breadcrumb min-w-0">
              <ol className="flex flex-wrap items-center gap-2 text-[0.875rem]">
                <li>
                  <Link
                    href={ROUTES.courses}
                    className="font-medium text-[#5C646D] underline-offset-4 hover:text-[#0B5D6B] hover:underline"
                  >
                    Courses
                  </Link>
                </li>
                <li className="flex items-center">
                  <Link
                    href={ROUTES.courseDetail(course.id)}
                    className="font-medium text-[#5C646D] underline-offset-4 hover:text-[#0B5D6B] hover:underline"
                  >
                    {course.courseCode}
                  </Link>
                </li>
                <li className="flex items-center">
                  <Link
                    href={ROUTES.courseFlags(course.id)}
                    aria-current="page"
                    className="font-bold text-[#16181A] underline-offset-4 hover:underline"
                  >
                    Student Flags
                  </Link>
                </li>
              </ol>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Invite Code Copy Button */}
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="inline-flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-[#F7F5F0] px-2.5 py-1.5 font-mono text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B]"
            >
              {copiedCode ? (
                <>
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#0A5C44]" />
                  <span className="text-[#0A5C44]">
                    Copied {course.inviteCode}
                  </span>
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="h-3.5 w-3.5 text-[#5C646D]" />
                  <span>Code: {course.inviteCode}</span>
                </>
              )}
            </button>

            {/* Compact Demo Role Switcher (Auto-restricted to demo personas) */}
            <DemoRoleSwitcher session={session} activeRole={effectiveRole} />

            {allowUpload && (
              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="inline-flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853]"
              >
                <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Upload Slide Deck</span>
              </button>
            )}

            <WorkspaceGuideButton pageId="course-flags" />
          </div>
        </header>

        {/* Main Content */}
        <main
          ref={mainRef}
          data-eq-stage
          className="mx-auto w-full max-w-[74rem] flex-1 px-4 py-6 lg:px-7"
        >
          {/* 1. Course Overview Header & Horizontal Course Sub-Navigation Tabs */}
          <section
            data-eq-enter
            className="rounded-[18px] border border-[#E4E2DC] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)] lg:p-6"
          >
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-[7px] bg-[#0B5D6B] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-white">
                    {course.courseCode}
                  </span>
                  <span
                    className={cn(
                      "rounded-[7px] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold",
                      course.workspaceMode === "classroom_official"
                        ? "bg-[#E6F2F4] text-[#0B5D6B]"
                        : "bg-[#FEF3C7] text-[#92400E]"
                    )}
                  >
                    {course.workspaceMode === "classroom_official"
                      ? "Classroom Official"
                      : "Private Study"}
                  </span>
                  <span className="text-[0.75rem] font-medium text-[#5C646D]">
                    {course.department}
                  </span>
                </div>

                <h1
                  id="main-content"
                  tabIndex={-1}
                  className="mt-2.5 text-balance text-[clamp(1.375rem,1.1rem+0.9vw,1.75rem)] font-bold leading-[1.2] tracking-[-0.025em] text-[#16181A] focus:outline-none focus-visible:outline-[3px]"
                >
                  {course.courseName}
                </h1>

                <p className="mt-1.5 text-[0.875rem] font-medium text-[#5C646D]">
                  Student accessibility revision queue &bull; {documents.length}{" "}
                  {documents.length === 1 ? "Deck" : "Decks"} &bull; {totalSlides}{" "}
                  Total Slides
                </p>
              </div>

              {/* Compact Open / Resolved Pill Summary */}
              <div className="grid shrink-0 grid-cols-2 divide-x divide-[#ECEAE4] rounded-[14px] border border-[#ECEAE4] bg-[#FAF9F5] py-3">
                <div className="px-4">
                  <div
                    className={cn(
                      "text-[1.25rem] font-bold tracking-[-0.02em]",
                      openCount > 0 ? "text-[#991B1B]" : "text-[#0A5C44]"
                    )}
                  >
                    {openCount}
                  </div>
                  <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
                    Open Flags
                  </div>
                </div>
                <div className="px-4">
                  <div className="text-[1.25rem] font-bold tracking-[-0.02em] text-[#0A5C44]">
                    {resolvedCount}
                  </div>
                  <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
                    Resolved
                  </div>
                </div>
              </div>
            </div>

            {/* Course Sub-Navigation Tabs */}
            <nav
              aria-label="Course sections"
              className="mt-5 -mb-5 flex items-center gap-1 overflow-x-auto border-t border-[#ECEAE4] pt-2 lg:-mb-6"
            >
              {subTabs.map((tab) => {
                const Icon = tab.icon;
                const tabClasses = cn(
                  "inline-flex min-h-[2.75rem] shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3.5 py-2 text-[0.8125rem] transition-colors",
                  tab.active
                    ? "border-[#0B5D6B] font-semibold text-[#0B5D6B]"
                    : "border-transparent font-medium text-[#5C646D] hover:border-[#D4D1C9] hover:text-[#16181A]"
                );

                if (tab.action) {
                  return (
                    <button
                      key={tab.label}
                      type="button"
                      onClick={tab.action}
                      className={tabClasses}
                    >
                      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                }

                return (
                  <Link
                    key={tab.label}
                    href={tab.href ?? ROUTES.courseFlags(course.id)}
                    aria-current={tab.active ? "page" : undefined}
                    className={tabClasses}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>{tab.label}</span>
                  </Link>
                );
              })}
            </nav>
          </section>

          {/* Polite Live Triage Status Banner */}
          {statusAnnouncement && (
            <div
              role={statusTone === "error" ? "alert" : "status"}
              aria-live={statusTone === "error" ? "assertive" : "polite"}
              className={cn(
                "mt-5 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border px-4 py-3 text-[0.8125rem] font-semibold",
                statusTone === "error"
                  ? "border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B]"
                  : "border-[#0A7A5B]/30 bg-[#ECFDF5] text-[#0A5C44]"
              )}
            >
              <span className="inline-flex items-center gap-2">
                {statusTone === "error" ? (
                  <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                )}
                <span>{statusAnnouncement}</span>
              </span>
              <button
                type="button"
                onClick={() => setStatusAnnouncement(null)}
                className={cn(
                  "cursor-pointer text-[0.75rem] font-bold underline underline-offset-4",
                  statusTone === "error" ? "text-[#991B1B]" : "text-[#0A5C44]"
                )}
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 2. 3-Card Triage Summary Strip */}
          <section
            aria-label="Student flag triage metrics"
            data-tour="flags-summary"
            className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-3"
          >
            <div
              data-eq-enter
              className="rounded-[14px] border border-[#E4E2DC] bg-white p-4"
            >
              <div className="flex items-center justify-between text-[0.75rem] font-semibold text-[#5C646D]">
                <span>Open Student Flags</span>
                <Flag
                  aria-hidden="true"
                  className={cn(
                    "h-4 w-4",
                    openCount > 0 ? "text-[#991B1B]" : "text-[#0A5C44]"
                  )}
                />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[1.5rem] font-bold tracking-[-0.03em] text-[#16181A]">
                  <AnimatedCounter value={openCount} />
                </span>
                <span className="text-[0.75rem] font-medium text-[#5C646D]">
                  {openCount === 0
                    ? "queue clear"
                    : "awaiting TA revision"}
                </span>
              </div>
            </div>

            <div
              data-eq-enter
              className="rounded-[14px] border border-[#E4E2DC] bg-white p-4"
            >
              <div className="flex items-center justify-between text-[0.75rem] font-semibold text-[#5C646D]">
                <span>Resolved &amp; Synced</span>
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-[#0A5C44]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[1.5rem] font-bold tracking-[-0.03em] text-[#16181A]">
                  <AnimatedCounter value={resolvedCount} />
                </span>
                <span className="text-[0.75rem] font-medium text-[#5C646D]">
                  live in HTML5 Reader
                </span>
              </div>
            </div>

            <div
              data-eq-enter
              className="rounded-[14px] border border-[#E4E2DC] bg-white p-4"
            >
              <div className="flex items-center justify-between text-[0.75rem] font-semibold text-[#5C646D]">
                <span>Report Breakdown</span>
                <Sigma aria-hidden="true" className="h-4 w-4 text-[#0B5D6B]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[1.5rem] font-bold tracking-[-0.03em] text-[#16181A]">
                  <AnimatedCounter value={flags.length} />
                </span>
                <span className="text-[0.75rem] font-medium text-[#5C646D]">
                  {mathCount} MathML &bull; {altCount} Alt-Text
                </span>
              </div>
            </div>
          </section>

          {/* 3. Filter Pills & Search Bar */}
          <div
            data-eq-enter
            data-tour="flags-filters"
            className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
          >
            <div
              role="group"
              aria-label="Filter student flags by status"
              className="inline-flex items-center gap-1 self-start rounded-[10px] border border-[#E4E2DC] bg-white p-1"
            >
              {(
                [
                  { id: "all" as const, label: `All (${flags.length})` },
                  { id: "open" as const, label: `Open (${openCount})` },
                  {
                    id: "resolved" as const,
                    label: `Resolved (${resolvedCount})`,
                  },
                ] as const
              ).map((pill) => {
                const isActive = statusFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setStatusFilter(pill.id)}
                    className={cn(
                      "relative min-h-[2.125rem] cursor-pointer rounded-[7px] px-3 py-1 text-[0.75rem] font-semibold transition-colors",
                      isActive
                        ? "text-white"
                        : "text-[#5C646D] hover:bg-[#F7F5F0] hover:text-[#16181A]"
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="flags-filter-pill"
                        aria-hidden="true"
                        transition={
                          shouldReduceMotion
                            ? { duration: 0.01 }
                            : { type: "spring", stiffness: 420, damping: 34 }
                        }
                        className="pointer-events-none absolute inset-0 rounded-[7px] bg-[#0B5D6B]"
                      />
                    )}
                    <span className="relative z-10">{pill.label}</span>
                  </button>
                );
              })}
            </div>

            <search className="relative w-full sm:w-[18rem]">
              <label htmlFor="flag-search" className="sr-only">
                Filter student flags by slide, deck, or feedback note
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C646D]"
              />
              <input
                id="flag-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Filter slide, deck, or note..."
                className="min-h-[2.5rem] w-full rounded-[10px] border border-[#D4D1C9] bg-white py-1.5 pr-3 pl-9 text-[1rem] text-[#16181A] placeholder:text-[#5C646D] transition-colors focus:border-[#0B5D6B] sm:text-[0.875rem]"
              />
            </search>
          </div>

          {/* 4. Container-Query Responsive Flags Table */}
          <div
            data-eq-enter
            data-tour="flags-list"
            className="mt-4 overflow-hidden rounded-[16px] border border-[#E4E2DC] bg-white shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]"
          >
            {filteredFlags.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[0.9375rem] font-semibold text-[#16181A]">
                  {flags.length === 0
                    ? "No student accessibility flags in this course"
                    : "No flags match this filter"}
                </p>
                <p className="mt-1 text-[0.8125rem] text-[#5C646D]">
                  {flags.length === 0
                    ? "Students can report unclear alt-text or math readouts directly from the Accessible HTML5 Reader."
                    : "Try switching back to All or clearing the search query."}
                </p>
                <Link
                  href={ROUTES.documentRead(course.id, featuredDocId)}
                  className="mt-4 inline-flex min-h-[2.5rem] items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-4 py-1.5 text-[0.8125rem] font-semibold text-white hover:bg-[#084853]"
                >
                  <BookOpen aria-hidden="true" className="h-4 w-4" />
                  <span>Open Accessible HTML5 Reader</span>
                </Link>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="flags-table-caption"
                className="equadoc-table-wrapper"
              >
                <table className="equadoc-responsive-table w-full border-collapse text-left">
                  <caption id="flags-table-caption" className="sr-only">
                    {`Student accessibility flags and revision queue for ${course.courseCode}`}
                  </caption>
                  <thead className="border-b border-[#E4E2DC] bg-[#FAF9F5] text-[0.6875rem] font-semibold tracking-[0.05em] text-[#5C646D] uppercase">
                    <tr>
                      <th scope="col" className="px-5 py-3.5">
                        Slide &amp; Deck
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Category
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Student Feedback &amp; Element Preview
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-3.5 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE4]">
                    {filteredFlags.map((flag) => {
                      const renderedMathMl = flag.isFormula
                        ? compiledMathMap.get(flag.id)
                        : null;
                      const reviewHref = `${ROUTES.documentReview(course.id, flag.documentId)}?item=${encodeURIComponent(flag.issueId)}`;
                      const readHref = `${ROUTES.documentRead(course.id, flag.documentId)}#slide-${flag.slideNumber}`;

                      return (
                        <tr
                          key={flag.id}
                          className="transition-colors hover:bg-[#FAF9F5]/80"
                        >
                          {/* Col 1: Flagged Slide & Deck Context */}
                          <th
                            scope="row"
                            className="px-5 py-4 align-top font-normal"
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="inline-flex shrink-0 items-center justify-center rounded-[7px] border border-[#E4E2DC] bg-[#FAF9F5] px-2 py-1 font-mono text-[0.6875rem] font-bold text-[#16181A]">
                                Slide {flag.slideNumber}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[0.875rem] font-bold leading-[1.35] text-[#16181A]">
                                  {flag.slideTitle}
                                </div>
                                <Link
                                  href={ROUTES.documentOverview(
                                    course.id,
                                    flag.documentId
                                  )}
                                  className="mt-0.5 block text-[0.75rem] font-medium text-[#0B5D6B] underline-offset-4 hover:underline"
                                >
                                  {flag.docWeekLabel}: {flag.docTitle}
                                </Link>
                                <div className="mt-1 font-mono text-[0.6875rem] text-[#5C646D]">
                                  Reported by {flag.reportedBy} &bull;{" "}
                                  {flag.reportedAt}
                                </div>
                              </div>
                            </div>
                          </th>

                          {/* Col 2: Issue Category & WCAG */}
                          <td
                            data-label="Category"
                            className="px-4 py-4 align-top whitespace-nowrap"
                          >
                            <div className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#E4E2DC] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A]">
                              {flag.category === "math_readout_issue" ? (
                                <Sigma
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#0B5D6B]"
                                />
                              ) : flag.category === "unclear_alt" ? (
                                <ImageIcon
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#0B5D6B]"
                                />
                              ) : (
                                <Heading2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#0B5D6B]"
                                />
                              )}
                              <span>{getCategoryLabel(flag.category)}</span>
                            </div>
                            <div className="mt-1.5 font-mono text-[0.6875rem] text-[#5C646D]">
                              WCAG {flag.wcagRef}
                            </div>
                          </td>

                          {/* Col 3: Student Note & Live Element Preview */}
                          <td
                            data-label="Student Feedback"
                            className="max-w-[26rem] px-4 py-4 align-top"
                          >
                            <p
                              className={cn(
                                "rounded-[9px] border px-3 py-2 text-pretty text-[0.8125rem] font-medium leading-[1.45]",
                                flag.status === "open"
                                  ? "border-[#DC2626]/25 bg-[#FEF2F2] text-[#991B1B]"
                                  : "border-[#E4E2DC] bg-[#FAF9F5] text-[#16181A]"
                              )}
                            >
                              &ldquo;{flag.studentNote}&rdquo;
                            </p>

                            {flag.isFormula && renderedMathMl ? (
                              <div className="mt-2 overflow-x-auto rounded-[8px] border border-[#ECEAE4] bg-[#FAF9F5] px-3 py-2 text-[0.875rem] text-[#16181A]">
                                <div
                                  className="w-max"
                                  dangerouslySetInnerHTML={{
                                    __html: renderedMathMl,
                                  }}
                                />
                              </div>
                            ) : (
                              <p className="mt-2 text-pretty text-[0.75rem] leading-[1.45] text-[#5C646D]">
                                {flag.latexOrText}
                              </p>
                            )}

                            {flag.resolutionNote && flag.status === "resolved" && (
                              <p className="mt-1.5 text-[0.75rem] font-medium text-[#0A5C44]">
                                Resolution: {flag.resolutionNote}
                              </p>
                            )}
                          </td>

                          {/* Col 4: Semantic Status Badge */}
                          <td
                            data-label="Status"
                            className="px-4 py-4 align-top whitespace-nowrap"
                          >
                            {flag.status === "open" ? (
                              <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2.5 py-1 text-[0.75rem] font-semibold text-[#991B1B]">
                                <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                                <span>Open Flag</span>
                              </span>
                            ) : (
                              <div>
                                <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2.5 py-1 text-[0.75rem] font-semibold text-[#0A5C44]">
                                  <CheckCircle2
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                  />
                                  <span>Resolved</span>
                                </span>
                                {flag.resolvedBy && (
                                  <div className="mt-1 text-[0.6875rem] font-medium text-[#5C646D]">
                                    by {flag.resolvedBy}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Col 5: Role-Aware Actions */}
                          <td
                            data-label="Actions"
                            className="px-5 py-4 align-top whitespace-nowrap md:text-right"
                          >
                            {isStudent ? (
                              <Link
                                href={readHref}
                                className="inline-flex min-h-[2.25rem] items-center gap-1 rounded-[8px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                              >
                                <span>Open Slide {flag.slideNumber}</span>
                                <ArrowRight
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                              </Link>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:justify-end">
                                <Link
                                  href={reviewHref}
                                  className={cn(
                                    "inline-flex min-h-[2.25rem] items-center gap-1 rounded-[8px] px-3 py-1.5 text-[0.75rem] font-semibold transition-colors",
                                    flag.status === "open"
                                      ? "bg-[#0B5D6B] text-white hover:bg-[#084853]"
                                      : "border border-[#D4D1C9] bg-white text-[#16181A] hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                                  )}
                                >
                                  <span>
                                    {flag.status === "open"
                                      ? "Fix in Review"
                                      : "Inspect"}
                                    <span className="sr-only">
                                      {" "}
                                      Slide {flag.slideNumber}
                                    </span>
                                  </span>
                                  <ArrowRight
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                  />
                                </Link>

                                <button
                                  type="button"
                                  onClick={() => handleToggleFlagStatus(flag)}
                                  className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1.5 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#0B5D6B] hover:text-[#16181A]"
                                >
                                  {flag.status === "open" ? (
                                    <>
                                      <Check
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5 text-[#0A5C44]"
                                      />
                                      <span>
                                        Mark Resolved
                                        <span className="sr-only">
                                          {" "}
                                          for Slide {flag.slideNumber}
                                        </span>
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <RotateCcw
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                      <span>
                                        Reopen
                                        <span className="sr-only">
                                          {" "}
                                          Slide {flag.slideNumber}
                                        </span>
                                      </span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>

      {/* Native <dialog> Upload Lecture Deck Modal */}
      <UploadDeckModal
        open={isUploadOpen}
        courseId={course.id}
        courseCode={course.courseCode}
        uploaderName={session.user.full_name}
        workspaceMode={course.workspaceMode}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={(newDoc, slides, items) => {
          recordUploadedDocumentInStore(course.id, newDoc, slides, items);
          setIsUploadOpen(false);
          router.push(ROUTES.documentOverview(course.id, newDoc.id));
        }}
      />
    </>
  );
}
