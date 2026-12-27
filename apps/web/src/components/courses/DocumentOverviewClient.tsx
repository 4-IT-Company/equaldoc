"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Flag,
  Heading2,
  Image as ImageIcon,
  Lock,
  Menu,
  Search,
  Send,
  ShieldCheck,
  Sigma,
  Table2,
  Trash2,
} from "lucide-react";
import { DemoRoleSwitcher } from "@/components/courses/DemoRoleSwitcher";
import { DeleteDeckDialog } from "@/components/courses/DeleteDeckDialog";
import { UploadDeckModal } from "@/components/courses/UploadDeckModal";
import { DeckImageDrafts } from "@/components/courses/UploadProgress";
import { describeItem } from "@/lib/item-text";
import { useResumeImageDrafts } from "@/lib/upload-jobs";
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
  type DocumentInspectionItem,
} from "@/lib/mock-data";
import {
  selectCourseById,
  selectDocumentById,
  selectFlagsByCourseId,
  selectInspectionItems,
  selectMembersByCourseId,
  syncPublishedDocumentFromServer,
  flushPendingWorkspaceMutations,
  useSyncedCourseWorkspace,
  type DemoWorkspaceState,
} from "@/lib/demo-store";
import { ROUTES } from "@/lib/routes";
import {
  classifyIssueDiagnostic,
  summarizeDeckDiagnostics,
} from "@/lib/diagnostics";
import { formatHumanQualityNote } from "@/lib/quality-notes";
import { compileLatexToMathML } from "@/lib/temml";
import { cn } from "@/lib/utils";
import { UncheckedBeforePublish } from "@/components/courses/UncheckedBeforePublish";
import { hasUncheckedEquation } from "@/lib/publish-check";
import { isFormulaIssue, type IssueType } from "@/types/database";

type QueueFilter =
  | "all"
  | "action"
  | "corrupted"
  | "equations"
  | "visuals"
  | "verified";

export interface DocumentOverviewClientProps {
  course: CourseCardItem;
  document: CourseDocumentItem;
  initialItems: readonly DocumentInspectionItem[];
  initialMembers?: readonly CourseMemberItem[];
  initialFlags?: readonly CourseFlagItem[];
  initialSession?: DemoSession | null;
}

const DEFAULT_SESSION: DemoSession = getDefaultDemoSession(0);

function getIssueTypeLabel(issueType: IssueType): string {
  switch (issueType) {
    case "formula_omml":
      return "Slide Equation";
    case "formula_bitmap":
      return "Image Equation";
    case "missing_alt":
      return "Technical Figure";
    case "missing_title":
      return "Slide Heading";
    case "image_only_slide":
      return "Image-Only Slide";
    case "chart_image":
      return "Data Chart";
  }
}

function getOriginLabel(origin: DocumentInspectionItem["extractionOrigin"]): string {
  switch (origin) {
    case "deterministic_omml":
      return "Native Slide Math";
    case "vision_llm_draft":
      return "AI Draft";
    case "heuristic_candidate":
      return "Suggested Title";
    case "manual_author":
      return "Author / TA";
  }
}

export function DocumentOverviewClient({
  course: initialCourse,
  document: initialDoc,
  initialItems,
  initialMembers = [],
  initialFlags = [],
  initialSession = null,
}: DocumentOverviewClientProps) {
  const router = useRouter();
  const { session } = useWorkspaceSession({
    initialSession,
    defaultSession: DEFAULT_SESSION,
  });

  const workspaceState = useSyncedCourseWorkspace({
    course: initialCourse,
    document: initialDoc,
    docId: initialDoc.id,
    items: initialItems,
    flags: initialFlags,
    members: initialMembers,
  });
  const course = useMemo(
    () => selectCourseById(workspaceState, initialCourse.id, initialCourse),
    [workspaceState, initialCourse]
  );
  const doc = useMemo(
    () =>
      selectDocumentById(workspaceState, course.id, initialDoc.id, initialDoc),
    [workspaceState, course.id, initialDoc]
  );
  const items = useMemo(
    () => selectInspectionItems(workspaceState, doc.id, initialItems),
    [workspaceState, doc.id, initialItems]
  );
  const courseOpenFlagCount = useMemo(
    () =>
      selectFlagsByCourseId(workspaceState, course.id, initialFlags).filter(
        (f) => f.status === "open"
      ).length,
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

  const [activeFilter, setActiveFilter] = useState<QueueFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<{
    tone: "locked" | "success" | "error";
    message: string;
  } | null>(null);

  const mainRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useWorkspaceReducedMotion();
  useWorkspaceEntrance(mainRef);

  const allowEdit = caps.canReview;
  const allowPublish = caps.canPublish;
  const allowUpload = caps.canUpload;
  const isStudent = !allowEdit;
  const allowDelete = canDeleteDocument(effectiveRole, course.workspaceMode, {
    isUploader: doc.uploadedById === session.user.id,
    isCourseCreator,
  });
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const docAsList = useMemo(() => [doc], [doc]);
  useResumeImageDrafts(docAsList, allowEdit);

  const pendingEquationsFromDeck = Math.max(
    0,
    doc.equationsTotal - doc.equationsVerified
  );
  const unverifiedFormulaItems = useMemo(
    () =>
      items.filter(
        (item) =>
          hasUncheckedEquation(item)
      ),
    [items]
  );

  const blockingFormulaCount = Math.max(
    pendingEquationsFromDeck,
    unverifiedFormulaItems.length
  );
  const isPublishLocked = blockingFormulaCount > 0;

  const pendingImages = Math.max(0, doc.imagesTotal - doc.imagesWithAltVerified);
  const pendingHeadings = Math.max(0, doc.headingsTotal - doc.headingsVerified);

  const diagnostics = useMemo(() => summarizeDeckDiagnostics(items), [items]);
  const diagnosticById = useMemo(
    () => new Map(items.map((item) => [item.id, classifyIssueDiagnostic(item)])),
    [items]
  );

  const counts = useMemo(() => {
    let action = 0;
    let equations = 0;
    let visuals = 0;
    let verified = 0;

    for (const item of items) {
      if (item.status !== "verified") action += 1;
      else verified += 1;

      if (isFormulaIssue(item.issueType)) equations += 1;
      else visuals += 1;
    }

    return {
      all: items.length,
      action,
      corrupted: diagnostics.corruptedCount,
      equations,
      visuals,
      verified,
    };
  }, [items, diagnostics.corruptedCount]);

  const firstPendingItem = useMemo(
    () => items.find((item) => item.status !== "verified") ?? items[0],
    [items]
  );

  const compiledMathMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const item of items) {
      if (isFormulaIssue(item.issueType)) {
        const res = compileLatexToMathML(item.latexOrText, {
          displayMode: false,
          annotate: true,
        });
        map.set(item.id, res.valid ? res.mathml : null);
      }
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeFilter === "action" && item.status === "verified") return false;
      if (
        activeFilter === "corrupted" &&
        diagnosticById.get(item.id)?.tier !== "corrupted"
      )
        return false;
      if (activeFilter === "equations" && !isFormulaIssue(item.issueType))
        return false;
      if (activeFilter === "visuals" && isFormulaIssue(item.issueType))
        return false;
      if (activeFilter === "verified" && item.status !== "verified")
        return false;

      if (!q) return true;
      return (
        `slide ${item.slideNumber}`.includes(q) ||
        item.slideTitle.toLowerCase().includes(q) ||
        item.latexOrText.toLowerCase().includes(q) ||
        item.contextCaption.toLowerCase().includes(q) ||
        getIssueTypeLabel(item.issueType).toLowerCase().includes(q)
      );
    });
  }, [items, activeFilter, diagnosticById, searchQuery]);

  const handlePublishAttempt = async () => {
    if (!allowPublish) {
      setPublishFeedback({
        tone: "locked",
        message:
          "Only Course Lecturers and Teaching Assistants can publish decks in Classroom Official workspaces.",
      });
      return;
    }
    setIsPublishing(true);
    setPublishFeedback(null);

    try {
      await flushPendingWorkspaceMutations();

      const payloadIssues = items.map((item) => ({
        id: item.id,
        issue_type: item.issueType,
        status: item.status,
        temml_compile_passed: item.temmlCompilePassed,
      }));

      // Include synthetic blocking formula entry if deck metadata still has unverified formulas
      if (
        pendingEquationsFromDeck > 0 &&
        unverifiedFormulaItems.length === 0
      ) {
        payloadIssues.push({
          id: `${doc.id}-pending-formula-gate`,
          issue_type: "formula_omml",
          status: "pending_review",
          temml_compile_passed: true,
        });
      }

      const response = await fetch("/api/documents/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.id,
          issues: payloadIssues,
        }),
      });

      const data = (await response.json()) as {
        published?: boolean;
        error?: string;
        blockingIssueIds?: string[];
        versionNumber?: number;
        state?: Partial<DemoWorkspaceState>;
      };

      if (!response.ok || !data.published) {
        const slidesList = unverifiedFormulaItems
          .map((item) => `Slide ${item.slideNumber}`)
          .join(", ");
        setPublishFeedback({
          tone: "locked",
          message: slidesList
            ? `Publish locked: Verify ${blockingFormulaCount} pending equation${blockingFormulaCount === 1 ? "" : "s"} (${slidesList}) side-by-side before publishing.`
            : data.error ??
              "Publish locked: All mathematical equations must be verified side-by-side first.",
        });
        return;
      }

      syncPublishedDocumentFromServer({
        courseId: course.id,
        docId: doc.id,
        fallbackDoc: initialDoc,
        versionNumber: data.versionNumber,
        serverState: data.state,
      });
      router.refresh();
      const publishedVer = data.versionNumber ?? doc.publishedVersion ?? 1;
      setPublishFeedback({
        tone: "success",
        message: `Published accessible version (v${publishedVer}). Students in this course can read it now.`,
      });
    } catch {
      setPublishFeedback({
        tone: "error",
        message: "Network error while checking publish gate. Please try again.",
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const reviewHref = firstPendingItem
    ? `${ROUTES.documentReview(course.id, doc.id)}?item=${encodeURIComponent(firstPendingItem.id)}`
    : ROUTES.documentReview(course.id, doc.id);

  const handleOpenUploadModal = useCallback(() => setIsUploadOpen(true), [setIsUploadOpen]);
  const { openMobileMenu } = useWorkspaceShell({
    activeNav: "courses",
    currentCourseId: course.id,
    currentDocId: doc.id,
    openFlagCount: courseOpenFlagCount,
    allowStaffTools: allowEdit,
    onOpenUpload: allowUpload ? handleOpenUploadModal : undefined,
  });

  return (
    <>
      {/* Sticky Top Header with 3-Level Semantic Breadcrumbs */}
      <header className="relative z-30 flex flex-col gap-2.5 md:sticky md:top-0 border-b border-[#E4E2DC] bg-white px-4 py-2.5 sm:min-h-[4.25rem] sm:flex-row sm:items-center sm:justify-between lg:px-7">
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
                <li className="flex min-w-0 items-center">
                  <Link
                    href={ROUTES.documentOverview(course.id, doc.id)}
                    aria-current="page"
                    className="font-bold text-[#16181A] underline-offset-4 hover:underline"
                  >
                    {doc.weekLabel}
                  </Link>
                </li>
              </ol>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact Demo Role Switcher (Auto-restricted to demo personas) */}
            <DemoRoleSwitcher session={session} activeRole={effectiveRole} />

            <Link
              href={ROUTES.documentRead(course.id, doc.id)}
              className="inline-flex min-h-[2.375rem] items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
            >
              <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Reader</span>
            </Link>

            <WorkspaceGuideButton pageId="document-overview" />
          </div>
        </header>

        {/* Main Document Overview Content */}
        <main
          ref={mainRef}
          data-eq-stage
          className="mx-auto w-full max-w-[74rem] flex-1 px-4 py-6 lg:px-7"
        >
          {/* 1. Document Header & ADR-004 Pre-Publish Gate Card */}
          <section
            data-eq-enter
            className="rounded-[18px] border border-[#E4E2DC] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)] lg:p-6"
          >
            <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-start">
              {/* Left: Deck Metadata */}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-[7px] border px-2 py-0.5 font-mono text-[0.75rem] font-bold uppercase",
                      doc.fileType === "pptx"
                        ? "border-[#0B5D6B]/20 bg-[#E6F2F4] text-[#0B5D6B]"
                        : "border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]"
                    )}
                  >
                    {doc.fileType === "pptx" ? (
                      <FileSpreadsheet aria-hidden="true" className="h-3 w-3" />
                    ) : (
                      <FileText aria-hidden="true" className="h-3 w-3" />
                    )}
                    <span>.{doc.fileType}</span>
                  </span>

                  <span className="rounded-[7px] bg-[#FAF9F5] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                    {doc.rightsLabel}
                  </span>

                  {doc.status === "published" ? (
                    <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
                      <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>
                        Published v{doc.publishedVersion ?? 1}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF3C7] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#92400E]">
                      <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>In Review</span>
                    </span>
                  )}
                </div>

                <h1
                  id="main-content"
                  tabIndex={-1}
                  className="mt-2.5 text-balance text-[clamp(1.375rem,1.1rem+0.9vw,1.75rem)] font-bold leading-[1.2] tracking-[-0.025em] text-[#16181A] focus:outline-none focus-visible:outline-[3px]"
                >
                  {doc.title}
                </h1>

                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[0.75rem] text-[#5C646D]">
                  <span>{doc.slideCount} Slides</span>
                  <span aria-hidden="true">&bull;</span>
                  <span>Uploaded by {doc.uploadedBy}</span>
                  <span aria-hidden="true">&bull;</span>
                  <span>Updated {doc.updatedAt}</span>
                </p>
              </div>

              {/* Right: Role-Aware Primary Action + ADR-004 Publish Gatekeeper */}
              <div
                data-tour="doc-review-cta"
                className="flex shrink-0 flex-wrap items-center gap-2.5"
              >
                {isStudent ? (
                  <Link
                    href={ROUTES.documentRead(course.id, doc.id)}
                    className="inline-flex min-h-[2.625rem] items-center gap-2 rounded-[10px] bg-[#0B5D6B] px-4 py-2 text-[0.875rem] font-semibold text-white transition-colors hover:bg-[#084853]"
                  >
                    <BookOpen aria-hidden="true" className="h-4 w-4" />
                    <span>Read Slides</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                ) : (
                  <>
                    <Link
                      href={reviewHref}
                      className="inline-flex min-h-[2.625rem] items-center gap-1.5 rounded-[10px] bg-[#0B5D6B] px-4 py-2 text-[0.875rem] font-semibold text-white transition-colors hover:bg-[#084853]"
                    >
                      <span>
                        {counts.action > 0
                          ? `Start Review (${counts.action})`
                          : "Open Review Workspace"}
                      </span>
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Link>

                    {doc.status === "published" ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={ROUTES.documentRead(course.id, doc.id)}
                          className="inline-flex min-h-[2.625rem] items-center gap-1.5 rounded-[10px] bg-[#0A7A5B] px-4 py-2 text-[0.875rem] font-semibold text-white transition-colors hover:bg-[#08634A]"
                        >
                          <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                          <span>View Published Reader</span>
                        </Link>
                        <a
                          href={`/api/documents/export?courseId=${encodeURIComponent(course.id)}&docId=${encodeURIComponent(doc.id)}`}
                          download
                          className="inline-flex min-h-[2.625rem] items-center gap-1.5 rounded-[10px] border border-[#D4D1C9] bg-white px-3.5 py-2 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                        >
                          <Download aria-hidden="true" className="h-4 w-4" />
                          <span>Download</span>
                        </a>
                        {allowPublish && (
                          <button
                            type="button"
                            onClick={handlePublishAttempt}
                            disabled={isPublishing}
                            aria-describedby="publish-gate-summary"
                            className={cn(
                              "inline-flex min-h-[2.625rem] cursor-pointer items-center gap-1.5 rounded-[10px] border px-3.5 py-2 text-[0.8125rem] font-semibold transition-colors",
                              isPublishLocked
                                ? "border-[#D4D1C9] bg-[#FAF9F5] text-[#5C646D] hover:border-[#991B1B]/40 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                                : "border-[#0B5D6B]/30 bg-white text-[#0B5D6B] hover:border-[#0B5D6B] hover:bg-[#E6F2F4]/50"
                            )}
                          >
                            {isPublishLocked ? (
                              <>
                                <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                                <span>
                                  {isPublishing
                                    ? "Checking..."
                                    : `Re-Publish Locked (${blockingFormulaCount} left)`}
                                </span>
                              </>
                            ) : (
                              <>
                                <Send aria-hidden="true" className="h-3.5 w-3.5" />
                                <span>
                                  {isPublishing
                                    ? "Publishing..."
                                    : `Re-Publish (v${(doc.publishedVersion ?? 1) + 1})`}
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    ) : !allowPublish ? (
                      <span
                        title="Only Course Lecturers and TAs can publish in Classroom Official workspaces"
                        className="inline-flex min-h-[2.625rem] items-center gap-1.5 rounded-[10px] border border-[#D4D1C9] bg-[#FAF9F5] px-4 py-2 text-[0.8125rem] font-semibold text-[#5C646D]"
                      >
                        <Lock aria-hidden="true" className="h-4 w-4" />
                        <span>Publish Restricted (Staff Only)</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handlePublishAttempt}
                        disabled={isPublishing}
                        aria-describedby="publish-gate-summary"
                        className={cn(
                          "inline-flex min-h-[2.625rem] cursor-pointer items-center gap-1.5 rounded-[10px] border px-4 py-2 text-[0.875rem] font-semibold transition-colors",
                          isPublishLocked
                            ? "border-[#D4D1C9] bg-[#FAF9F5] text-[#5C646D] hover:border-[#991B1B]/40 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                            : "border-[#0A7A5B] bg-[#0A7A5B] text-white hover:bg-[#08634A]"
                        )}
                      >
                        {isPublishLocked ? (
                          <>
                            <Lock aria-hidden="true" className="h-4 w-4" />
                            <span>
                              {isPublishing
                                ? "Checking..."
                                : `Publish Locked (${blockingFormulaCount} left)`}
                            </span>
                          </>
                        ) : (
                          <>
                            <Send aria-hidden="true" className="h-4 w-4" />
                            <span>
                              {isPublishing
                                ? "Publishing..."
                                : "Publish Accessible Edition"}
                            </span>
                          </>
                        )}
                      </button>
                    )}
                  </>
                )}
                {allowDelete && (
                  <button
                    type="button"
                    onClick={() => setIsDeleteOpen(true)}
                    className="inline-flex min-h-[2.625rem] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#D4D1C9] bg-white px-3.5 py-2 text-[0.8125rem] font-semibold text-[#5C646D] transition-colors hover:border-[#B91C1C] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                    <span>Delete deck</span>
                  </button>
                )}
              </div>
            </div>

            {allowEdit && <DeckImageDrafts doc={doc} />}

            {/* 2. GitHub PR Checks Style Preflight Strip */}
            <div
              id="publish-gate-summary"
              data-tour="doc-publish-gates"
              className="mt-5 grid grid-cols-1 gap-2.5 border-t border-[#ECEAE4] pt-4 md:grid-cols-3"
            >
              {/* Gate 1: MathML Integrity (Hard Blocking Gate) */}
              <div
                className={cn(
                  "flex items-start gap-2.5 rounded-[12px] border px-3.5 py-2.5",
                  blockingFormulaCount === 0
                    ? "border-[#0A7A5B]/25 bg-[#ECFDF5]/60"
                    : "border-[#D97706]/30 bg-[#FEF3C7]/45"
                )}
              >
                {blockingFormulaCount === 0 ? (
                  <ShieldCheck
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#0A5C44]"
                  />
                ) : (
                  <Lock
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#92400E]"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[0.75rem] font-bold text-[#16181A]">
                    Equations
                  </div>
                  <p className="mt-0.5 text-[0.75rem] text-[#5C646D]">
                    {blockingFormulaCount > 0
                      ? `${blockingFormulaCount} ${blockingFormulaCount === 1 ? "item with equations still needs" : "items with equations still need"} checking.`
                      : doc.equationsTotal === 0
                        ? "No equations waiting to be checked."
                        : `All ${doc.equationsTotal} equations verified.`}
                  </p>
                </div>
              </div>

              {/* Gate 2: Visual Alternative Text */}
              <div
                className={cn(
                  "flex items-start gap-2.5 rounded-[12px] border px-3.5 py-2.5",
                  pendingImages === 0
                    ? "border-[#0A7A5B]/25 bg-[#ECFDF5]/60"
                    : "border-[#E4E2DC] bg-[#FAF9F5]"
                )}
              >
                {pendingImages === 0 ? (
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#0A5C44]"
                  />
                ) : (
                  <ImageIcon
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#0B5D6B]"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[0.75rem] font-bold text-[#16181A]">
                    Image descriptions
                  </div>
                  <p className="mt-0.5 text-[0.75rem] text-[#5C646D]">
                    {pendingImages === 0
                      ? `${doc.imagesWithAltVerified}/${doc.imagesTotal} technical figures described.`
                      : `${pendingImages} of ${doc.imagesTotal} diagrams awaiting alt-text review.`}
                  </p>
                </div>
              </div>

              {/* Gate 3: Headings & Student Flags */}
              <div
                className={cn(
                  "flex items-start gap-2.5 rounded-[12px] border px-3.5 py-2.5",
                  doc.openFlags > 0
                    ? "border-[#DC2626]/25 bg-[#FEF2F2]/70"
                    : pendingHeadings === 0
                      ? "border-[#0A7A5B]/25 bg-[#ECFDF5]/60"
                      : "border-[#E4E2DC] bg-[#FAF9F5]"
                )}
              >
                {doc.openFlags > 0 ? (
                  <Flag
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]"
                  />
                ) : (
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#0A5C44]"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[0.75rem] font-bold text-[#16181A]">
                    Headings &amp; Student Flags
                  </div>
                  <p className="mt-0.5 text-[0.75rem] text-[#5C646D]">
                    {doc.openFlags > 0
                      ? `${doc.openFlags} open student flag • ${doc.headingsVerified}/${doc.headingsTotal} titles.`
                      : `${doc.headingsVerified}/${doc.headingsTotal} slide titles • 0 open flags.`}
                  </p>
                </div>
              </div>
            </div>

            {allowPublish && (
              <UncheckedBeforePublish
                courseId={course.id}
                docId={doc.id}
                items={items}
                published={doc.status === "published"}
                className="mt-4"
              />
            )}

            {/* Live Publish Gatekeeper Feedback Banner */}
            {!isStudent && publishFeedback && (
              <div
                role="status"
                aria-live="polite"
                className={cn(
                  "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-[0.8125rem]",
                  publishFeedback.tone === "success"
                    ? "border-[#0A7A5B]/30 bg-[#ECFDF5] text-[#0A5C44]"
                    : "border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B]"
                )}
              >
                <span className="inline-flex items-center gap-2 font-semibold">
                  {publishFeedback.tone === "success" ? (
                    <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                  )}
                  <span>{publishFeedback.message}</span>
                </span>

                {publishFeedback.tone === "success" ? (
                  <Link
                    href={ROUTES.documentRead(course.id, doc.id)}
                    className="inline-flex items-center gap-1 font-bold text-[#0B5D6B] underline underline-offset-4 hover:text-[#084853]"
                  >
                    <span>Open Reader</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <Link
                    href={reviewHref}
                    className="inline-flex items-center gap-1 font-bold text-[#991B1B] underline underline-offset-4 hover:text-[#7F1D1D]"
                  >
                    <span>Verify Equations Now</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            )}
          </section>

          {/* 3. 4-Card Deterministic Audit Breakdown Strip */}
          <section
            aria-label="Accessibility audit summary"
            data-tour="doc-audit-cards"
            className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
          >
            {/* Card 1: WCAG Readiness */}
            <div
              data-eq-enter
              className="rounded-[14px] border border-[#E4E2DC] bg-white p-4"
            >
              <div className="flex items-center justify-between text-[0.75rem] font-semibold text-[#5C646D]">
                <span>Accessibility readiness</span>
                <span className="font-mono text-[0.75rem] text-[#0B5D6B]">
                  {doc.status === "published" ? "Published" : "In review"}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[1.5rem] font-bold tracking-[-0.03em] text-[#16181A]">
                  <AnimatedCounter value={doc.readinessScore} suffix="%" />
                </span>
                <span className="text-[0.75rem] font-medium text-[#5C646D]">
                  {doc.slideCount} slides
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEAE4]">
                <div
                  data-eq-fill
                  className={cn(
                    "h-full rounded-full",
                    doc.readinessScore === 100 ? "bg-[#0A7A5B]" : "bg-[#0B5D6B]"
                  )}
                  style={{ width: `${doc.readinessScore}%` }}
                />
              </div>
            </div>

            {/* Card 2: MathML Equations */}
            <div
              data-eq-enter
              className="rounded-[14px] border border-[#E4E2DC] bg-white p-4"
            >
              <div className="flex items-center justify-between text-[0.75rem] font-semibold text-[#5C646D]">
                <span>Equations</span>
                <span className="inline-flex items-center gap-1 font-mono text-[0.75rem] text-[#5C646D]">
                  <Sigma aria-hidden="true" className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[1.5rem] font-bold tracking-[-0.03em] text-[#16181A]">
                  <AnimatedCounter value={doc.equationsVerified} />/{doc.equationsTotal}
                </span>
                <span className="text-[0.75rem] font-medium text-[#5C646D]">
                  verified
                </span>
              </div>
              <p className="mt-2 text-[0.75rem] font-medium text-[#5C646D]">
                {doc.equationsTotal === 0
                  ? "No formulas in this deck"
                  : blockingFormulaCount === 0
                    ? "All formulas passed validation"
                    : `${blockingFormulaCount} ${blockingFormulaCount === 1 ? "item" : "items"} to check before publishing`}
              </p>
            </div>

            {/* Card 3: Visual Alt-Text */}
            <div
              data-eq-enter
              className="rounded-[14px] border border-[#E4E2DC] bg-white p-4"
            >
              <div className="flex items-center justify-between text-[0.75rem] font-semibold text-[#5C646D]">
                <span>Visual Alt-Text</span>
                <span className="inline-flex items-center gap-1 font-mono text-[0.75rem] text-[#5C646D]">
                  <ImageIcon aria-hidden="true" className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[1.5rem] font-bold tracking-[-0.03em] text-[#16181A]">
                  <AnimatedCounter value={doc.imagesWithAltVerified} />/{doc.imagesTotal}
                </span>
                <span className="text-[0.75rem] font-medium text-[#5C646D]">
                  described
                </span>
              </div>
              <p className="mt-2 text-[0.75rem] font-medium text-[#5C646D]">
                {pendingImages === 0
                  ? "All diagrams accessible"
                  : `${pendingImages} figure${pendingImages === 1 ? "" : "s"} missing alt-text`}
              </p>
            </div>

            {/* Card 4: Slide Structure & Flags */}
            <div
              data-eq-enter
              className="rounded-[14px] border border-[#E4E2DC] bg-white p-4"
            >
              <div className="flex items-center justify-between text-[0.75rem] font-semibold text-[#5C646D]">
                <span>Headings &amp; Flags</span>
                <span className="inline-flex items-center gap-1 font-mono text-[0.75rem] text-[#5C646D]">
                  <Heading2 aria-hidden="true" className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[1.5rem] font-bold tracking-[-0.03em] text-[#16181A]">
                  <AnimatedCounter value={doc.headingsVerified} />/{doc.headingsTotal}
                </span>
                <span className="text-[0.75rem] font-medium text-[#5C646D]">
                  titles
                </span>
              </div>
              <p className="mt-2 text-[0.75rem] font-medium text-[#5C646D]">
                {doc.imageOnlySlides > 0
                  ? `${doc.imageOnlySlides} image-only • ${doc.openFlags} ${doc.openFlags === 1 ? "flag" : "flags"}`
                  : `${doc.openFlags} open student flag${doc.openFlags === 1 ? "" : "s"}`}
              </p>
            </div>
          </section>

          {/* 3B. PDF / Slide Diagnostic Breakdown (Corrupted vs Needs Fix vs Clean) */}
          {(doc.fileType === "pdf" || diagnostics.corruptedCount > 0) && (
            <section
              aria-label="Document diagnostic health classification"
              data-eq-enter
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#E4E2DC] bg-white px-4 py-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[0.75rem] font-bold uppercase tracking-[0.04em] text-[#5C646D]">
                  Diagnostic Triage:
                </span>
                <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#991B1B]">
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{diagnostics.corruptedCount} Corrupted</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF3C7] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#92400E]">
                  <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{diagnostics.needsFixCount} Needs Fix</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
                  <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{diagnostics.verifiedCount} Clean / Verified</span>
                </span>
              </div>
              <span className="text-[0.75rem] text-[#5C646D]">
                {diagnostics.corruptedCount > 0
                  ? `${diagnostics.corruptedGlyphCount} glyph/text corruption • ${diagnostics.imageOnlyCount} scanned slide`
                  : "Zero corrupted glyph or scanned-page issues detected."}
              </span>
            </section>
          )}

          {/* 4. Filter Pills & Search Bar for Audited Elements */}
          <div
            data-eq-enter
            className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
          >
            <div
              role="group"
              aria-label="Filter inspected document elements"
              className="inline-flex flex-wrap items-center gap-1 self-start rounded-[10px] border border-[#E4E2DC] bg-white p-1"
            >
              {(
                [
                  { id: "all" as const, label: `All (${counts.all})` },
                  {
                    id: "action" as const,
                    label: `Action Required (${counts.action})`,
                  },
                  ...(doc.fileType === "pdf" || counts.corrupted > 0
                    ? [
                        {
                          id: "corrupted" as const,
                          label: `Corrupted (${counts.corrupted})`,
                        },
                      ]
                    : []),
                  {
                    id: "equations" as const,
                    label: `Equations (${counts.equations})`,
                  },
                  {
                    id: "visuals" as const,
                    label: `Visuals & Titles (${counts.visuals})`,
                  },
                  {
                    id: "verified" as const,
                    label: `Verified (${counts.verified})`,
                  },
                ] as const
              ).map((pill) => {
                const isActive = activeFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveFilter(pill.id)}
                    className={cn(
                      "relative min-h-[2.125rem] cursor-pointer rounded-[7px] px-3 py-1 text-[0.75rem] font-semibold transition-colors",
                      isActive
                        ? "text-white"
                        : "text-[#5C646D] hover:bg-[#F7F5F0] hover:text-[#16181A]"
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="doc-overview-filter-pill"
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

            <search className="relative w-full sm:w-[17rem]">
              <label htmlFor="element-search" className="sr-only">
                Filter slide elements by slide number, topic, or LaTeX
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C646D]"
              />
              <input
                id="element-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Filter slides or LaTeX..."
                className="min-h-[2.5rem] w-full rounded-[10px] border border-[#D4D1C9] bg-white py-1.5 pr-3 pl-9 text-[1rem] text-[#16181A] placeholder:text-[#5C646D] transition-colors focus:border-[#0B5D6B] sm:text-[0.875rem]"
              />
            </search>
          </div>

          {/* 5. Semantic Container-Query Responsive Audited Elements Table */}
          <div
            data-eq-enter
            className="mt-4 overflow-hidden rounded-[16px] border border-[#E4E2DC] bg-white shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]"
          >
            {filteredItems.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[0.9375rem] font-semibold text-[#16181A]">
                  No inspected elements match this filter
                </p>
                <p className="mt-1 text-[0.8125rem] text-[#5C646D]">
                  Switch back to &ldquo;All&rdquo; or clear the search query to inspect every slide element.
                </p>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="doc-elements-caption"
                className="equadoc-table-wrapper"
              >
                <table className="equadoc-responsive-table w-full border-collapse text-left">
                  <caption id="doc-elements-caption" className="sr-only">
                    {`Items to check in ${doc.title}`}
                  </caption>
                  <thead className="border-b border-[#E4E2DC] bg-[#FAF9F5] text-[0.75rem] font-semibold tracking-[0.05em] text-[#5C646D] uppercase">
                    <tr>
                      <th scope="col" className="px-5 py-3.5">
                        Slide
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Item
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Accessible Version
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-3.5 text-right">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE4]">
                    {filteredItems.map((item) => {
                      const isFormula = isFormulaIssue(item.issueType);
                      const diag = diagnosticById.get(item.id);
                      const humanNote = formatHumanQualityNote(item.qualityNote);
                      const renderedMathMl = isFormula
                        ? compiledMathMap.get(item.id)
                        : null;
                      const itemReviewHref = `${ROUTES.documentReview(course.id, doc.id)}?item=${encodeURIComponent(item.id)}`;
                      const itemReadHref = `${ROUTES.documentRead(course.id, doc.id)}#slide-${item.slideNumber}`;

                      return (
                        <tr
                          key={item.id}
                          className="transition-colors hover:bg-[#FAF9F5]/80"
                        >
                          {/* Col 1: Slide Number & Heading */}
                          <th
                            scope="row"
                            className="px-5 py-4 align-top font-normal"
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="inline-flex shrink-0 items-center justify-center rounded-[7px] border border-[#E4E2DC] bg-[#FAF9F5] px-2 py-1 font-mono text-[0.75rem] font-bold text-[#16181A]">
                                Slide {item.slideNumber}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[0.875rem] font-bold leading-[1.35] text-[#16181A]">
                                  {item.slideTitle}
                                </div>
                                <div className="mt-0.5 text-[0.75rem] text-[#5C646D]">
                                  {item.contextCaption}
                                </div>
                              </div>
                            </div>
                          </th>

                          {/* Col 2: Issue Type & WCAG */}
                          <td
                            data-label="Item"
                            className="px-4 py-4 align-top whitespace-nowrap"
                          >
                            <div className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#E4E2DC] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A]">
                              {isFormula ? (
                                <Sigma
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#0B5D6B]"
                                />
                              ) : item.issueType === "missing_title" ? (
                                <Heading2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#0B5D6B]"
                                />
                              ) : item.issueType === "chart_image" ? (
                                <Table2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#0B5D6B]"
                                />
                              ) : (
                                <ImageIcon
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#0B5D6B]"
                                />
                              )}
                              <span>{getIssueTypeLabel(item.issueType)}</span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[0.75rem] text-[#5C646D]">
                              <span>{getOriginLabel(item.extractionOrigin)}</span>
                            </div>
                            {diag && diag.tier !== "verified" && (
                              <span
                                className={cn(
                                  "mt-1.5 inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-[0.75rem] font-semibold",
                                  diag.tier === "corrupted"
                                    ? "bg-[#FEF2F2] text-[#991B1B]"
                                    : "bg-[#FEF3C7] text-[#92400E]"
                                )}
                              >
                                {diag.tier === "corrupted" && (
                                  <AlertTriangle aria-hidden="true" className="h-3 w-3" />
                                )}
                                <span>{diag.badgeLabel}</span>
                              </span>
                            )}
                          </td>

                          {/* Col 3: Live Equations or Alt-Text Preview */}
                          <td
                            data-label="Accessible Version"
                            className="max-w-[24rem] px-4 py-4 align-top"
                          >
                            {isFormula ? (
                              <div className="space-y-1.5">
                                {renderedMathMl ? (
                                  <div
                                    className="overflow-x-auto rounded-[9px] border border-[#ECEAE4] bg-[#FAF9F5] px-3 py-2 text-[0.9375rem] text-[#16181A]"
                                    dangerouslySetInnerHTML={{
                                      __html: renderedMathMl,
                                    }}
                                  />
                                ) : (
                                  <div className="rounded-[9px] border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-[0.75rem] font-semibold text-[#991B1B]">
                                    Formula syntax needs manual edit
                                  </div>
                                )}
                                <code className="block w-0 min-w-full truncate font-mono text-[0.75rem] text-[#5C646D]">
                                  {item.latexOrText}
                                </code>
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                <p className="text-[0.8125rem] leading-[1.45] text-[#16181A]">
                                  {describeItem(item)}
                                </p>
                                {item.chartTable && item.chartTable.headers.length > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#0B5D6B]/20 bg-[#E6F2F4] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#0B5D6B]">
                                    <Table2 aria-hidden="true" className="h-3 w-3" />
                                    <span>
                                      Table ({item.chartTable.headers.length} cols &times;{" "}
                                      {item.chartTable.rows.length} rows)
                                    </span>
                                  </span>
                                )}
                              </div>
                            )}

                            {(humanNote || (diag && diag.tier === "corrupted")) && (
                              <p className="mt-1.5 rounded-[7px] border border-[#D97706]/25 bg-[#FEF3C7]/45 px-2.5 py-1 text-[0.75rem] text-[#92400E]">
                                {humanNote || diag?.reasonSummary}
                              </p>
                            )}

                            {item.flagNote && (
                              <p className="mt-2 rounded-[8px] border border-[#DC2626]/25 bg-[#FEF2F2] px-2.5 py-1.5 text-[0.75rem] font-medium text-[#991B1B]">
                                {item.flagNote}
                              </p>
                            )}
                          </td>

                          {/* Col 4: Semantic Status Badge */}
                          <td
                            data-label="Status"
                            className="px-4 py-4 align-top whitespace-nowrap"
                          >
                            {item.status === "verified" ? (
                              <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2.5 py-1 text-[0.75rem] font-semibold text-[#0A5C44]">
                                <CheckCircle2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                                <span>Verified</span>
                              </span>
                            ) : item.status === "flagged_by_student" ? (
                              <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2.5 py-1 text-[0.75rem] font-semibold text-[#991B1B]">
                                <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                                <span>Student Flag</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF3C7] px-2.5 py-1 text-[0.75rem] font-semibold text-[#92400E]">
                                <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                                <span>Pending Review</span>
                              </span>
                            )}

                            {item.verifiedBy && item.status === "verified" && (
                              <div className="mt-1 text-[0.75rem] font-medium whitespace-normal text-[#5C646D]">
                                by {item.verifiedBy}
                              </div>
                            )}
                          </td>

                          {/* Col 5: Action Link */}
                          <td
                            data-label="Action"
                            className="px-5 py-4 align-top whitespace-nowrap md:text-right"
                          >
                            {isStudent ? (
                              <Link
                                href={itemReadHref}
                                className="inline-flex min-h-[2.25rem] items-center gap-1 rounded-[8px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                              >
                                <span>Read Slide {item.slideNumber}</span>
                                <ArrowRight
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                              </Link>
                            ) : item.status === "verified" ? (
                              <Link
                                href={itemReviewHref}
                                className="inline-flex min-h-[2.25rem] items-center gap-1 rounded-[8px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                              >
                                <span>Inspect<span className="sr-only"> slide {item.slideNumber}, {getIssueTypeLabel(item.issueType)}</span></span>
                              </Link>
                            ) : (
                              <Link
                                href={itemReviewHref}
                                className="inline-flex min-h-[2.25rem] items-center gap-1 rounded-[8px] bg-[#0B5D6B] px-3 py-1.5 text-[0.75rem] font-semibold text-white transition-colors hover:bg-[#084853]"
                              >
                                <span>Verify<span className="sr-only"> slide {item.slideNumber}, {getIssueTypeLabel(item.issueType)}</span></span>
                                <ArrowRight
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                              </Link>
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

      {/* Native <dialog> Upload Lecture Deck Modal (Accessible from Sidebar CTA) */}
      <DeleteDeckDialog
        courseId={course.id}
        deck={isDeleteOpen ? doc : null}
        onClose={() => setIsDeleteOpen(false)}
        onDeleted={() => router.replace(ROUTES.courseDetail(course.id))}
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
