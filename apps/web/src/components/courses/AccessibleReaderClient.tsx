"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardEdit,
  Clock,
  Contrast,
  Copy,
  Download,
  FileText,
  Flag,
  Heading2,
  Image as ImageIcon,
  Menu,
  Sigma,
  Table2,
  Volume2,
  X,
} from "lucide-react";
import { DemoRoleSwitcher } from "@/components/courses/DemoRoleSwitcher";
import { describeItem, getItemKindLabel } from "@/lib/item-text";
import { UploadDeckModal } from "@/components/courses/UploadDeckModal";
import { useWorkspaceShell } from "@/components/courses/WorkspaceLayoutShell";
import { WorkspaceGuideButton } from "@/components/ui/workspace-guide";
import {
  useWorkspaceEntrance,
  useWorkspaceReducedMotion,
} from "@/components/ui/workspace-motion";
import {
  getDefaultDemoSession,
  useWorkspaceSession,
} from "@/components/courses/use-workspace-session";
import { type DemoSession } from "@/lib/demo-auth";
import {
  getCourseRoleCapabilities,
  resolveClientCourseRole,
} from "@/lib/rbac";
import { isSupabaseConfigured } from "@/lib/supabase/client";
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
  selectSlidesByDocId,
  submitStudentFlagInStore,
  useSyncedCourseWorkspace,
} from "@/lib/demo-store";
import { ROUTES } from "@/lib/routes";
import { summarizeFormulaStructure } from "@/lib/formula-risk";
import { ReaderReportRequestSchema } from "@/lib/schemas";
import {
  buildUnifiedSlideReaderModel,
  type UnifiedReaderBlock,
} from "@/lib/slide-reader";
import { buildMathCatSpeechPreview, compileLatexToMathML } from "@/lib/temml";
import { cn } from "@/lib/utils";
import { flattenLists, groupOcrBlocks } from "@/lib/reader-lists";
import { ReaderListView, ReaderSegments } from "@/components/courses/ReaderListView";
import { WalkthroughSteps } from "@/components/courses/WalkthroughSteps";
import type { SlideDocument } from "@/types/worker";
import { isFormulaIssue, type ReaderReportCategory } from "@/types/database";

type TextScale = "100" | "115" | "130";

interface OutlineEntry {
  id: string;
  kind: "slide" | "issue" | "table";
  slideNumber: number;
  title: string;
  sectionId: string;
  headingId: string;
  isFormula: boolean;
  hasTable?: boolean;
  isFlagged: boolean;
}

export interface AccessibleReaderClientProps {
  course: CourseCardItem;
  document: CourseDocumentItem;
  initialItems: readonly DocumentInspectionItem[];
  initialSlides?: readonly SlideDocument[];
  initialMembers?: readonly CourseMemberItem[];
  initialFlags?: readonly CourseFlagItem[];
  initialSession?: DemoSession | null;
  isAuthenticatedSession?: boolean;
}

const DEFAULT_SESSION: DemoSession = getDefaultDemoSession(2);

const REPORT_CATEGORIES: readonly {
  value: ReaderReportCategory;
  label: string;
  hint: string;
}[] = [
  {
    value: "math_readout_issue",
    label: "Math Readout Issue",
    hint: "Equation sounds ambiguous, truncated, or incorrect in my screen reader.",
  },
  {
    value: "unclear_alt",
    label: "Unclear Figure Alt-Text",
    hint: "Diagram description is missing axes, boundaries, or key labels.",
  },
  {
    value: "broken_order",
    label: "Broken Reading Order",
    hint: "Slide headings, captions, or equations read out of logical sequence.",
  },
] as const;

function ReaderFigureSvg({ courseId, label }: { courseId: string; label: string }) {
  if (courseId === "crypto-sec") {
    return (
      <svg
        role="img"
        aria-label={label}
        viewBox="0 0 360 150"
        className="h-auto w-full max-w-[26rem]"
      >
        <rect x="8" y="8" width="344" height="134" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
        <rect x="28" y="24" width="112" height="32" rx="6" fill="#E6F2F4" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="84" y="44" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0B5D6B">
          Left Half (L_i-1)
        </text>
        <rect x="220" y="24" width="112" height="32" rx="6" fill="#E6F2F4" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="276" y="44" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0B5D6B">
          Right Half (R_i-1)
        </text>
        <rect x="136" y="74" width="88" height="30" rx="6" fill="#FFFFFF" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="180" y="93" textAnchor="middle" fontSize="11" fontWeight="700" fill="#16181A">
          F(R, K_i)
        </text>
        <circle cx="84" cy="89" r="11" fill="#FFFFFF" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="84" y="93" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0B5D6B">
          ⊕
        </text>
        <line x1="84" y1="56" x2="84" y2="78" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="276" y1="56" x2="276" y2="89" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="276" y1="89" x2="224" y2="89" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="136" y1="89" x2="95" y2="89" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="84" y1="100" x2="84" y2="124" stroke="#0B5D6B" strokeWidth="1.5" />
        <line x1="276" y1="89" x2="276" y2="124" stroke="#5C646D" strokeWidth="1.5" strokeDasharray="4 3" />
      </svg>
    );
  }

  if (courseId === "iot-arduino") {
    return (
      <svg
        role="img"
        aria-label={label}
        viewBox="0 0 360 150"
        className="h-auto w-full max-w-[26rem]"
      >
        <rect x="8" y="8" width="344" height="134" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
        <rect x="44" y="28" width="128" height="84" rx="8" fill="#E6F2F4" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="108" y="62" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0B5D6B">
          ATmega328P
        </text>
        <text x="108" y="80" textAnchor="middle" fontSize="10" fill="#5C646D">
          D9 (Trig) • D10 (Echo)
        </text>
        <rect x="232" y="40" width="84" height="60" rx="8" fill="#FFFFFF" stroke="#16181A" strokeWidth="1.5" />
        <text x="274" y="68" textAnchor="middle" fontSize="11" fontWeight="700" fill="#16181A">
          Sensor
        </text>
        <text x="274" y="84" textAnchor="middle" fontSize="10" fill="#5C646D">
          5V / GND
        </text>
        <line x1="172" y1="56" x2="232" y2="56" stroke="#0B5D6B" strokeWidth="2" />
        <line x1="172" y1="82" x2="232" y2="82" stroke="#5C646D" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 360 150"
      className="h-auto w-full max-w-[26rem]"
    >
      <rect x="8" y="8" width="344" height="134" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
      <line x1="56" y1="118" x2="316" y2="118" stroke="#5C646D" strokeWidth="1.5" />
      <line x1="68" y1="22" x2="68" y2="128" stroke="#5C646D" strokeWidth="1.5" />
      <path
        d="M 68 118 L 152 42 Q 214 56 268 118 Z"
        fill="#E6F2F4"
        stroke="#0B5D6B"
        strokeWidth="2"
      />
      <line x1="68" y1="118" x2="176" y2="22" stroke="#0B5D6B" strokeWidth="1.75" strokeDasharray="4 3" />
      <circle cx="152" cy="42" r="4" fill="#0B5D6B" />
      <text x="164" y="40" fontSize="10" fontWeight="700" fill="#0B5D6B">
        (1, 3)
      </text>
      <text x="294" y="132" fontSize="10" fill="#5C646D">
        x-axis
      </text>
      <text x="38" y="32" fontSize="10" fill="#5C646D">
        y
      </text>
    </svg>
  );
}

export function AccessibleReaderClient({
  course: initialCourse,
  document: initialDoc,
  initialItems,
  initialSlides = [],
  initialMembers = [],
  initialFlags = [],
  initialSession = null,
  isAuthenticatedSession = false,
}: AccessibleReaderClientProps) {
  const mainRef = useRef<HTMLElement>(null);
  const outlineListRef = useRef<HTMLOListElement>(null);
  const flagDialogRef = useRef<HTMLDialogElement>(null);
  const flagNoteRef = useRef<HTMLTextAreaElement>(null);
  const isProgrammaticJumpRef = useRef(false);
  const jumpTimerRef = useRef<number | null>(null);
  const reducedMotion = useWorkspaceReducedMotion();

  useWorkspaceEntrance(mainRef);

  const { session, isSessionResolved } = useWorkspaceSession({
    initialSession,
    defaultSession: DEFAULT_SESSION,
    syncOnMount: !(
      initialCourse.id === "calc-2" &&
      initialDoc.id === "bab-4-integral" &&
      !isAuthenticatedSession
    ),
  });

  const workspaceState = useSyncedCourseWorkspace({
    enabled: !(
      initialCourse.id === "calc-2" &&
      initialDoc.id === "bab-4-integral" &&
      !isAuthenticatedSession
    ),
    course: initialCourse,
    document: initialDoc,
    docId: initialDoc.id,
    items: initialItems,
    slides: initialSlides,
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
  const allItems = useMemo(
    () => selectInspectionItems(workspaceState, doc.id, initialItems),
    [workspaceState, doc.id, initialItems]
  );
  const items = useMemo(
    () =>
      [...allItems]
        .filter((item) => !item.isDecorative)
        .sort((a, b) => a.slideNumber - b.slideNumber),
    [allItems]
  );
  const parsedSlides = useMemo(
    () => selectSlidesByDocId(workspaceState, doc.id, initialSlides),
    [workspaceState, doc.id, initialSlides]
  );
  const readerModel = useMemo(
    () =>
      buildUnifiedSlideReaderModel({
        docId: doc.id,
        slides: parsedSlides,
        items: allItems,
      }),
    [doc.id, parsedSlides, allItems]
  );
  const tableBlocks = useMemo(() => {
    const out: {
      slideIndex: number;
      slideTitle: string;
      elementId: string;
      headers: string[];
      rows: string[][];
    }[] = [];
    for (const slide of parsedSlides) {
      for (const block of slide.blocks) {
        if (
          block.block_type === "table" &&
          Array.isArray(block.headers) &&
          block.headers.length > 0
        ) {
          out.push({
            slideIndex: slide.slide_index,
            slideTitle:
              slide.title_text || slide.title_candidate || `Slide ${slide.slide_index}`,
            elementId: block.element_id,
            headers: block.headers,
            rows: block.rows ?? [],
          });
        }
      }
    }
    return out;
  }, [parsedSlides]);
  const outlineEntries = useMemo<OutlineEntry[]>(() => {
    if (readerModel.mode === "full_slides") {
      return readerModel.slides.map((slide) => ({
        id: `slide-${slide.slideNumber}`,
        kind: "slide",
        slideNumber: slide.slideNumber,
        title: slide.title,
        sectionId: slide.sectionId,
        headingId: slide.headingId,
        isFormula: slide.hasFormula,
        hasTable: slide.hasTable,
        isFlagged: slide.hasFlagged,
      }));
    }
    const issueEntries: OutlineEntry[] = items.map((item) => ({
      id: item.id,
      kind: "issue",
      slideNumber: item.slideNumber,
      title: item.slideTitle,
      sectionId: `reader-item-${item.id}`,
      headingId: `reader-heading-${item.id}`,
      isFormula: isFormulaIssue(item.issueType),
      isFlagged: item.status === "flagged_by_student",
    }));
    const tableEntries: OutlineEntry[] = tableBlocks.map((tbl) => ({
      id: `table:${tbl.elementId}`,
      kind: "table",
      slideNumber: tbl.slideIndex,
      title: tbl.slideTitle,
      sectionId: `slide-table-${tbl.elementId}`,
      headingId: `table-heading-${tbl.elementId}`,
      isFormula: false,
      hasTable: true,
      isFlagged: false,
    }));
    return [...issueEntries, ...tableEntries];
  }, [readerModel, items, tableBlocks]);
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

  const [textScale, setTextScale] = useState<TextScale>("100");
  const [highContrast, setHighContrast] = useState(false);
  const [activeItemId, setActiveItemId] = useState<string>(
    initialItems[0]?.id ?? ""
  );
  const effectiveActiveItemId = outlineEntries.some(
    (entry) => entry.id === activeItemId
  )
    ? activeItemId
    : (outlineEntries[0]?.id ?? "");
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  // Flag Element Native <dialog> state
  const [flagTarget, setFlagTarget] = useState<DocumentInspectionItem | null>(
    null
  );
  const [flagCategory, setFlagCategory] =
    useState<ReaderReportCategory>("math_readout_issue");
  const [flagNote, setFlagNote] = useState("");
  const [flagError, setFlagError] = useState<string | null>(null);
  const [isSubmittingFlag, setIsSubmittingFlag] = useState(false);

  const isPublicShowcase =
    initialCourse.id === "calc-2" &&
    initialDoc.id === "bab-4-integral" &&
    (isSupabaseConfigured() ? !isAuthenticatedSession : !isSessionResolved);

  const allowEdit = !isPublicShowcase && caps.canReview;
  const allowUpload = !isPublicShowcase && caps.canUpload;
  const openFlagCount = courseOpenFlagCount;

  const compiledMathMap = useMemo(() => {
    const map = new Map<string, string | null>();
    const compileLatex = (key: string, latex: string, displayMode = true) => {
      if (map.has(key) || !latex.trim()) return;
      const res = compileLatexToMathML(latex, {
        displayMode,
        annotate: true,
      });
      map.set(key, res.valid ? res.mathml : null);
    };
    for (const item of items) {
      if (isFormulaIssue(item.issueType)) {
        compileLatex(item.id, item.latexOrText);
      }
      if (item.ocrTextBlocks) {
        item.ocrTextBlocks.forEach((blk, idx) => {
          if (blk.type === "formula") {
            compileLatex(`${item.id}-ocr-${idx}`, blk.text);
          }
        });
      }
    }
    if (readerModel.mode === "full_slides") {
      for (const slide of readerModel.slides) {
        for (const blk of slide.blocks) {
          if (blk.kind === "clean_math") {
            compileLatex(blk.id, blk.latex);
          }
          const inline =
            blk.kind === "paragraph"
              ? [blk]
              : blk.kind === "list"
                ? flattenLists(blk.lists)
                : [];
          for (const part of inline) {
            part.segments.forEach((seg, idx) => {
              if (seg.type === "math") {
                compileLatex(`${part.id}-inline-${idx}`, seg.latex, false);
              }
            });
          }
        }
      }
    }
    return map;
  }, [items, readerModel]);

  // Manage native <dialog> showModal(), close reset, and pointer light-dismiss fallback
  useEffect(() => {
    const dialog = flagDialogRef.current;
    if (!dialog) return;

    if (flagTarget) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [flagTarget]);

  useEffect(() => {
    const dialog = flagDialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      setFlagTarget(null);
      setFlagError(null);
    };

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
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
  }, []);

  const handleOpenFlagModal = (item: DocumentInspectionItem) => {
    if (isPublicShowcase) {
      setLiveAnnouncement(
        "This is a read-only public sample lesson. Sign in to flag items in your courses."
      );
      return;
    }
    setFlagCategory(
      isFormulaIssue(item.issueType) ? "math_readout_issue" : "unclear_alt"
    );
    setFlagNote("");
    setFlagError(null);
    setFlagTarget(item);
  };

  const handleCloseFlagModal = () => {
    flagDialogRef.current?.close();
    setFlagTarget(null);
    setFlagError(null);
  };

  const handleFlagSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!flagTarget || isSubmittingFlag) return;

    const parsed = ReaderReportRequestSchema.safeParse({
      outputId: `out-${doc.id}`,
      issueId: flagTarget.id,
      category: flagCategory,
      note: flagNote.trim(),
    });

    if (!parsed.success) {
      setFlagError(
        parsed.error.issues[0]?.message ??
          "Please describe the accessibility issue (at least 3 characters)."
      );
      flagNoteRef.current?.focus();
      return;
    }

    const categoryLabel =
      REPORT_CATEGORIES.find((c) => c.value === flagCategory)?.label ??
      "Accessibility Flag";

    setIsSubmittingFlag(true);
    setFlagError(null);
    try {
      const flagRes = await submitStudentFlagInStore({
        courseId: course.id,
        doc,
        fallbackItems: initialItems,
        item: flagTarget,
        category: flagCategory,
        categoryLabel,
        note: parsed.data.note,
        reportedBy: session.user.full_name,
      });

      if (!flagRes.ok) {
        setFlagError(
          flagRes.error ??
            "Could not save accessibility flag to database. Please try again."
        );
        return;
      }

      const reportedSlide = flagTarget.slideNumber;
      handleCloseFlagModal();
      setLiveAnnouncement(
        `Accessibility flag submitted for Slide ${reportedSlide}. Teaching assistants have been notified in the review queue.`
      );
    } finally {
      setIsSubmittingFlag(false);
    }
  };

  const copyLatexValue = async (key: string, slideNumber: number, latex: string) => {
    try {
      await navigator.clipboard.writeText(latex);
    } catch {
      // Clipboard fallback still provides visual feedback in demo environments
    }
    setCopiedItemId(key);
    setLiveAnnouncement(`Copied LaTeX expression from Slide ${slideNumber}.`);
    window.setTimeout(() => {
      setCopiedItemId((prev) => (prev === key ? null : prev));
    }, 2200);
  };

  const handleCopyLatex = async (item: DocumentInspectionItem) => {
    await copyLatexValue(item.id, item.slideNumber, item.latexOrText);
  };

  const handleJumpToItem = (entry: OutlineEntry) => {
    if (jumpTimerRef.current !== null) {
      window.clearTimeout(jumpTimerRef.current);
    }
    isProgrammaticJumpRef.current = true;
    jumpTimerRef.current = window.setTimeout(() => {
      isProgrammaticJumpRef.current = false;
      jumpTimerRef.current = null;
    }, 650);

    setActiveItemId(entry.id);
    const section = window.document.getElementById(entry.sectionId);
    const heading = window.document.getElementById(entry.headingId);
    if (section) {
      section.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }
    if (heading) {
      heading.focus({ preventScroll: true });
    }
  };

  useEffect(() => {
    return () => {
      if (jumpTimerRef.current !== null) {
        window.clearTimeout(jumpTimerRef.current);
      }
    };
  }, []);

  // Scroll-spy: sync active Slide Outline item while reading the right sheet
  useEffect(() => {
    if (outlineEntries.length === 0) return;

    const visibleIds = new Set<string>();
    const pickTopVisibleEntry = () => {
      if (isProgrammaticJumpRef.current) return;

      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 24;
      if (nearBottom) {
        const last = outlineEntries[outlineEntries.length - 1];
        if (last) setActiveItemId(last.id);
        return;
      }

      if (window.scrollY <= 40) {
        const first = outlineEntries[0];
        if (first) setActiveItemId(first.id);
        return;
      }

      for (const entry of outlineEntries) {
        if (visibleIds.has(entry.sectionId)) {
          setActiveItemId(entry.id);
          return;
        }
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const ioEntry of entries) {
          if (ioEntry.isIntersecting) {
            visibleIds.add(ioEntry.target.id);
          } else {
            visibleIds.delete(ioEntry.target.id);
          }
        }
        pickTopVisibleEntry();
      },
      {
        rootMargin: "-14% 0px -55% 0px",
        threshold: 0,
      }
    );

    for (const entry of outlineEntries) {
      const el = window.document.getElementById(entry.sectionId);
      if (el) observer.observe(el);
    }

    const handleScrollEdge = () => {
      if (isProgrammaticJumpRef.current) return;
      if (
        window.scrollY <= 40 ||
        window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 24
      ) {
        pickTopVisibleEntry();
      }
    };

    window.addEventListener("scroll", handleScrollEdge, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", handleScrollEdge);
    };
  }, [outlineEntries]);

  // Keep active Slide Outline button visible inside the independent <ol> scroller without moving window scroll
  useEffect(() => {
    const list = outlineListRef.current;
    if (!list || !effectiveActiveItemId) return;

    const targetBtn = list.querySelector<HTMLElement>(
      `[data-outline-id="${CSS.escape(effectiveActiveItemId)}"]`
    );
    if (!targetBtn) return;

    const listRect = list.getBoundingClientRect();
    const btnRect = targetBtn.getBoundingClientRect();
    const edgePad = 16;

    if (btnRect.top < listRect.top + edgePad) {
      list.scrollBy({
        top: btnRect.top - listRect.top - edgePad,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    } else if (btnRect.bottom > listRect.bottom - edgePad) {
      list.scrollBy({
        top: btnRect.bottom - listRect.bottom + edgePad,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    }
  }, [effectiveActiveItemId, reducedMotion]);

  const bodySizeClass =
    textScale === "130"
      ? "text-[1.1875rem] leading-[1.7]"
      : textScale === "115"
        ? "text-[1.0625rem] leading-[1.65]"
        : "text-[0.9375rem] leading-[1.6]";

  const mathSizeClass =
    textScale === "130"
      ? "text-[1.25rem] sm:text-[1.5625rem]"
      : textScale === "115"
        ? "text-[1.125rem] sm:text-[1.375rem]"
        : "text-[1rem] sm:text-[1.25rem]";

  const cardSurfaceClass = highContrast
    ? "border-2 border-[#16181A] bg-white text-[#000000]"
    : "border border-[#E4E2DC] bg-white text-[#16181A] shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]";

  const handleOpenUploadModal = useCallback(() => setIsUploadOpen(true), []);
  const { openMobileMenu } = useWorkspaceShell({
    activeNav: "reader",
    currentCourseId: course.id,
    currentDocId: doc.id,
    openFlagCount,
    allowStaffTools: allowEdit,
    hideSidebar: isPublicShowcase,
    onOpenUpload: allowUpload ? handleOpenUploadModal : undefined,
  });

  return (
    <div
      data-high-contrast={highContrast ? "true" : undefined}
      className={cn(
        "flex min-h-full flex-1 flex-col",
        highContrast
          ? "bg-[#FFFFFF] text-[#000000]"
          : "bg-[#F7F5F0] text-[#16181A]"
      )}
    >
      {/* Sticky Top Reader Toolbar */}
      <header className="relative z-30 flex flex-col gap-2.5 md:sticky md:top-0 border-b border-[#E4E2DC] bg-white px-4 py-2.5 sm:min-h-[4.25rem] sm:flex-row sm:items-center sm:justify-between lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {isPublicShowcase ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <Link
                href={ROUTES.home}
                className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-[9px] border border-[#E4E2DC] bg-[#FAF9F5] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
              >
                <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Back to Home</span>
              </Link>
              <span className="rounded-full border border-[#0B5D6B]/20 bg-[#E6F2F4] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-[#0B5D6B]">
                Sample Accessible Lesson
              </span>
            </div>
          ) : (
            <>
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
                  <li className="flex items-center gap-2">
                    <Link
                      href={ROUTES.documentRead(course.id, doc.id)}
                      aria-current="page"
                      className="font-bold text-[#16181A] underline-offset-4 hover:underline"
                    >
                      {doc.weekLabel} Reader
                    </Link>
                    {doc.status === "published" && (
                      <span className="rounded-full border border-[#0A7A5B]/25 bg-[#ECFDF5] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#0A5C44]">
                        v{doc.publishedVersion ?? 1}
                      </span>
                    )}
                  </li>
                </ol>
              </nav>
            </>
          )}
        </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Low-Vision Text Scale & High Contrast Controls (WCAG 1.4.4) */}
            <div
              data-tour="reader-display-controls"
              className="flex flex-wrap items-center gap-2"
            >
              <div
                role="group"
                aria-label="Reader text size"
                className="inline-flex items-center gap-0.5 rounded-[9px] border border-[#E4E2DC] bg-[#F7F5F0] p-0.5"
              >
                {(["100", "115", "130"] as const).map((scale) => {
                  const isSelected = textScale === scale;
                  return (
                    <button
                      key={scale}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setTextScale(scale)}
                      className={cn(
                        "min-h-[2rem] cursor-pointer rounded-[7px] px-2 py-1 font-mono text-[0.75rem] font-semibold transition-colors",
                        isSelected
                          ? "bg-[#0B5D6B] text-white"
                          : "text-[#5C646D] hover:text-[#16181A]"
                      )}
                    >
                      {scale}%
                    </button>
                  );
                })}
              </div>

              {/* High Contrast Reading Mode Toggle */}
              <button
                type="button"
                aria-pressed={highContrast}
                onClick={() => setHighContrast((prev) => !prev)}
                className={cn(
                  "inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[9px] border px-2.5 py-1 text-[0.75rem] font-semibold transition-colors",
                  highContrast
                    ? "border-[#16181A] bg-[#16181A] text-white"
                    : "border-[#D4D1C9] bg-white text-[#16181A] hover:border-[#0B5D6B]"
                )}
              >
                <Contrast aria-hidden="true" className="h-3.5 w-3.5" />
                <span>High Contrast</span>
              </button>
            </div>

            {isPublicShowcase ? (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/api/documents/export?courseId=${encodeURIComponent(course.id)}&docId=${encodeURIComponent(doc.id)}`}
                  download
                  className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                >
                  <Download aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
                <Link
                  href={ROUTES.login}
                  className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-3.5 py-1.5 text-[0.75rem] font-semibold text-white transition-colors hover:bg-[#084853]"
                >
                  <span>Sign In to Workspace</span>
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <>
                {/* Compact Demo Role Switcher (Auto-restricted to demo personas) */}
                <DemoRoleSwitcher session={session} activeRole={effectiveRole} />

                {(doc.status === "published" || allowEdit) && (
                  <a
                    href={`/api/documents/export?courseId=${encodeURIComponent(course.id)}&docId=${encodeURIComponent(doc.id)}`}
                    download
                    className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                  >
                    <Download aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </a>
                )}

                {/* Staff Quick Shortcut to Side-by-Side Review */}
                {allowEdit && (
                  <Link
                    href={ROUTES.documentReview(course.id, doc.id)}
                    className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-3 py-1.5 text-[0.75rem] font-semibold text-white transition-colors hover:bg-[#084853]"
                  >
                    <ClipboardEdit aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Edit in Review</span>
                  </Link>
                )}

                <WorkspaceGuideButton pageId="accessible-reader" />
              </>
            )}
          </div>
        </header>

        {/* Main 2-Column Documentation Reader Layout (GitBook / MDN Pattern) */}
        <main
          ref={mainRef}
          data-eq-stage
          className="mx-auto w-full max-w-[76rem] flex-1 px-4 py-6 lg:px-7"
        >
          {/* Centralized Polite Live Region for Copy / Flag Announcements */}
          {liveAnnouncement && (
            <div
              role="status"
              aria-live="polite"
              className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#0A7A5B]/30 bg-[#ECFDF5] px-4 py-3 text-[0.8125rem] font-semibold text-[#0A5C44]"
            >
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{liveAnnouncement}</span>
              </span>
              <button
                type="button"
                onClick={() => setLiveAnnouncement(null)}
                className="cursor-pointer text-[0.75rem] font-bold text-[#0A5C44] underline underline-offset-4"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* LEFT COLUMN (3 cols): Viewport-Bounded Sticky Slide Outline (TOC) & Screen Reader Guide */}
            <aside
              data-eq-column
              className="flex flex-col gap-3.5 lg:sticky lg:top-[5.5rem] lg:col-span-3 lg:max-h-[calc(100dvh-6.75rem)]"
            >
              <nav
                data-eq-enter
                data-tour="reader-outline"
                aria-label="Slide outline"
                className={cn(
                  "flex min-h-0 flex-1 flex-col rounded-[16px] p-4",
                  cardSurfaceClass
                )}
              >
                <div className="mb-3 flex shrink-0 items-center justify-between">
                  <h2 className="text-[0.8125rem] font-bold uppercase tracking-[0.04em] text-[#5C646D]">
                    Slide Outline
                  </h2>
                  <span className="font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                    {outlineEntries.length}{" "}
                    {readerModel.mode === "full_slides"
                      ? outlineEntries.length === 1
                        ? "slide"
                        : "slides"
                      : outlineEntries.length === 1
                        ? "section"
                        : "sections"}
                  </span>
                </div>

                <ol
                  ref={outlineListRef}
                  className="equadoc-outline-scroller max-h-[16rem] min-h-0 flex-1 space-y-1 pr-1.5 lg:max-h-none"
                >
                  {outlineEntries.map((entry) => {
                    const isActive = effectiveActiveItemId === entry.id;
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          data-outline-id={entry.id}
                          onClick={() => handleJumpToItem(entry)}
                          aria-current={isActive ? "location" : undefined}
                          className={cn(
                            "flex min-h-[2.5rem] w-full cursor-pointer items-center gap-2 rounded-[9px] px-2.5 py-1.5 text-left text-[0.8125rem] transition-colors",
                            isActive
                              ? "bg-[#E6F2F4] font-bold text-[#0B5D6B]"
                              : "font-medium text-[#5C646D] hover:bg-[#FAF9F5] hover:text-[#16181A]"
                          )}
                        >
                          <span className="shrink-0 font-mono text-[0.75rem] font-bold">
                            S{entry.slideNumber}
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {entry.title}
                          </span>
                          {entry.isFlagged ? (
                            <Flag
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 text-[#991B1B]"
                            />
                          ) : entry.kind === "table" || entry.hasTable ? (
                            <Table2
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 opacity-75"
                            />
                          ) : entry.isFormula ? (
                            <Sigma
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 opacity-75"
                            />
                          ) : entry.kind === "slide" ? (
                            <FileText
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 opacity-75"
                            />
                          ) : (
                            <ImageIcon
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 opacity-75"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </nav>

              {/* NVDA + MathCAT Assistive Navigation Guide (Collapsible) */}
              <details
                open
                data-eq-enter
                className={cn(
                  "group shrink-0 rounded-[16px] p-3.5",
                  cardSurfaceClass
                )}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-[8px] text-[0.75rem] font-bold text-[#0B5D6B] [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>Screen reader keys</span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-[#5C646D] transition-transform duration-200 group-open:rotate-180"
                  />
                </summary>
                <ul className="mt-2.5 space-y-1.5 text-[0.75rem] text-[#5C646D]">
                  <li className="flex items-start gap-2">
                    <kbd className="rounded border border-[#D4D1C9] bg-[#FAF9F5] px-1.5 py-0.5 font-mono text-[0.75rem] font-bold text-[#16181A]">
                      H
                    </kbd>
                    <span>Jump between slides.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <kbd className="rounded border border-[#D4D1C9] bg-[#FAF9F5] px-1.5 py-0.5 font-mono text-[0.75rem] font-bold text-[#16181A]">
                      Enter
                    </kbd>
                    <span>Explore an equation term by term.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <kbd className="rounded border border-[#D4D1C9] bg-[#FAF9F5] px-1.5 py-0.5 font-mono text-[0.75rem] font-bold text-[#16181A]">
                      G
                    </kbd>
                    <span>Jump between described images.</span>
                  </li>
                </ul>
              </details>
            </aside>

            {/* RIGHT COLUMN (9 cols): Focused Single-Column Reading view */}
            <article
              data-eq-column
              data-tour="reader-content"
              className="min-w-0 space-y-5 [overflow-wrap:anywhere] lg:col-span-9"
            >
              {/* 1. Lecture Document Header Card */}
              <header
                data-eq-enter
                className={cn("rounded-[18px] p-5 lg:p-6", cardSurfaceClass)}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-[7px] bg-[#0B5D6B] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-white">
                    {course.courseCode}
                  </span>
                  <span className="rounded-[7px] bg-[#FAF9F5] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                    {doc.weekLabel}
                  </span>
                  {(isPublicShowcase || doc.status === "published") && (
                    <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
                      <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                      <span aria-hidden="true">Checked for accessibility</span>
                    </span>
                  )}
                </div>

                <h1
                  id="main-content"
                  tabIndex={-1}
                  className="mt-3 text-balance text-[clamp(1.5rem,1.2rem+1vw,2rem)] font-bold leading-[1.2] tracking-[-0.025em] focus:outline-none focus-visible:outline-[3px]"
                >
                  {doc.title}
                </h1>

                <p className="mt-2 font-mono text-[0.75rem] text-[#5C646D]">
                  {doc.slideCount}{" "}
                  {readerModel.mode === "full_slides" ? "Slides" : "Excerpted Slides"} &bull;{" "}
                  {doc.equationsTotal}{" "}
                  {doc.equationsTotal === 1 ? "equation" : "equations"} &bull; {doc.imagesTotal}{" "}
                  {doc.imagesTotal === 1 ? "image" : "images"}
                </p>
              </header>

              {/* 2. Sequential Semantic Slide Sections (Full-Slide Mode or Legacy Item Fallback) */}
              {readerModel.mode === "full_slides" ? (
                readerModel.slides.map((slide, sIdx) => {
                  const renderFormulaBlock = (opts: {
                    blockKey: string;
                    slideNumber: number;
                    latex: string;
                    mathMl: string | null | undefined;
                    headingId: string;
                    caption?: string | null;
                    item?: DocumentInspectionItem;
                  }) => {
                    const isCopied = copiedItemId === opts.blockKey;
                    const item = opts.item;
                    return (
                      <div key={opts.blockKey} className="mt-4 space-y-2.5">
                        {item && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-[7px] border border-[#E4E2DC] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                                <Sigma aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                                <span aria-hidden="true">{getItemKindLabel(item.issueType)}</span>
                              </span>
                              {item.status === "verified" ? (
                                <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
                                  <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                                  <span aria-hidden="true">Verified</span>
                                </span>
                              ) : item.status === "flagged_by_student" ? (
                                <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2 py-0.5 text-[0.75rem] font-semibold text-[#991B1B]">
                                  <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                                  <span aria-hidden="true">Flagged</span>
                                  <span className="sr-only">Flagged by a student for review.</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF3C7] px-2 py-0.5 text-[0.75rem] font-semibold text-[#92400E]">
                                  <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                                  <span aria-hidden="true">Draft</span>
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void copyLatexValue(
                                    opts.blockKey,
                                    opts.slideNumber,
                                    opts.latex
                                  )
                                }
                                className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                              >
                                {isCopied ? (
                                  <>
                                    <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#0A5C44]" />
                                    <span className="text-[#0A5C44]">
                                      Copied LaTeX
                                      <span className="sr-only">
                                        {"\u00a0"}
                                        for Slide {opts.slideNumber}
                                      </span>
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Copy aria-hidden="true" className="h-3.5 w-3.5 text-[#5C646D]" />
                                    <span>
                                      Copy LaTeX
                                      <span className="sr-only">
                                        {"\u00a0"}
                                        for Slide {opts.slideNumber}
                                      </span>
                                    </span>
                                  </>
                                )}
                              </button>

                              {!isPublicShowcase && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenFlagModal(item)}
                                  className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#991B1B]/50 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                                >
                                  <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                                  <span>
                                    Flag Element
                                    <span className="sr-only">
                                      {"\u00a0"}
                                      on Slide {opts.slideNumber}
                                    </span>
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {!item && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                void copyLatexValue(
                                  opts.blockKey,
                                  opts.slideNumber,
                                  opts.latex
                                )
                              }
                              className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                            >
                              {isCopied ? (
                                <>
                                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#0A5C44]" />
                                  <span className="text-[#0A5C44]">Copied LaTeX</span>
                                </>
                              ) : (
                                <>
                                  <Copy aria-hidden="true" className="h-3.5 w-3.5 text-[#5C646D]" />
                                  <span>Copy LaTeX</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        <figure
                          className="equadoc-math-block space-y-2.5"
                          aria-labelledby={opts.headingId}
                        >
                          <div
                            className={cn(
                              "overflow-x-auto rounded-[12px] border px-4 py-5 sm:px-6",
                              highContrast
                                ? "border-2 border-[#16181A] bg-white"
                                : "border-[#E4E2DC] bg-[#FAF9F5]"
                            )}
                          >
                            {opts.mathMl ? (
                              <div
                                className={cn("mx-auto w-max", mathSizeClass)}
                                dangerouslySetInnerHTML={{ __html: opts.mathMl }}
                              />
                            ) : (
                              <code className="font-mono text-[0.875rem]">
                                {opts.latex}
                              </code>
                            )}
                          </div>

                          <div
                            className={cn(
                              "rounded-[10px] border px-3.5 py-2.5",
                              highContrast
                                ? "border-2 border-[#16181A] bg-white"
                                : "border-[#ECEAE4] bg-[#FAF9F5]"
                            )}
                          >
                            <div aria-hidden="true" className="flex items-center gap-1.5 text-[0.75rem] font-bold uppercase tracking-[0.04em] text-[#5C646D]">
                              <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                              <span>Spoken Readout Preview (Screen Reader)</span>
                            </div>
                            <p aria-hidden="true" className="mt-1 text-pretty font-mono text-[0.75rem] leading-[1.5] text-[#16181A]">
                              &ldquo;{buildMathCatSpeechPreview(opts.latex)}&rdquo;
                            </p>
                            <p
                              className={cn(
                                "mt-1.5 border-t pt-1.5 text-[0.75rem]",
                                highContrast
                                  ? "border-[#16181A] text-[#000000]"
                                  : "border-[#ECEAE4] text-[#5C646D]"
                              )}
                            >
                              <span className="font-semibold text-[#16181A]">
                                Structure:{" "}
                              </span>
                              <span>{summarizeFormulaStructure(opts.latex)}</span>
                            </p>
                          </div>
                        </figure>

                        <WalkthroughSteps
                          walkthrough={item?.walkthrough}
                          slideNumber={opts.slideNumber}
                        />

                        {item?.flagNote && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-[0.8125rem] text-[#991B1B]">
                            <span className="font-medium">{item.flagNote}</span>
                            {allowEdit && (
                              <Link
                                href={`${ROUTES.documentReview(course.id, doc.id)}?item=${encodeURIComponent(item.id)}`}
                                className="inline-flex shrink-0 items-center gap-1 font-bold underline underline-offset-4"
                              >
                                <span>Resolve in Review</span>
                                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                              </Link>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  };

                  const renderSlideBlock = (block: UnifiedReaderBlock) => {
                    switch (block.kind) {
                      case "subheading":
                        return (
                          <h3
                            key={block.id}
                            className="mt-4 text-[1.0625rem] font-bold leading-[1.35] text-[#16181A]"
                          >
                            {block.text}
                          </h3>
                        );

                      case "paragraph":
                        return (
                          <p
                            key={block.id}
                            className={cn(
                              "mt-3 whitespace-pre-line text-pretty",
                              bodySizeClass,
                              highContrast ? "text-[#000000]" : "text-[#16181A]"
                            )}
                          >
                            <ReaderSegments
                              id={block.id}
                              segments={block.segments}
                              mathById={compiledMathMap}
                            />
                          </p>
                        );

                      case "list":
                        return (
                          <ReaderListView
                            key={block.id}
                            lists={block.lists}
                            mathById={compiledMathMap}
                            className={cn(
                              "mt-3",
                              bodySizeClass,
                              highContrast ? "text-[#000000]" : "text-[#16181A]"
                            )}
                          />
                        );

                      case "table":
                        return (
                          <div
                            key={block.id}
                            tabIndex={0}
                            role="region"
                            aria-label={`Slide ${slide.slideNumber} data table`}
                            className={cn(
                              "mt-4 overflow-x-auto rounded-[12px] border",
                              highContrast
                                ? "border-2 border-[#16181A]"
                                : "border-[#E4E2DC]"
                            )}
                          >
                            <table className="equadoc-data-table w-full border-collapse text-left text-[0.875rem]">
                              <caption className="sr-only">
                                {`Structured data table from Slide ${slide.slideNumber}: ${slide.title}`}
                              </caption>
                              <thead className="border-b border-[#E4E2DC] bg-[#FAF9F5] font-semibold text-[#16181A]">
                                <tr>
                                  {block.headers.map((header, hIdx) => (
                                    <th
                                      key={`${block.id}-h-${hIdx}`}
                                      scope="col"
                                      className="px-4 py-2.5"
                                    >
                                      {header}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#ECEAE4]">
                                {block.rows.map((row, rIdx) => (
                                  <tr key={`${block.id}-r-${rIdx}`}>
                                    {block.headers.map((_, cIdx) => (
                                      <td
                                        key={`${block.id}-r-${rIdx}-c-${cIdx}`}
                                        className="px-4 py-2 text-[#16181A]"
                                      >
                                        {row[cIdx] ?? ""}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        );

                      case "formula_item":
                        return renderFormulaBlock({
                          blockKey: block.item.id,
                          slideNumber: slide.slideNumber,
                          latex: block.item.latexOrText,
                          mathMl: compiledMathMap.get(block.item.id),
                          headingId: slide.headingId,
                          caption: block.item.contextCaption,
                          item: block.item,
                        });

                      case "clean_math":
                        return renderFormulaBlock({
                          blockKey: block.id,
                          slideNumber: slide.slideNumber,
                          latex: block.latex,
                          mathMl: compiledMathMap.get(block.id),
                          headingId: slide.headingId,
                        });

                      case "visual_item": {
                        const item = block.item;
                        return (
                          <div key={block.id} className="mt-4 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 rounded-[7px] border border-[#E4E2DC] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                                  {item.issueType === "chart_image" ||
                                  item.chartTable ? (
                                    <Table2 aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                                  ) : (
                                    <ImageIcon aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                                  )}
                                  <span aria-hidden="true">{getItemKindLabel(item.issueType)}</span>
                                </span>
                                {item.status === "verified" ? (
                                  <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
                                    <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                                    <span aria-hidden="true">Verified</span>
                                  </span>
                                ) : item.status === "flagged_by_student" ? (
                                  <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2 py-0.5 text-[0.75rem] font-semibold text-[#991B1B]">
                                    <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                                    <span aria-hidden="true">Flagged</span>
                                    <span className="sr-only">Flagged by a student for review.</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF3C7] px-2 py-0.5 text-[0.75rem] font-semibold text-[#92400E]">
                                    <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                                    <span aria-hidden="true">Draft</span>
                                  </span>
                                )}
                              </div>

                              {!isPublicShowcase && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenFlagModal(item)}
                                  className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#991B1B]/50 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                                >
                                  <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                                  <span>
                                    Flag Element
                                    <span className="sr-only">
                                      {"\u00a0"}
                                      on Slide {slide.slideNumber}
                                    </span>
                                  </span>
                                </button>
                              )}
                            </div>

                            <figure className="overflow-hidden rounded-[12px] border border-[#E4E2DC] bg-[#FAF9F5]">
                              {(item.cropImageBase64 || isPublicShowcase) && (
                              <div className="flex justify-center border-b border-[#E4E2DC] bg-white p-4">
                                {item.cropImageBase64 ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={item.cropImageBase64}
                                    alt={`Figure on slide ${slide.slideNumber}`}
                                    className="max-h-[18rem] w-auto max-w-full rounded-[6px] object-contain"
                                  />
                                ) : (
                                  <ReaderFigureSvg courseId={course.id} label={`Figure on slide ${slide.slideNumber}`} />
                                )}
                              </div>
                              )}
                              <figcaption
                                className={cn(
                                  "p-4 text-pretty",
                                  bodySizeClass,
                                  highContrast ? "text-[#000000]" : "text-[#16181A]"
                                )}
                              >
                                <span className="mb-1 block font-mono text-[0.75rem] font-bold uppercase tracking-[0.04em] text-[#0B5D6B]">
                                  Figure description
                                </span>
                                {describeItem(item)}
                                {item.longDescription &&
                                  item.longDescription.length > 0 && (
                                    <details className="mt-2.5 rounded-[8px] border border-[#E4E2DC] bg-white px-3 py-2 text-[0.8125rem]">
                                      <summary className="cursor-pointer font-semibold text-[#0B5D6B]">
                                        Detailed Visual Breakdown
                                      </summary>
                                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#16181A]">
                                        {item.longDescription.map((pt, pIdx) => (
                                          <li key={`${item.id}-ld-${pIdx}`}>{pt}</li>
                                        ))}
                                      </ul>
                                    </details>
                                  )}
                              </figcaption>

                              {item.chartTable &&
                                item.chartTable.headers.length > 0 &&
                                item.chartTable.rows.length > 0 && (
                                  <div
                                    tabIndex={0}
                                    role="region"
                                    aria-label={`Data table for Slide ${slide.slideNumber}: ${item.chartTable.caption}`}
                                    className={cn(
                                      "overflow-x-auto border-t bg-white",
                                      highContrast
                                        ? "border-t-2 border-[#16181A]"
                                        : "border-[#E4E2DC]"
                                    )}
                                  >
                                    <table className="equadoc-data-table w-full border-collapse text-left text-[0.875rem]">
                                      <caption className="border-b border-[#ECEAE4] bg-[#FAF9F5] px-4 py-2.5 text-left text-[0.75rem] font-bold text-[#16181A]">
                                        {item.chartTable.caption}
                                      </caption>
                                      <thead className="border-b border-[#E4E2DC] bg-[#FAF9F5] font-semibold text-[#16181A]">
                                        <tr>
                                          {item.chartTable.headers.map(
                                            (header, hIdx) => (
                                              <th
                                                key={`${item.id}-chart-h-${hIdx}`}
                                                scope="col"
                                                className="px-4 py-2.5"
                                              >
                                                {header}
                                              </th>
                                            )
                                          )}
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[#ECEAE4]">
                                        {item.chartTable.rows.map((row, rIdx) => (
                                          <tr key={`${item.id}-chart-r-${rIdx}`}>
                                            {item.chartTable!.headers.map(
                                              (_, cIdx) => (
                                                <td
                                                  key={`${item.id}-chart-r-${rIdx}-c-${cIdx}`}
                                                  className="px-4 py-2 text-[#16181A]"
                                                >
                                                  {row[cIdx] ?? ""}
                                                </td>
                                              )
                                            )}
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                            </figure>

                            {item.flagNote && (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-[0.8125rem] text-[#991B1B]">
                                <span className="font-medium">{item.flagNote}</span>
                                {allowEdit && (
                                  <Link
                                    href={`${ROUTES.documentReview(course.id, doc.id)}?item=${encodeURIComponent(item.id)}`}
                                    className="inline-flex shrink-0 items-center gap-1 font-bold underline underline-offset-4"
                                  >
                                    <span>Resolve in Review</span>
                                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                                  </Link>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      }

                      case "clean_figure":
                        return (
                          <figure
                            key={block.id}
                            className="mt-4 rounded-[12px] border border-[#E4E2DC] bg-[#FAF9F5] p-4"
                          >
                            <figcaption
                              className={cn(
                                "text-pretty",
                                bodySizeClass,
                                highContrast ? "text-[#000000]" : "text-[#16181A]"
                              )}
                            >
                              <span className="mb-1 block font-mono text-[0.75rem] font-bold uppercase tracking-[0.04em] text-[#0A5C44]">
                                Figure description
                              </span>
                              {block.altText}
                            </figcaption>
                          </figure>
                        );

                      case "image_only_item": {
                        const item = block.item;
                        const ocrBlocks = item.ocrTextBlocks ?? [];
                        return (
                          <div key={block.id} className="mt-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 rounded-[7px] border border-[#E4E2DC] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                                <ImageIcon aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                                <span aria-hidden="true">Scanned page</span>
                              </span>
                              {!isPublicShowcase && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenFlagModal(item)}
                                  className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#991B1B]/50 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                                >
                                  <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                                  <span>
                                    Flag Element
                                    <span className="sr-only">
                                      {"\u00a0"}
                                      on Slide {slide.slideNumber}
                                    </span>
                                  </span>
                                </button>
                              )}
                            </div>

                            {ocrBlocks.length > 0 ? (
                              <div className="space-y-2.5 rounded-[12px] border border-[#E4E2DC] bg-[#FAF9F5] p-4">
                                {groupOcrBlocks(ocrBlocks).map((group) => {
                                  if (group.type === "list") {
                                    return (
                                      <ul
                                        key={`${item.id}-ocr-list-${group.items[0].index}`}
                                        role="list"
                                        className={cn(
                                          "reader-list",
                                          bodySizeClass,
                                          highContrast
                                            ? "text-[#000000]"
                                            : "text-[#16181A]"
                                        )}
                                      >
                                        {group.items.map(({ block: li, index }) => (
                                          <li key={`${item.id}-ocr-${index}`}>
                                            {li.text}
                                          </li>
                                        ))}
                                      </ul>
                                    );
                                  }
                                  const { block: ocr, index: oIdx } = group;
                                  if (ocr.type === "formula") {
                                    const mml = compiledMathMap.get(
                                      `${item.id}-ocr-${oIdx}`
                                    );
                                    return (
                                      <div
                                        key={`${item.id}-ocr-${oIdx}`}
                                        className="overflow-x-auto rounded-[10px] border border-[#E4E2DC] bg-white p-3 text-center"
                                      >
                                        {mml ? (
                                          <div
                                            className={cn("mx-auto w-max", mathSizeClass)}
                                            dangerouslySetInnerHTML={{ __html: mml }}
                                          />
                                        ) : (
                                          <code className="font-mono text-[0.875rem]">
                                            {ocr.text}
                                          </code>
                                        )}
                                      </div>
                                    );
                                  }
                                  if (ocr.type === "heading") {
                                    return (
                                      <h3
                                        key={`${item.id}-ocr-${oIdx}`}
                                        className="text-[1rem] font-bold text-[#16181A]"
                                      >
                                        {ocr.text}
                                      </h3>
                                    );
                                  }
                                  return (
                                    <p
                                      key={`${item.id}-ocr-${oIdx}`}
                                      className={cn(
                                        "text-pretty",
                                        bodySizeClass,
                                        highContrast
                                          ? "text-[#000000]"
                                          : "text-[#16181A]"
                                      )}
                                    >
                                      {ocr.text}
                                    </p>
                                  );
                                })}
                              </div>
                            ) : null}

                            <figure className="overflow-hidden rounded-[12px] border border-[#E4E2DC] bg-[#FAF9F5]">
                              {item.cropImageBase64 && (
                                <div className="flex justify-center border-b border-[#E4E2DC] bg-white p-4">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={item.cropImageBase64}
                                    alt={`Figure on slide ${slide.slideNumber}`}
                                    className="max-h-[18rem] w-auto max-w-full rounded-[6px] object-contain"
                                  />
                                </div>
                              )}
                              <figcaption
                                className={cn(
                                  "p-4 text-pretty",
                                  bodySizeClass,
                                  highContrast ? "text-[#000000]" : "text-[#16181A]"
                                )}
                              >
                                <span className="mb-1 block font-mono text-[0.75rem] font-bold uppercase tracking-[0.04em] text-[#0B5D6B]">
                                  Slide image description
                                </span>
                                {describeItem(item)}
                              </figcaption>
                            </figure>

                            {item.flagNote && (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-[0.8125rem] text-[#991B1B]">
                                <span className="font-medium">{item.flagNote}</span>
                                {allowEdit && (
                                  <Link
                                    href={`${ROUTES.documentReview(course.id, doc.id)}?item=${encodeURIComponent(item.id)}`}
                                    className="inline-flex shrink-0 items-center gap-1 font-bold underline underline-offset-4"
                                  >
                                    <span>Resolve in Review</span>
                                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                                  </Link>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      }
                    }
                  };

                  return (
                    <section
                      key={slide.sectionId}
                      id={slide.sectionId}
                      aria-labelledby={slide.headingId}
                      data-eq-enter={sIdx < 6 ? "" : undefined}
                      className={cn(
                        "scroll-mt-24 rounded-[16px] p-5 lg:p-6",
                        cardSurfaceClass
                      )}
                    >
                      <h2
                        id={slide.headingId}
                        tabIndex={-1}
                        className="text-balance text-[1.25rem] font-bold leading-[1.3] tracking-[-0.015em] focus:outline-none focus-visible:outline-[3px]"
                      >
                        <span className="sr-only">Slide {slide.slideNumber}: </span>
                        {slide.title}
                      </h2>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span aria-hidden="true" className="rounded-[7px] bg-[#16181A] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-white">
                            Slide {slide.slideNumber}
                          </span>
                          {slide.isCleanSlide && (
                            <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
                              <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                              <span aria-hidden="true">Accessible Slide</span>
                            </span>
                          )}
                          {slide.hasTable && (
                            <span className="inline-flex items-center gap-1 rounded-[7px] border border-[#E4E2DC] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                              <Table2 aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                              <span aria-hidden="true">Table</span>
                            </span>
                          )}
                          {slide.hasFlagged && (
                            <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2 py-0.5 text-[0.75rem] font-semibold text-[#991B1B]">
                              <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                              <span aria-hidden="true">Flagged</span>
                              <span className="sr-only">Flagged by a student for review.</span>
                            </span>
                          )}
                        </div>

                        {slide.titleItem && !isPublicShowcase && (
                          <button
                            type="button"
                            onClick={() => handleOpenFlagModal(slide.titleItem!)}
                            className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#991B1B]/50 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                          >
                            <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>
                              Flag Slide Heading
                              <span className="sr-only">
                                {"\u00a0"}
                                on Slide {slide.slideNumber}
                              </span>
                            </span>
                          </button>
                        )}
                      </div>

                      {slide.blocks.length > 0 ? (
                        slide.blocks.map((block) => renderSlideBlock(block))
                      ) : (
                        <p
                          className={cn(
                            "mt-2 text-pretty text-[0.875rem]",
                            highContrast ? "text-[#000000]" : "text-[#5C646D]"
                          )}
                        >
                          Heading-only or divider slide with clean reading order.
                        </p>
                      )}

                      {slide.titleItem?.flagNote && (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-[0.8125rem] text-[#991B1B]">
                          <span className="font-medium">
                            {slide.titleItem.flagNote}
                          </span>
                          {allowEdit && (
                            <Link
                              href={`${ROUTES.documentReview(course.id, doc.id)}?item=${encodeURIComponent(slide.titleItem.id)}`}
                              className="inline-flex shrink-0 items-center gap-1 font-bold underline underline-offset-4"
                            >
                              <span>Resolve in Review</span>
                              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </div>
                      )}

                      {slide.speakerNotes && (
                        <details className="mt-4 rounded-[10px] border border-[#E4E2DC] bg-[#FAF9F5] px-3.5 py-2.5 text-[0.8125rem]">
                          <summary className="cursor-pointer font-semibold text-[#0B5D6B]">
                            Speaker Notes (Slide {slide.slideNumber})
                          </summary>
                          <p className="mt-1.5 whitespace-pre-line text-[#16181A]">
                            {slide.speakerNotes}
                          </p>
                        </details>
                      )}
                    </section>
                  );
                })
              ) : (
                <>
                  {items.map((item, idx) => {
                    const isFormula = isFormulaIssue(item.issueType);
                    const renderedMathMl = isFormula
                      ? compiledMathMap.get(item.id)
                      : null;
                    const isCopied = copiedItemId === item.id;

                    return (
                      <section
                        key={item.id}
                        id={`reader-item-${item.id}`}
                        aria-labelledby={`reader-heading-${item.id}`}
                        data-eq-enter={idx < 6 ? "" : undefined}
                        className={cn(
                          "scroll-mt-24 rounded-[16px] p-5 lg:p-6",
                          cardSurfaceClass
                        )}
                      >
                        {/* Semantic H2 Heading for Screen Reader Outline */}
                        <h2
                          id={`reader-heading-${item.id}`}
                          tabIndex={-1}
                          className="text-balance text-[1.25rem] font-bold leading-[1.3] tracking-[-0.015em] focus:outline-none focus-visible:outline-[3px]"
                        >
                          <span className="sr-only">Slide {item.slideNumber}: </span>
                          {item.slideTitle}
                        </h2>

                        {/* Slide Meta & Student Actions Row, after the heading so it is read as part of this slide */}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span aria-hidden="true" className="rounded-[7px] bg-[#16181A] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-white">
                              Slide {item.slideNumber}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-[7px] border border-[#E4E2DC] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#5C646D]">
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
                              ) : item.issueType === "chart_image" ||
                                item.chartTable ? (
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
                              <span aria-hidden="true">{getItemKindLabel(item.issueType)}</span>
                            </span>

                            {item.status === "verified" ? (
                              <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
                                <CheckCircle2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                                <span aria-hidden="true">Verified</span>
                              </span>
                            ) : item.status === "flagged_by_student" ? (
                              <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2 py-0.5 text-[0.75rem] font-semibold text-[#991B1B]">
                                <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                                <span aria-hidden="true">Flagged</span>
                                <span className="sr-only">Flagged by a student for review.</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF3C7] px-2 py-0.5 text-[0.75rem] font-semibold text-[#92400E]">
                                <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                                <span aria-hidden="true">Draft</span>
                              </span>
                            )}
                          </div>

                          {/* Accessible Action Buttons (Disambiguated per Slide for WCAG 4.1.2 & 2.5.3) */}
                          <div className="flex flex-wrap items-center gap-2">
                            {isFormula && (
                              <button
                                type="button"
                                onClick={() => void handleCopyLatex(item)}
                                className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                              >
                                {isCopied ? (
                                  <>
                                    <Check
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5 text-[#0A5C44]"
                                    />
                                    <span className="text-[#0A5C44]">
                                      Copied LaTeX
                                      <span className="sr-only">
                                        {"\u00a0"}
                                        for Slide {item.slideNumber}
                                      </span>
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Copy
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5 text-[#5C646D]"
                                    />
                                    <span>
                                      Copy LaTeX
                                      <span className="sr-only">
                                        {"\u00a0"}
                                        for Slide {item.slideNumber}
                                      </span>
                                    </span>
                                  </>
                                )}
                              </button>
                            )}

                            {!isPublicShowcase && (
                              <button
                                type="button"
                                onClick={() => handleOpenFlagModal(item)}
                                className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#991B1B]/50 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                              >
                                <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                                <span>
                                  Flag Element
                                  <span className="sr-only">
                                    {"\u00a0"}
                                    on Slide {item.slideNumber}
                                  </span>
                                </span>
                              </button>
                            )}
                          </div>
                        </div>

                        {item.contextCaption &&
                          item.contextCaption.trim().toLowerCase() !==
                            item.slideTitle.trim().toLowerCase() && (
                            <p
                              className={cn(
                                "mt-2 text-pretty",
                                bodySizeClass,
                                highContrast ? "text-[#000000]" : "text-[#5C646D]"
                              )}
                            >
                              {item.contextCaption}
                            </p>
                          )}

                        {/* Native MathML Block OR Semantic <figure> / <figcaption> Block (SSOT 11.3) */}
                        {isFormula ? (
                          <figure
                            className="equadoc-math-block mt-4 space-y-2.5"
                            id={`eq-slide-${item.slideNumber}-${item.id}`}
                            aria-labelledby={`reader-heading-${item.id}`}
                          >
                            <div
                              className={cn(
                                "overflow-x-auto rounded-[12px] border px-4 py-5 sm:px-6",
                                highContrast
                                  ? "border-2 border-[#16181A] bg-white"
                                  : "border-[#E4E2DC] bg-[#FAF9F5]"
                              )}
                            >
                              {renderedMathMl ? (
                                <div
                                  className={cn("mx-auto w-max", mathSizeClass)}
                                  dangerouslySetInnerHTML={{
                                    __html: renderedMathMl,
                                  }}
                                />
                              ) : (
                                <code className="font-mono text-[0.875rem]">
                                  {describeItem(item)}
                                </code>
                              )}
                            </div>

                            {/* NVDA + MathCAT Spoken Readout & Indonesian Structure Fallback (SSOT R-02) */}
                            <div
                              className={cn(
                                "rounded-[10px] border px-3.5 py-2.5",
                                highContrast
                                  ? "border-2 border-[#16181A] bg-white"
                                  : "border-[#ECEAE4] bg-[#FAF9F5]"
                              )}
                            >
                              <div aria-hidden="true" className="flex items-center gap-1.5 text-[0.75rem] font-bold uppercase tracking-[0.04em] text-[#5C646D]">
                                <Volume2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#0B5D6B]"
                                />
                                <span>Spoken Readout Preview (Screen Reader)</span>
                              </div>
                              <p aria-hidden="true" className="mt-1 text-pretty font-mono text-[0.75rem] leading-[1.5] text-[#16181A]">
                                &ldquo;{buildMathCatSpeechPreview(item.latexOrText)}
                                &rdquo;
                              </p>
                              <p
                                className={cn(
                                  "mt-1.5 border-t pt-1.5 text-[0.75rem]",
                                  highContrast
                                    ? "border-[#16181A] text-[#000000]"
                                    : "border-[#ECEAE4] text-[#5C646D]"
                                )}
                              >
                                <span className="font-semibold text-[#16181A]">
                                  Structure:{" "}
                                </span>
                                <span>{summarizeFormulaStructure(item.latexOrText)}</span>
                              </p>
                            </div>
                          </figure>
                        ) : item.issueType === "missing_title" ? (
                          <div className="mt-4 rounded-[12px] border border-[#E4E2DC] bg-[#FAF9F5] px-4 py-3.5">
                            <div aria-hidden="true" className="font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                              SLIDE HEADING
                            </div>
                            <p className={cn("mt-1 font-semibold", bodySizeClass)}>
                              {item.latexOrText}
                            </p>
                          </div>
                        ) : (
                          <figure className="mt-4 overflow-hidden rounded-[12px] border border-[#E4E2DC] bg-[#FAF9F5]">
                            {(item.cropImageBase64 || isPublicShowcase) && (
                            <div className="flex justify-center border-b border-[#E4E2DC] bg-white p-4">
                              {item.cropImageBase64 ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={item.cropImageBase64}
                                  alt={`Figure on slide ${item.slideNumber}`}
                                  className="max-h-[18rem] w-auto max-w-full rounded-[6px] object-contain"
                                />
                              ) : (
                                <ReaderFigureSvg courseId={course.id} label={`Figure on slide ${item.slideNumber}`} />
                              )}
                            </div>
                            )}
                            <figcaption
                              className={cn(
                                "p-4 text-pretty",
                                bodySizeClass,
                                highContrast ? "text-[#000000]" : "text-[#16181A]"
                              )}
                            >
                              <span className="mb-1 block font-mono text-[0.75rem] font-bold uppercase tracking-[0.04em] text-[#0B5D6B]">
                                Figure description
                              </span>
                              {describeItem(item)}
                            </figcaption>

                            {item.chartTable &&
                              item.chartTable.headers.length > 0 &&
                              item.chartTable.rows.length > 0 && (
                                <div
                                  tabIndex={0}
                                  role="region"
                                  aria-label={`Data table for Slide ${item.slideNumber}: ${item.chartTable.caption}`}
                                  className={cn(
                                    "overflow-x-auto border-t bg-white",
                                    highContrast
                                      ? "border-t-2 border-[#16181A]"
                                      : "border-[#E4E2DC]"
                                  )}
                                >
                                  <table className="equadoc-data-table w-full border-collapse text-left text-[0.875rem]">
                                    <caption className="border-b border-[#ECEAE4] bg-[#FAF9F5] px-4 py-2.5 text-left text-[0.75rem] font-bold text-[#16181A]">
                                      {item.chartTable.caption}
                                    </caption>
                                    <thead className="border-b border-[#E4E2DC] bg-[#FAF9F5] font-semibold text-[#16181A]">
                                      <tr>
                                        {item.chartTable.headers.map((header, hIdx) => (
                                          <th
                                            key={`${item.id}-chart-h-${hIdx}`}
                                            scope="col"
                                            className="px-4 py-2.5"
                                          >
                                            {header}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#ECEAE4]">
                                      {item.chartTable.rows.map((row, rIdx) => (
                                        <tr key={`${item.id}-chart-r-${rIdx}`}>
                                          {item.chartTable!.headers.map((_, cIdx) => (
                                            <td
                                              key={`${item.id}-chart-r-${rIdx}-c-${cIdx}`}
                                              className="px-4 py-2 text-[#16181A]"
                                            >
                                              {row[cIdx] ?? ""}
                                            </td>
                                          ))}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                          </figure>
                        )}

                        {isFormula && (
                          <div className="mt-2.5">
                            <WalkthroughSteps
                              walkthrough={item.walkthrough}
                              slideNumber={item.slideNumber}
                            />
                          </div>
                        )}

                        {/* Active Student Flag Callout */}
                        {item.flagNote && (
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-[0.8125rem] text-[#991B1B]">
                            <span className="font-medium">{item.flagNote}</span>
                            {allowEdit && (
                              <Link
                                href={`${ROUTES.documentReview(course.id, doc.id)}?item=${encodeURIComponent(item.id)}`}
                                className="inline-flex shrink-0 items-center gap-1 font-bold underline underline-offset-4"
                              >
                                <span>Resolve in Review</span>
                                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                              </Link>
                            )}
                          </div>
                        )}
                      </section>
                    );
                  })}

                  {/* 2B. Native Extracted Tables from Slide AST (<a:tbl>) */}
                  {tableBlocks.map((tbl) => (
                    <section
                      key={tbl.elementId}
                      id={`slide-table-${tbl.elementId}`}
                      aria-labelledby={`table-heading-${tbl.elementId}`}
                      className={cn(
                        "scroll-mt-24 rounded-[16px] p-5 lg:p-6",
                        cardSurfaceClass
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span aria-hidden="true" className="rounded-[7px] bg-[#16181A] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-white">
                          Slide {tbl.slideIndex}
                        </span>
                        <span aria-hidden="true" className="rounded-[7px] bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-[#0A5C44]">
                          Table
                        </span>
                      </div>
                      <h2
                        id={`table-heading-${tbl.elementId}`}
                        tabIndex={-1}
                        className="mt-3 text-balance text-[1.25rem] font-bold leading-[1.3] tracking-[-0.015em] focus:outline-none focus-visible:outline-[3px]"
                      >
                        <span className="sr-only">Slide {tbl.slideIndex}: </span>
                        {tbl.slideTitle}
                      </h2>
                      <div
                        tabIndex={0}
                        role="region"
                        aria-labelledby={`table-heading-${tbl.elementId}`}
                        className="mt-4 overflow-x-auto rounded-[12px] border border-[#E4E2DC]"
                      >
                        <table className="equadoc-data-table w-full border-collapse text-left text-[0.875rem]">
                          <caption className="sr-only">
                            {`Structured data table from Slide ${tbl.slideIndex}: ${tbl.slideTitle}`}
                          </caption>
                          <thead className="border-b border-[#E4E2DC] bg-[#FAF9F5] font-semibold text-[#16181A]">
                            <tr>
                              {tbl.headers.map((header, idx) => (
                                <th
                                  key={`${tbl.elementId}-h-${idx}`}
                                  scope="col"
                                  className="px-4 py-3"
                                >
                                  {header}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ECEAE4]">
                            {tbl.rows.map((row, rIdx) => (
                              <tr key={`${tbl.elementId}-r-${rIdx}`}>
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={`${tbl.elementId}-r-${rIdx}-c-${cIdx}`}
                                    className="px-4 py-2.5 text-[#16181A]"
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  ))}
                </>
              )}

              {/* 3. Reader Bottom Navigation Footer */}
              <footer className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#E4E2DC] bg-white px-5 py-4">
                <Link
                  href={ROUTES.courseDetail(course.id)}
                  className="inline-flex min-h-[2.375rem] items-center gap-1.5 text-[0.8125rem] font-semibold text-[#0B5D6B] underline-offset-4 hover:underline"
                >
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                  <span>Back to {course.courseCode} Lecture Decks</span>
                </Link>

                <Link
                  href={ROUTES.documentOverview(course.id, doc.id)}
                  className="inline-flex min-h-[2.375rem] items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-[#FAF9F5] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                >
                  <span>Document Overview</span>
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </footer>
            </article>
          </div>
        </main>

      {/* Native <dialog> Modal: Student Flag Element (modern-web-guidance: dialog & forms) */}
      <dialog
        ref={flagDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="flag-dialog-title"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[18px] border border-[#E4E2DC] bg-white p-0 text-[#16181A] shadow-[0_24px_60px_-16px_rgba(22,24,26,0.22)]"
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="flag-dialog-title"
                className="text-[1.125rem] font-bold tracking-[-0.02em] text-[#16181A]"
              >
                Flag Accessibility Issue
              </h2>
              {flagTarget && (
                <p className="mt-1 font-mono text-[0.75rem] text-[#5C646D]">
                  Slide {flagTarget.slideNumber}: {flagTarget.slideTitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleCloseFlagModal}
              aria-label="Close flag dialog"
              className="flex min-h-[2.25rem] min-w-[2.25rem] shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A]"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleFlagSubmit} className="mt-5 space-y-4" noValidate>
            <fieldset className="space-y-2">
              <legend className="text-[0.8125rem] font-bold text-[#16181A]">
                What needs to be fixed?
              </legend>

              {REPORT_CATEGORIES.map((option) => {
                const radioId = `flag-cat-${option.value}`;
                const checked = flagCategory === option.value;
                return (
                  <div
                    key={option.value}
                    className={cn(
                      "flex items-start gap-2.5 rounded-[10px] border px-3 py-2.5 transition-colors",
                      checked
                        ? "border-[#0B5D6B] bg-[#E6F2F4]/45"
                        : "border-[#E4E2DC] bg-white"
                    )}
                  >
                    <input
                      id={radioId}
                      type="radio"
                      name="flagCategory"
                      value={option.value}
                      checked={checked}
                      onChange={() => setFlagCategory(option.value)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#0B5D6B]"
                    />
                    <label htmlFor={radioId} className="cursor-pointer">
                      <span className="block text-[0.8125rem] font-bold text-[#16181A]">
                        {option.label}
                      </span>
                      <span className="block text-[0.75rem] text-[#5C646D]">
                        {option.hint}
                      </span>
                    </label>
                  </div>
                );
              })}
            </fieldset>

            <div>
              <label
                htmlFor="flag-note-input"
                className="block text-[0.8125rem] font-bold text-[#16181A]"
              >
                Brief Note for Teaching Assistants{" "}
                <span aria-hidden="true" className="text-[#991B1B]">
                  *
                </span>
              </label>
              <textarea
                ref={flagNoteRef}
                id="flag-note-input"
                name="note"
                rows={3}
                required
                minLength={3}
                value={flagNote}
                onChange={(e) => {
                  setFlagNote(e.target.value);
                  if (flagError) setFlagError(null);
                }}
                placeholder="e.g., Specify whether the upper bound is x = 2 or x = 3."
                aria-invalid={Boolean(flagError)}
                aria-describedby={flagError ? "flag-note-error" : undefined}
                className={cn(
                  "mt-1.5 w-full rounded-[10px] border bg-white px-3 py-2.5 text-[1rem] text-[#16181A] placeholder:text-[#5C646D] focus:border-[#0B5D6B] sm:text-[0.875rem]",
                  flagError ? "border-[#DC2626]" : "border-[#8A8882]"
                )}
              />
              {flagError && (
                <p
                  id="flag-note-error"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-[0.75rem] font-semibold text-[#991B1B]"
                >
                  <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span>{flagError}</span>
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleCloseFlagModal}
                className="inline-flex min-h-[2.5rem] cursor-pointer items-center rounded-[9px] border border-[#D4D1C9] bg-white px-4 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:bg-[#F7F5F0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingFlag}
                className="inline-flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-4 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853] disabled:cursor-wait disabled:opacity-60"
              >
                <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{isSubmittingFlag ? "Submitting..." : "Submit Flag"}</span>
              </button>
            </div>
          </form>
        </div>
      </dialog>

      {/* Native <dialog> Upload Lecture Deck Modal */}
      <UploadDeckModal
        open={isUploadOpen}
        courseId={course.id}
        courseCode={course.courseCode}
        uploaderName={session.user.full_name}
        workspaceMode={course.workspaceMode}
        onClose={() => setIsUploadOpen(false)}
      />
    </div>
  );
}
