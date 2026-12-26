"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  FileText,
  Flag,
  Heading2,
  Image as ImageIcon,
  Loader2,
  Menu,
  Plus,
  Search,
  Sigma,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { DemoRoleSwitcher } from "@/components/courses/DemoRoleSwitcher";
import { DeleteDeckDialog } from "@/components/courses/DeleteDeckDialog";
import { UploadDeckModal } from "@/components/courses/UploadDeckModal";
import {
  UploadingDecks,
  UploadJobProgress,
} from "@/components/courses/UploadProgress";
import { useResumeImageDrafts, useUploadJobs } from "@/lib/upload-jobs";
import { useWorkspaceShell } from "@/components/courses/WorkspaceLayoutShell";
import {
  AnimatedCounter,
  useWorkspaceEntrance,
  useWorkspaceReducedMotion,
} from "@/components/ui/workspace-motion";
import { WorkspaceGuideButton } from "@/components/ui/workspace-guide";
import {
  getDefaultDemoSession,
  useWorkspaceSession,
} from "@/components/courses/use-workspace-session";
import { type DemoSession } from "@/lib/demo-auth";
import {
  canDeleteDocument,
  getCourseRoleCapabilities,
  resolveClientCourseRole,
} from "@/lib/rbac";
import {
  type CourseCardItem,
  type CourseDocumentItem,
  type CourseFlagItem,
  type CourseMemberItem,
} from "@/lib/mock-data";
import {
  selectCourseById,
  selectDocumentsByCourseId,
  selectFlagsByCourseId,
  selectMembersByCourseId,
  useSyncedCourseWorkspace,
} from "@/lib/demo-store";
import { seedOneSamplePptxDeck } from "@/lib/sample-seed";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

type DeckStatusFilter = "all" | "reviewing" | "published";

export interface CourseDetailClientProps {
  course: CourseCardItem;
  documents: readonly CourseDocumentItem[];
  initialMembers?: readonly CourseMemberItem[];
  initialFlags?: readonly CourseFlagItem[];
  initialSession?: DemoSession | null;
  initialUploadOpen?: boolean;
}

const DEFAULT_SESSION: DemoSession = getDefaultDemoSession(0);

export function CourseDetailClient({
  course: initialCourse,
  documents: initialDocuments,
  initialMembers = [],
  initialFlags = [],
  initialSession = null,
  initialUploadOpen = false,
}: CourseDetailClientProps) {
  const router = useRouter();
  const { session } = useWorkspaceSession({
    initialSession,
    defaultSession: DEFAULT_SESSION,
  });

  const workspaceState = useSyncedCourseWorkspace({
    course: initialCourse,
    documents: initialDocuments,
    flags: initialFlags,
    members: initialMembers,
  });
  const course = useMemo(
    () => selectCourseById(workspaceState, initialCourse.id, initialCourse),
    [workspaceState, initialCourse]
  );
  const documents = useMemo(
    () => selectDocumentsByCourseId(workspaceState, course.id, initialDocuments),
    [workspaceState, course.id, initialDocuments]
  );
  const courseFlags = useMemo(
    () => selectFlagsByCourseId(workspaceState, course.id, initialFlags),
    [workspaceState, course.id, initialFlags]
  );
  const courseMembers = useMemo(
    () => selectMembersByCourseId(workspaceState, course.id, initialMembers),
    [workspaceState, course.id, initialMembers]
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

  const allowUpload = caps.canUpload;
  const { jobs } = useUploadJobs();
  const hasActiveUpload = jobs.some((j) => j.courseId === course.id && !j.ready);
  const jobByDocId = new Map(jobs.map((job) => [job.id, job]));
  useResumeImageDrafts(documents, caps.canReview);
  const [deckToDelete, setDeckToDelete] = useState<CourseDocumentItem | null>(null);
  const [deletedTitle, setDeletedTitle] = useState<string | null>(null);
  const allowReview = caps.canReview;
  const isStudent = !allowReview;

  const [statusFilter, setStatusFilter] = useState<DeckStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(
    Boolean(initialUploadOpen && allowUpload)
  );
  const [isSeedingSample, setIsSeedingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [lastUploadedDoc, setLastUploadedDoc] =
    useState<CourseDocumentItem | null>(null);

  const totalSlides = documents.reduce((sum, d) => sum + d.slideCount, 0);
  const totalEquations = documents.reduce((sum, d) => sum + d.equationsTotal, 0);
  const verifiedEquations = documents.reduce(
    (sum, d) => sum + d.equationsVerified,
    0
  );
  const pendingEquations = Math.max(0, totalEquations - verifiedEquations);
  const totalOpenFlags = courseFlags.filter((f) => f.status === "open").length;
  const avgReadiness =
    documents.length > 0
      ? Math.round(
          documents.reduce((sum, d) => sum + d.readinessScore, 0) /
            documents.length
        )
      : 0;

  const handleAddSamplePptx = async () => {
    if (isSeedingSample) return;
    setIsSeedingSample(true);
    setSampleError(null);
    try {
      const result = await seedOneSamplePptxDeck({
        existingCourse: course,
        session,
        existingDeckCount: documents.length,
      });
      setLastUploadedDoc(result.document);
      router.refresh();
    } catch (err) {
      setSampleError(
        err instanceof Error ? err.message : "The sample deck could not be added."
      );
    } finally {
      setIsSeedingSample(false);
    }
  };

  const reviewingCount = documents.filter(
    (d) => d.status === "reviewing"
  ).length;
  const publishedCount = documents.filter(
    (d) => d.status === "published"
  ).length;

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (statusFilter !== "all" && doc.status !== statusFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.weekLabel.toLowerCase().includes(q)
      );
    });
  }, [documents, statusFilter, searchQuery]);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(course.inviteCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const subTabs = [
    {
      label: `Lecture Decks (${documents.length})`,
      href: ROUTES.courseDetail(course.id),
      icon: FileText,
      active: true,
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
      label: `Student Flags (${totalOpenFlags})`,
      href: ROUTES.courseFlags(course.id),
      icon: Flag,
      active: false,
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

  const mainRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useWorkspaceReducedMotion();
  useWorkspaceEntrance(mainRef);

  const featuredDocId = documents[0]?.id ?? course.featuredDocId;
  const handleOpenUploadModal = useCallback(() => setIsUploadOpen(true), [setIsUploadOpen]);
  const { openMobileMenu } = useWorkspaceShell({
    activeNav: "courses",
    currentCourseId: course.id,
    currentDocId: featuredDocId,
    openFlagCount: totalOpenFlags,
    allowStaffTools: allowReview,
    onOpenUpload: allowUpload ? handleOpenUploadModal : undefined,
  });

  return (
    <>
      {/* Sticky Top Header with Semantic Breadcrumbs & Role Context */}
      <header className="relative z-30 flex flex-col gap-2.5 md:sticky md:top-0 border-b border-[#E4E2DC] bg-white px-4 py-2.5 sm:min-h-[4.25rem] sm:flex-row sm:items-center sm:justify-between lg:px-7">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openMobileMenu}
            aria-label="Open navigation menu"
            className="flex min-h-[2.5rem] min-w-[2.5rem] cursor-pointer items-center justify-center rounded-[9px] border border-[#E4E2DC] text-[#16181A] hover:bg-[#F7F5F0] lg:hidden"
          >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumbs" className="equadoc-breadcrumb">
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
                    aria-current="page"
                    className="font-bold text-[#16181A] underline-offset-4 hover:underline"
                  >
                    {course.courseCode}
                  </Link>
                </li>
              </ol>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Invite Code Copy Button */}
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-[#F7F5F0] px-2.5 py-1.5 font-mono text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B]"
            >
              {copiedCode ? (
                <>
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#0A5C44]" />
                  <span className="text-[#0A5C44]">Copied {course.inviteCode}</span>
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

            {/* Primary Upload + Quick 1-Sample PPTX CTA (Role-gated) */}
            {allowUpload && (
              <>
                <button
                  type="button"
                  disabled={isSeedingSample}
                  onClick={() => void handleAddSamplePptx()}
                  className="inline-flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-[9px] border border-[#0B5D6B]/30 bg-[#E6F2F4] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#D5EAEE] disabled:cursor-wait disabled:opacity-70"
                >
                  {isSeedingSample ? (
                    <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                  <span>Sample deck</span>
                </button>
                <button
                  type="button"
                  data-tour="course-upload-cta"
                  onClick={() => setIsUploadOpen(true)}
                  className="inline-flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853]"
                >
                  <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Upload Slide Deck</span>
                </button>
              </>
            )}

            <WorkspaceGuideButton pageId="course-detail" />
          </div>
        </header>

        {/* Main Course Workspace Content */}
        <main
          ref={mainRef}
          data-eq-stage
          className="mx-auto w-full max-w-[74rem] flex-1 px-4 py-6 lg:px-7"
        >
          {/* 1. Course Overview Editorial Card */}
          <section
            data-eq-enter
            className="rounded-[18px] border border-[#E4E2DC] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)] lg:p-6"
          >
            <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-center">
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
                  {course.coordinator} &bull; {course.assistantCount}{" "}
                  {course.assistantCount === 1
                    ? "Teaching Assistant"
                    : "Teaching Assistants"}{" "}
                  &bull; {totalSlides} Total Slides
                </p>
              </div>

              {/* 3 Compact Inline Metrics */}
              <div
                data-tour="course-header-metrics"
                className="grid shrink-0 grid-cols-3 divide-x divide-[#ECEAE4] rounded-[14px] border border-[#ECEAE4] bg-[#FAF9F5] py-3"
              >
                <div className="px-4">
                  <div className="text-[1.25rem] font-bold tracking-[-0.02em] text-[#0B5D6B]">
                    <AnimatedCounter value={avgReadiness} suffix="%" />
                  </div>
                  <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
                    Ready
                  </div>
                </div>
                <div className="px-4">
                  <div className="text-[1.25rem] font-bold tracking-[-0.02em] text-[#16181A]">
                    <AnimatedCounter value={totalEquations} />
                  </div>
                  <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
                    {pendingEquations > 0
                      ? `Equations (${pendingEquations} pending)`
                      : "Equations"}
                  </div>
                </div>
                <div className="px-4">
                  <div className="text-[1.25rem] font-bold tracking-[-0.02em] text-[#16181A]">
                    <AnimatedCounter value={totalOpenFlags} />
                  </div>
                  <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
                    Open Flags
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Course Horizontal Sub-Navigation Tabs */}
            <nav
              aria-label="Course sections"
              data-tour="course-subtabs"
              className="mt-5 -mb-5 flex flex-wrap items-center gap-1 border-t border-[#ECEAE4] pt-2 lg:-mb-6"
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
                    href={tab.href ?? ROUTES.courseDetail(course.id)}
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

          {/* Polite Live Notification After Uploading a New Deck */}
          {lastUploadedDoc && (
            <div
              role="status"
              aria-live="polite"
              className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#0A7A5B]/30 bg-[#ECFDF5] px-4 py-3 text-[0.8125rem] text-[#0A5C44]"
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>
                  Added &ldquo;{lastUploadedDoc.title}&rdquo; (
                  {lastUploadedDoc.slideCount} slides) and ready to review.
                </span>
              </span>
              <Link
                href={ROUTES.documentReview(course.id, lastUploadedDoc.id)}
                className="inline-flex items-center gap-1 font-bold text-[#0B5D6B] underline underline-offset-4 hover:text-[#084853]"
              >
                <span>Start review</span>
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          <p role="status" className="sr-only">
            {deletedTitle ? `${deletedTitle} was deleted.` : ""}
          </p>

          <UploadingDecks courseId={course.id} />

          {sampleError && (
            <div
              role="alert"
              className="mt-5 flex items-center gap-2 rounded-[12px] border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-[0.8125rem] font-semibold text-[#991B1B]"
            >
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{sampleError}</span>
            </div>
          )}

          {/* 3. Filter & Search Toolbar (only shown when >= 1 deck exists) */}
          {documents.length > 0 && (
            <div
              data-eq-enter
              className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
            >
              <div
                role="group"
                aria-label="Filter lecture decks by status"
                className="inline-flex items-center gap-1 self-start rounded-[10px] border border-[#E4E2DC] bg-white p-1"
              >
                {(
                  [
                    { id: "all" as const, label: `All (${documents.length})` },
                    {
                      id: "reviewing" as const,
                      label: `In Review (${reviewingCount})`,
                    },
                    {
                      id: "published" as const,
                      label: `Published (${publishedCount})`,
                    },
                  ] as const
                ).map((item) => {
                  const isActive = statusFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setStatusFilter(item.id)}
                      className={cn(
                        "relative min-h-[2.125rem] cursor-pointer rounded-[7px] px-3 py-1 text-[0.75rem] font-semibold transition-colors",
                        isActive
                          ? "text-white"
                          : "text-[#5C646D] hover:bg-[#F7F5F0] hover:text-[#16181A]"
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="course-detail-filter-pill"
                          aria-hidden="true"
                          transition={
                            shouldReduceMotion
                              ? { duration: 0.01 }
                              : { type: "spring", stiffness: 420, damping: 34 }
                          }
                          className="pointer-events-none absolute inset-0 rounded-[7px] bg-[#0B5D6B]"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <search className="relative w-full sm:w-[17rem]">
                <label htmlFor="deck-search" className="sr-only">
                  Filter lecture decks by title or week
                </label>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C646D]"
                />
                <input
                  id="deck-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Filter lecture decks..."
                  className="min-h-[2.5rem] w-full rounded-[10px] border border-[#D4D1C9] bg-white py-1.5 pr-3 pl-9 text-[1rem] text-[#16181A] placeholder:text-[#5C646D] transition-colors focus:border-[#0B5D6B] sm:text-[0.875rem]"
                />
              </search>
            </div>
          )}

          {/* 4. Semantic Container-Query Responsive Lecture Decks Table */}
          <div
            data-eq-enter
            data-tour="course-decks-table"
            className={cn(
              "overflow-hidden rounded-[16px] border border-[#E4E2DC] bg-white shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]",
              documents.length === 0 ? "mt-6" : "mt-4",
              // The deck being uploaded is already shown above
              documents.length === 0 && hasActiveUpload && "hidden"
            )}
          >
            {filteredDocs.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[1rem] font-bold tracking-[-0.015em] text-[#16181A]">
                  {documents.length === 0
                    ? "No lecture decks uploaded yet"
                    : `No lecture decks match "${searchQuery}"`}
                </p>
                <p className="mx-auto mt-1.5 max-w-[30rem] text-[0.8125rem] leading-[1.55] text-[#5C646D]">
                  {documents.length === 0
                    ? "Upload a PowerPoint or PDF, or add the sample deck to see how it works."
                    : "Try clearing the filter or searching another module name."}
                </p>
                {allowUpload && documents.length === 0 && (
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={isSeedingSample}
                      onClick={() => void handleAddSamplePptx()}
                      className="inline-flex min-h-[2.625rem] cursor-pointer items-center gap-1.5 rounded-[10px] bg-[#0B5D6B] px-4 py-2 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853] disabled:cursor-wait disabled:opacity-75"
                    >
                      {isSeedingSample ? (
                        <>
                          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                          <span>Adding sample...</span>
                        </>
                      ) : (
                        <>
                          <Plus aria-hidden="true" className="h-4 w-4" />
                          <span>Add sample deck</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isSeedingSample}
                      onClick={() => setIsUploadOpen(true)}
                      className="inline-flex min-h-[2.625rem] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#D4D1C9] bg-white px-4 py-2 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:bg-[#F7F5F0]"
                    >
                      <Upload aria-hidden="true" className="h-4 w-4 text-[#0B5D6B]" />
                      <span>Upload your own</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="decks-table-caption"
                className="equadoc-table-wrapper"
              >
                <table className="equadoc-responsive-table w-full border-collapse text-left">
                  <caption id="decks-table-caption" className="sr-only">
                    {`Lecture decks and accessibility readiness in ${course.courseCode}`}
                  </caption>
                  <thead className="border-b border-[#E4E2DC] bg-[#FAF9F5] text-[0.75rem] font-semibold tracking-[0.05em] text-[#5C646D] uppercase">
                    <tr>
                      <th scope="col" className="px-5 py-3.5">
                        Lecture Deck
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Checked so far
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Readiness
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
                    {filteredDocs.map((doc) => {
                      const pendingItems =
                        doc.equationsTotal -
                        doc.equationsVerified +
                        (doc.imagesTotal - doc.imagesWithAltVerified) +
                        (doc.headingsTotal - doc.headingsVerified);

                      return (
                        <tr
                          key={doc.id}
                          className="transition-colors hover:bg-[#FAF9F5]/80"
                        >
                          {/* Col 1: Deck Title, Format Badge, Slide Count */}
                          <th
                            scope="row"
                            className="px-5 py-4 align-middle font-normal"
                          >
                            <div className="flex items-start gap-3">
                              <span
                                className={cn(
                                  "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border font-mono text-[0.75rem] font-bold uppercase",
                                  doc.fileType === "pptx"
                                    ? "border-[#0B5D6B]/20 bg-[#E6F2F4] text-[#0B5D6B]"
                                    : "border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]"
                                )}
                              >
                                {doc.fileType === "pptx" ? (
                                  <FileSpreadsheet
                                    aria-hidden="true"
                                    className="h-4 w-4"
                                  />
                                ) : (
                                  <FileText
                                    aria-hidden="true"
                                    className="h-4 w-4"
                                  />
                                )}
                              </span>
                              <div className="min-w-0">
                                <Link
                                  href={
                                    isStudent
                                      ? ROUTES.documentRead(course.id, doc.id)
                                      : ROUTES.documentOverview(
                                          course.id,
                                          doc.id
                                        )
                                  }
                                  className="block text-[0.9375rem] font-bold leading-[1.35] text-[#16181A] hover:text-[#0B5D6B]"
                                >
                                  {doc.title}
                                </Link>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[0.75rem] text-[#5C646D]">
                                  <span>{doc.weekLabel}</span>
                                  <span aria-hidden="true">&bull;</span>
                                  <span>.{doc.fileType.toUpperCase()}</span>
                                  <span aria-hidden="true">&bull;</span>
                                  <span>{doc.slideCount} slides</span>
                                  <span aria-hidden="true">&bull;</span>
                                  <span>{doc.updatedAt}</span>
                                </div>
                                {jobByDocId.has(doc.id) && (
                                  <UploadJobProgress job={jobByDocId.get(doc.id)!} />
                                )}
                              </div>
                            </div>
                          </th>

                          {/* Col 2: Audit Element Breakdown */}
                          <td
                            data-label="Checked so far"
                            className="px-4 py-4 align-middle"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[0.75rem] text-[#16181A]">
                              {doc.equationsTotal > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#F7F5F0] px-2 py-1">
                                  <Sigma
                                    aria-hidden="true"
                                    className="h-3 w-3 text-[#0B5D6B]"
                                  />
                                  <span>
                                    {doc.equationsVerified}/{doc.equationsTotal}{" "}
                                    Eq.
                                  </span>
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#F7F5F0] px-2 py-1">
                                <ImageIcon
                                  aria-hidden="true"
                                  className="h-3 w-3 text-[#0B5D6B]"
                                />
                                <span>
                                  {doc.imagesWithAltVerified}/{doc.imagesTotal}{" "}
                                  Alt Text
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#F7F5F0] px-2 py-1">
                                <Heading2
                                  aria-hidden="true"
                                  className="h-3 w-3 text-[#0B5D6B]"
                                />
                                <span>
                                  {doc.headingsVerified}/{doc.headingsTotal} Titles
                                </span>
                              </span>
                            </div>
                          </td>

                          {/* Col 3: Readiness Score Bar */}
                          <td
                            data-label="Readiness"
                            className="px-4 py-4 align-middle"
                          >
                            <div className="w-[7.5rem]">
                              <div className="flex items-center justify-between font-mono text-[0.75rem] font-bold text-[#16181A]">
                                <span>{doc.readinessScore}%</span>
                                <span className="text-[0.75rem] font-medium text-[#5C646D]">
                                  {doc.rightsLabel === "Private Study"
                                    ? "Private"
                                    : "Class"}
                                </span>
                              </div>
                              <div
                                role="progressbar"
                                aria-label={`${doc.title} readiness score`}
                                aria-valuenow={doc.readinessScore}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#ECEAE4]"
                              >
                                <div
                                  data-eq-fill
                                  className={cn(
                                    "h-full rounded-full",
                                    doc.readinessScore === 100
                                      ? "bg-[#0A7A5B]"
                                      : "bg-[#0B5D6B]"
                                  )}
                                  style={{ width: `${doc.readinessScore}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Col 4: Status Badge (Mandatory Icon + Text) */}
                          <td
                            data-label="Status"
                            className="px-4 py-4 align-middle"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              {doc.status === "published" ? (
                                <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#0A7A5B]/25 bg-[#ECFDF5] px-2.5 py-1 text-[0.75rem] font-semibold text-[#0A5C44]">
                                  <CheckCircle2
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                  />
                                  <span>Published</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#D97706]/30 bg-[#FEF3C7] px-2.5 py-1 text-[0.75rem] font-semibold text-[#92400E]">
                                  <Clock
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                  />
                                  <span>
                                    In Review
                                    {pendingItems > 0 ? ` (${pendingItems})` : ""}
                                  </span>
                                </span>
                              )}

                              {doc.openFlags > 0 && (
                                <Link
                                  href={ROUTES.courseFlags(course.id)}
                                  className="inline-flex items-center gap-1 rounded-[8px] border border-[#DC2626]/30 bg-[#FEF2F2] px-2 py-1 text-[0.75rem] font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
                                >
                                  <AlertCircle
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                  />
                                  <span>{doc.openFlags} Flag</span>
                                </Link>
                              )}
                            </div>
                          </td>

                          {/* Col 5: Role-Aware Actions */}
                          <td
                            data-label="Actions"
                            className="px-5 py-4 align-middle whitespace-nowrap"
                          >
                            <div className="equadoc-row-actions flex flex-wrap items-center justify-end gap-2">
                              {isStudent ? (
                                <Link
                                  href={ROUTES.documentRead(course.id, doc.id)}
                                  className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-3 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853]"
                                >
                                  <BookOpen
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                  />
                                  <span>Read<span className="sr-only"> {doc.title}</span></span>
                                </Link>
                              ) : doc.status === "reviewing" ? (
                                <>
                                  <Link
                                    href={ROUTES.documentOverview(
                                      course.id,
                                      doc.id
                                    )}
                                    className="inline-flex min-h-[2.25rem] items-center rounded-[9px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:bg-[#F7F5F0]"
                                  >
                                    Overview
                                    <span className="sr-only"> {doc.title}</span>
                                  </Link>
                                  <Link
                                    href={ROUTES.documentReview(
                                      course.id,
                                      doc.id
                                    )}
                                    className="inline-flex min-h-[2.25rem] items-center gap-1 rounded-[9px] bg-[#0B5D6B] px-3 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853]"
                                  >
                                    <span>Review<span className="sr-only"> {doc.title}</span></span>
                                    <ArrowRight
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5"
                                    />
                                  </Link>
                                </>
                              ) : (
                                <>
                                  <Link
                                    href={ROUTES.documentOverview(
                                      course.id,
                                      doc.id
                                    )}
                                    className="inline-flex min-h-[2.25rem] items-center rounded-[9px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:bg-[#F7F5F0]"
                                  >
                                    Overview
                                    <span className="sr-only"> {doc.title}</span>
                                  </Link>
                                  <Link
                                    href={ROUTES.documentRead(
                                      course.id,
                                      doc.id
                                    )}
                                    className="inline-flex min-h-[2.25rem] items-center gap-1 rounded-[9px] border border-[#0B5D6B]/30 bg-[#E6F2F4] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#D5EAEE]"
                                  >
                                    <BookOpen
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5"
                                    />
                                    <span>Reader<span className="sr-only"> {doc.title}</span></span>
                                  </Link>
                                </>
                              )}
                              {canDeleteDocument(effectiveRole, course.workspaceMode, {
                                isUploader: doc.uploadedById === session.user.id,
                                isCourseCreator,
                              }) && (
                                <button
                                  type="button"
                                  onClick={() => setDeckToDelete(doc)}
                                  aria-label={`Delete deck ${doc.title}`}
                                  title="Delete deck"
                                  className="inline-flex min-h-[2.25rem] min-w-[2.25rem] cursor-pointer items-center justify-center rounded-[9px] border border-[#D4D1C9] bg-white text-[#5C646D] transition-colors hover:border-[#B91C1C] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                                >
                                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                                </button>
                              )}
                            </div>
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

      <DeleteDeckDialog
        courseId={course.id}
        deck={deckToDelete}
        onClose={() => setDeckToDelete(null)}
        onDeleted={(deck) => {
          setDeletedTitle(deck.title);
          setLastUploadedDoc((last) => (last?.id === deck.id ? null : last));
          // The row and its button are gone, so return the keyboard to the page heading
          requestAnimationFrame(() => document.getElementById("main-content")?.focus());
          router.refresh();
        }}
      />

      <UploadDeckModal
        open={isUploadOpen}
        courseId={course.id}
        courseCode={course.courseCode}
        uploaderName={session.user.full_name}
        workspaceMode={course.workspaceMode}
        onClose={() => setIsUploadOpen(false)}
      />
    </>
  );
}
