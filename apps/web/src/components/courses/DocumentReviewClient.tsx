"use client";

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Flag,
  Heading2,
  Image as ImageIcon,
  Keyboard,
  Lock,
  Menu,
  RotateCcw,
  Send,
  ShieldCheck,
  Sigma,
  Volume2,
} from "lucide-react";
import { UploadDeckModal } from "@/components/courses/UploadDeckModal";
import { useWorkspaceShell } from "@/components/courses/WorkspaceLayoutShell";
import {
  useWorkspaceEntrance,
  useWorkspaceReducedMotion,
} from "@/components/ui/workspace-motion";
import { WorkspaceGuideButton } from "@/components/ui/workspace-guide";
import {
  DEMO_ACCOUNTS,
  buildSessionFromAccount,
  getDemoSessionSnapshot,
  saveDemoSession,
  subscribeDemoSession,
  type DemoAccount,
  type DemoSession,
} from "@/lib/demo-auth";
import { useReviewHotkeys } from "@/lib/hotkeys";
import {
  canCreateOrUpload,
  getFlagsByCourseId,
  type CourseCardItem,
  type CourseDocumentItem,
  type DocumentInspectionItem,
} from "@/lib/mock-data";
import {
  publishDocumentInStore,
  recordUploadedDocumentInStore,
  selectCourseById,
  selectDocumentById,
  selectFlagsByCourseId,
  selectInspectionItems,
  updateInspectionItemInStore,
  useWorkspaceStore,
} from "@/lib/demo-store";
import { ROUTES } from "@/lib/routes";
import { compileLatexToMathML } from "@/lib/temml";
import { cn } from "@/lib/utils";
import {
  isFormulaIssue,
  type CourseRole,
  type IssueType,
} from "@/types/database";

type QueueTab = "all" | "action" | "verified";

export interface DocumentReviewClientProps {
  course: CourseCardItem;
  document: CourseDocumentItem;
  initialItems: readonly DocumentInspectionItem[];
  initialItemId?: string;
}

const DEFAULT_SESSION: DemoSession = buildSessionFromAccount(DEMO_ACCOUNTS[0]);

const LATEX_SNIPPETS: readonly { label: string; snippet: string }[] = [
  { label: "Integral", snippet: String.raw`\int_{a}^{b} ` },
  { label: "Fraction", snippet: String.raw`\frac{a}{b}` },
  { label: "Square Root", snippet: String.raw`\sqrt{x}` },
  { label: "Sum", snippet: String.raw`\sum_{i=1}^{n} ` },
  { label: "XOR", snippet: String.raw`\oplus ` },
] as const;

function getIssueTypeLabel(issueType: IssueType): string {
  switch (issueType) {
    case "formula_omml":
      return "OMML Equation";
    case "formula_bitmap":
      return "Bitmap Formula";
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
      return "OpenXML <m:oMath>";
    case "vision_llm_draft":
      return "Vision Draft";
    case "heuristic_candidate":
      return "Heuristic Candidate";
    case "manual_author":
      return "Author / TA";
  }
}

/**
 * Generates a readable spoken English preview approximating NVDA + MathCAT
 * speech output so sighted TAs can audit how a blind student hears the formula.
 */
function buildMathCatSpeechPreview(latex: string): string {
  const cleaned = latex
    .replace(/\\iint_\{([^}]+)\}/g, "double integral over $1 of ")
    .replace(/\\int_\{([^}]+)\}\^\{([^}]+)\}/g, "integral from $1 to $2 of ")
    .replace(/\\sum_\{([^}]+)\}\^\{([^}]+)\}/g, "sum from $1 to $2 of ")
    .replace(/\\lim_\{([^}]+)\}/g, "limit as $1 of ")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "$1 over $2")
    .replace(/\\sqrt\{([^}]+)\}/g, "square root of $1, end root")
    .replace(/\\to/g, " approaches ")
    .replace(/\\infty/g, "infinity")
    .replace(/\\pi/g, "pi")
    .replace(/\\theta/g, "theta")
    .replace(/\\alpha/g, "alpha")
    .replace(/\\beta/g, "beta")
    .replace(/\\Delta/g, "delta ")
    .replace(/\\oplus/g, " XOR ")
    .replace(/\\bullet/g, " times ")
    .replace(/\\cos/g, " cosine ")
    .replace(/\\sin/g, " sine ")
    .replace(/\\left|\\right|\\bigl|\\bigr|\\quad|\\,|\\;/g, " ")
    .replace(/\^2/g, " squared")
    .replace(/\^\{([^}]+)\}/g, " to the power of $1")
    .replace(/_\{([^}]+)\}/g, " sub $1")
    .replace(/[{}]/g, "")
    .replace(/=/g, " equals ")
    .replace(/\+/g, " plus ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || "Empty expression";
}

function SlideDiagramSpecimen({
  courseId,
  item,
}: {
  courseId: string;
  item: DocumentInspectionItem;
}) {
  if (courseId === "crypto-sec") {
    return (
      <svg
        role="img"
        aria-label={`Source slide figure schematic for Slide ${item.slideNumber}: ${item.slideTitle}`}
        viewBox="0 0 360 156"
        className="h-auto w-full max-w-[24rem]"
      >
        <rect x="8" y="8" width="344" height="140" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
        <rect x="28" y="26" width="112" height="32" rx="6" fill="#E6F2F4" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="84" y="46" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0B5D6B">
          Left Half (L_i-1)
        </text>
        <rect x="220" y="26" width="112" height="32" rx="6" fill="#E6F2F4" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="276" y="46" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0B5D6B">
          Right Half (R_i-1)
        </text>
        <rect x="136" y="76" width="88" height="30" rx="6" fill="#FFFFFF" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="180" y="95" textAnchor="middle" fontSize="11" fontWeight="700" fill="#16181A">
          F(R, K_i)
        </text>
        <circle cx="84" cy="91" r="11" fill="#FFFFFF" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="84" y="95" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0B5D6B">
          ⊕
        </text>
        <line x1="84" y1="58" x2="84" y2="80" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="276" y1="58" x2="276" y2="91" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="276" y1="91" x2="224" y2="91" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="136" y1="91" x2="95" y2="91" stroke="#5C646D" strokeWidth="1.5" />
        <line x1="84" y1="102" x2="84" y2="128" stroke="#0B5D6B" strokeWidth="1.5" />
        <line x1="276" y1="91" x2="276" y2="128" stroke="#5C646D" strokeWidth="1.5" strokeDasharray="4 3" />
        <text x="180" y="137" textAnchor="middle" fontSize="10" fill="#5C646D">
          Slide {item.slideNumber} Extracted Block Schematic
        </text>
      </svg>
    );
  }

  if (courseId === "iot-arduino") {
    return (
      <svg
        role="img"
        aria-label={`Source slide circuit diagram for Slide ${item.slideNumber}: ${item.slideTitle}`}
        viewBox="0 0 360 156"
        className="h-auto w-full max-w-[24rem]"
      >
        <rect x="8" y="8" width="344" height="140" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
        <rect x="44" y="30" width="128" height="84" rx="8" fill="#E6F2F4" stroke="#0B5D6B" strokeWidth="1.5" />
        <text x="108" y="64" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0B5D6B">
          ATmega328P
        </text>
        <text x="108" y="82" textAnchor="middle" fontSize="10" fill="#5C646D">
          D9 (Trig) • D10 (Echo)
        </text>
        <rect x="232" y="42" width="84" height="60" rx="8" fill="#FFFFFF" stroke="#16181A" strokeWidth="1.5" />
        <text x="274" y="70" textAnchor="middle" fontSize="11" fontWeight="700" fill="#16181A">
          Sensor
        </text>
        <text x="274" y="86" textAnchor="middle" fontSize="10" fill="#5C646D">
          5V / GND
        </text>
        <line x1="172" y1="58" x2="232" y2="58" stroke="#0B5D6B" strokeWidth="2" />
        <line x1="172" y1="84" x2="232" y2="84" stroke="#5C646D" strokeWidth="2" />
        <text x="180" y="136" textAnchor="middle" fontSize="10" fill="#5C646D">
          Slide {item.slideNumber} Extracted Hardware Wiring Crop
        </text>
      </svg>
    );
  }

  return (
    <svg
      role="img"
      aria-label={`Source slide mathematical figure for Slide ${item.slideNumber}: ${item.slideTitle}`}
      viewBox="0 0 360 156"
      className="h-auto w-full max-w-[24rem]"
    >
      <rect x="8" y="8" width="344" height="140" rx="10" fill="#FAF9F5" stroke="#E4E2DC" />
      <line x1="56" y1="122" x2="316" y2="122" stroke="#5C646D" strokeWidth="1.5" />
      <line x1="68" y1="24" x2="68" y2="132" stroke="#5C646D" strokeWidth="1.5" />
      <path
        d="M 68 122 L 152 44 Q 214 58 268 122 Z"
        fill="#E6F2F4"
        stroke="#0B5D6B"
        strokeWidth="2"
      />
      <line x1="68" y1="122" x2="176" y2="24" stroke="#0B5D6B" strokeWidth="1.75" strokeDasharray="4 3" />
      <circle cx="152" cy="44" r="4" fill="#0B5D6B" />
      <text x="164" y="42" fontSize="10" fontWeight="700" fill="#0B5D6B">
        (1, 3)
      </text>
      <text x="294" y="136" fontSize="10" fill="#5C646D">
        x-axis
      </text>
      <text x="38" y="34" fontSize="10" fill="#5C646D">
        y
      </text>
    </svg>
  );
}

export function DocumentReviewClient({
  course: initialCourse,
  document: initialDoc,
  initialItems,
  initialItemId,
}: DocumentReviewClientProps) {
  const router = useRouter();
  const mainRef = useRef<HTMLElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const shouldReduceMotion = useWorkspaceReducedMotion();

  useWorkspaceEntrance(mainRef);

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

  const workspaceState = useWorkspaceStore();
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
      selectFlagsByCourseId(
        workspaceState,
        course.id,
        getFlagsByCourseId(course.id)
      ).filter((f) => f.status === "open").length,
    [workspaceState, course.id]
  );

  const [draftById, setDraftById] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const item of initialItems) {
      initial[item.id] = item.latexOrText;
    }
    return initial;
  });

  const [queueTab, setQueueTab] = useState<QueueTab>("all");
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialItemId && initialItems.some((item) => item.id === initialItemId)) {
      return initialItemId;
    }
    const firstPending = initialItems.find((item) => item.status !== "verified");
    return firstPending?.id ?? initialItems[0]?.id ?? "";
  });

  const [hotkeysEnabled, setHotkeysEnabled] = useState(true);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "success" | "locked" | "info";
    text: string;
  } | null>(null);

  const allowEdit = canCreateOrUpload(session.role);
  const isStudent = session.role === "student";

  const filteredItems = useMemo(() => {
    if (queueTab === "action") {
      return items.filter((item) => item.status !== "verified");
    }
    if (queueTab === "verified") {
      return items.filter((item) => item.status === "verified");
    }
    return items;
  }, [items, queueTab]);

  const activeItem = useMemo(() => {
    const exact = items.find((item) => item.id === selectedId);
    if (exact) return exact;
    return filteredItems[0] ?? items[0] ?? null;
  }, [items, filteredItems, selectedId]);

  const currentFilteredIndex = useMemo(() => {
    if (!activeItem) return -1;
    return filteredItems.findIndex((item) => item.id === activeItem.id);
  }, [filteredItems, activeItem]);

  const counts = useMemo(() => {
    let verified = 0;
    let action = 0;
    let blockingFormulas = 0;

    for (const item of items) {
      if (item.status === "verified") verified += 1;
      else action += 1;

      if (
        isFormulaIssue(item.issueType) &&
        (item.status !== "verified" || !item.temmlCompilePassed)
      ) {
        blockingFormulas += 1;
      }
    }

    return {
      total: items.length,
      verified,
      action,
      blockingFormulas,
    };
  }, [items]);

  const isPublishLocked = counts.blockingFormulas > 0;

  const activeDraft = activeItem
    ? (draftById[activeItem.id] ?? activeItem.latexOrText)
    : "";

  const isFormula = activeItem ? isFormulaIssue(activeItem.issueType) : false;

  const sourceCompile = useMemo(() => {
    if (!activeItem || !isFormulaIssue(activeItem.issueType)) return null;
    return compileLatexToMathML(activeItem.latexOrText, {
      displayMode: true,
      annotate: true,
    });
  }, [activeItem]);

  const liveCompile = useMemo(() => {
    if (!activeItem || !isFormulaIssue(activeItem.issueType)) return null;
    return compileLatexToMathML(activeDraft, {
      displayMode: true,
      annotate: true,
    });
  }, [activeItem, activeDraft]);

  const speechPreview = useMemo(() => {
    if (!isFormula) return "";
    return buildMathCatSpeechPreview(activeDraft);
  }, [isFormula, activeDraft]);

  const wordCount = useMemo(() => {
    const trimmed = activeDraft.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [activeDraft]);

  const selectItem = useCallback((id: string) => {
    setSelectedId(id);
    setEditorError(null);
  }, []);

  const handleNextItem = useCallback(() => {
    if (filteredItems.length === 0) return;
    const nextIdx =
      currentFilteredIndex < 0
        ? 0
        : (currentFilteredIndex + 1) % filteredItems.length;
    selectItem(filteredItems[nextIdx].id);
  }, [filteredItems, currentFilteredIndex, selectItem]);

  const handlePrevItem = useCallback(() => {
    if (filteredItems.length === 0) return;
    const prevIdx =
      currentFilteredIndex <= 0
        ? filteredItems.length - 1
        : currentFilteredIndex - 1;
    selectItem(filteredItems[prevIdx].id);
  }, [filteredItems, currentFilteredIndex, selectItem]);

  const handleFocusEditor = useCallback(() => {
    editorRef.current?.focus();
  }, []);

  const handleVerifyActive = useCallback(async () => {
    if (!activeItem || isStudent || isSubmitting) return;

    const trimmed = activeDraft.trim();
    setEditorError(null);

    if (isFormulaIssue(activeItem.issueType)) {
      const localCheck = compileLatexToMathML(trimmed, {
        displayMode: true,
        annotate: true,
      });
      if (!localCheck.valid) {
        setEditorError(
          localCheck.error ??
            "Invalid LaTeX syntax. Fix the expression before verifying."
        );
        editorRef.current?.focus();
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await fetch("/api/math/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            latex: trimmed,
            displayMode: true,
            annotate: true,
          }),
        });

        const data = (await res.json()) as { valid?: boolean; error?: string };
        if (!res.ok || !data.valid) {
          setEditorError(
            data.error ?? "Server Temml validation rejected this LaTeX draft."
          );
          editorRef.current?.focus();
          return;
        }
      } catch {
        // Local deterministic Temml already succeeded (offline fallback R-03)
      } finally {
        setIsSubmitting(false);
      }
    } else if (trimmed.length < 3) {
      setEditorError(
        "Please enter a clear, descriptive alt-text or slide heading (at least 3 characters)."
      );
      editorRef.current?.focus();
      return;
    }

    const verifiedPatch = {
      latexOrText: trimmed,
      temmlCompilePassed: true,
      status: "verified" as const,
      verifiedBy: session.user.full_name,
      flagNote: undefined,
    };

    updateInspectionItemInStore({
      courseId: course.id,
      docId: doc.id,
      fallbackDoc: initialDoc,
      fallbackItems: initialItems,
      itemId: activeItem.id,
      patch: verifiedPatch,
    });

    const updatedItems = items.map((item) =>
      item.id === activeItem.id ? { ...item, ...verifiedPatch } : item
    );

    const remainingBlocking = updatedItems.filter(
      (item) =>
        isFormulaIssue(item.issueType) &&
        (item.status !== "verified" || !item.temmlCompilePassed)
    ).length;

    const nextPending = updatedItems.find(
      (item) => item.id !== activeItem.id && item.status !== "verified"
    );

    if (remainingBlocking === 0) {
      setStatusMessage({
        tone: "success",
        text: `Verified Slide ${activeItem.slideNumber}. All blocking equations are now verified — Publish HTML5 Reader is unlocked.`,
      });
    } else {
      setStatusMessage({
        tone: "info",
        text: `Verified Slide ${activeItem.slideNumber} (${remainingBlocking} blocking equation${remainingBlocking === 1 ? "" : "s"} remaining).`,
      });
    }

    if (nextPending) {
      setSelectedId(nextPending.id);
    }
  }, [
    activeItem,
    activeDraft,
    course.id,
    doc.id,
    initialDoc,
    initialItems,
    isStudent,
    isSubmitting,
    items,
    session.user.full_name,
  ]);

  useReviewHotkeys(
    {
      onApprove: () => {
        void handleVerifyActive();
      },
      onFocusEditor: handleFocusEditor,
      onNextItem: handleNextItem,
      onPrevItem: handlePrevItem,
    },
    { enabled: hotkeysEnabled && !isStudent }
  );

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void handleVerifyActive();
  };

  const handleResetDraft = () => {
    if (!activeItem) return;
    setDraftById((prev) => ({
      ...prev,
      [activeItem.id]: activeItem.latexOrText,
    }));
    setEditorError(null);
  };

  const handleMarkPending = () => {
    if (!activeItem || isStudent) return;
    updateInspectionItemInStore({
      courseId: course.id,
      docId: doc.id,
      fallbackDoc: initialDoc,
      fallbackItems: initialItems,
      itemId: activeItem.id,
      patch: { status: "pending_review", isDecorative: false, verifiedBy: undefined },
    });
    setStatusMessage({
      tone: "info",
      text: `Slide ${activeItem.slideNumber} returned to Pending Review.`,
    });
  };

  const handleMarkDecorative = () => {
    if (!activeItem || isStudent) return;
    updateInspectionItemInStore({
      courseId: course.id,
      docId: doc.id,
      fallbackDoc: initialDoc,
      fallbackItems: initialItems,
      itemId: activeItem.id,
      patch: {
        status: "verified",
        isDecorative: true,
        verifiedBy: session.user.full_name,
        flagNote: undefined,
      },
    });
    const nextPending = items.find(
      (item) => item.id !== activeItem.id && item.status !== "verified"
    );
    setStatusMessage({
      tone: "info",
      text: `Marked Slide ${activeItem.slideNumber} graphic as decorative (omitted from screen-reader output).`,
    });
    if (nextPending) {
      setSelectedId(nextPending.id);
    }
  };

  const handleRetryFormulaViaWorker = async () => {
    if (!activeItem || !isFormulaIssue(activeItem.issueType) || isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    setEditorError(null);
    try {
      const res = await fetch("/api/math/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latex: activeDraft,
          displayMode: activeItem.displayMode !== "inline",
          annotate: true,
          allowRetry: true,
          issueId: activeItem.id,
          cropImageBase64: activeItem.cropImageBase64,
          contextText: activeItem.contextCaption,
        }),
      });
      const data = (await res.json()) as {
        valid?: boolean;
        latex?: string;
        error?: string;
        retried?: boolean;
        retryNote?: string;
      };

      if (data.latex && data.latex !== activeDraft) {
        setDraftById((prev) => ({
          ...prev,
          [activeItem.id]: data.latex ?? activeDraft,
        }));
      }

      if (data.valid) {
        setStatusMessage({
          tone: "success",
          text: `FastAPI 1x self-correction fixed the LaTeX syntax${data.retryNote ? ` (${data.retryNote})` : ""}. Review the rendered MathML before verifying.`,
        });
      } else {
        setEditorError(
          data.error ??
            "1x worker retry could not fix the syntax — please edit manually."
        );
      }
    } catch {
      setEditorError("Unable to contact FastAPI /worker/retry-formula.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInsertSnippet = (snippet: string) => {
    if (!activeItem) return;
    const textarea = editorRef.current;
    if (!textarea) {
      setDraftById((prev) => ({
        ...prev,
        [activeItem.id]: `${activeDraft}${snippet}`,
      }));
      return;
    }

    const start = textarea.selectionStart ?? activeDraft.length;
    const end = textarea.selectionEnd ?? activeDraft.length;
    const nextValue =
      activeDraft.slice(0, start) + snippet + activeDraft.slice(end);
    setDraftById((prev) => ({ ...prev, [activeItem.id]: nextValue }));
    setEditorError(null);

    window.requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + snippet.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const handlePublish = async () => {
    setIsPublishing(true);
    setStatusMessage(null);

    try {
      const response = await fetch("/api/documents/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.id,
          issues: items.map((item) => ({
            id: item.id,
            issue_type: item.issueType,
            status: item.status,
            temml_compile_passed: item.temmlCompilePassed,
          })),
        }),
      });

      const data = (await response.json()) as {
        published?: boolean;
        error?: string;
      };

      if (!response.ok || !data.published) {
        setStatusMessage({
          tone: "locked",
          text:
            data.error ??
            `Publish locked (ADR-004): Verify ${counts.blockingFormulas} remaining equation${counts.blockingFormulas === 1 ? "" : "s"} individually first.`,
        });
        return;
      }

      publishDocumentInStore(course.id, doc.id, initialDoc);
      setStatusMessage({
        tone: "success",
        text: "Published to Accessible HTML5 + MathML Reader. Every verified equation is now live for screen-reader navigation.",
      });
    } catch {
      setStatusMessage({
        tone: "locked",
        text: "Network error while checking publish gate. Please try again.",
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleRoleSwitch = (account: DemoAccount) => {
    setStatusMessage(null);
    setEditorError(null);
    saveDemoSession(buildSessionFromAccount(account));
  };

  const handleOpenUploadModal = useCallback(() => setIsUploadOpen(true), []);
  const { openMobileMenu } = useWorkspaceShell({
    activeNav: "review",
    currentCourseId: course.id,
    currentDocId: doc.id,
    openFlagCount: courseOpenFlagCount,
    onOpenUpload: allowEdit ? handleOpenUploadModal : undefined,
  });

  return (
    <>
      {/* Sticky Top Header: 4-Level Breadcrumbs + Progress + WCAG 2.1.4 Hotkeys Toggle + Publish Gate */}
      <header className="sticky top-0 z-30 flex flex-col gap-2.5 border-b border-[#E4E2DC] bg-white px-4 py-2.5 sm:min-h-[4.25rem] sm:flex-row sm:items-center sm:justify-between lg:px-6">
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
                    href={ROUTES.documentOverview(course.id, doc.id)}
                    className="font-medium text-[#5C646D] underline-offset-4 hover:text-[#0B5D6B] hover:underline"
                  >
                    {doc.weekLabel}
                  </Link>
                </li>
                <li className="flex items-center">
                  <Link
                    href={ROUTES.documentReview(course.id, doc.id)}
                    aria-current="page"
                    className="font-bold text-[#16181A] underline-offset-4 hover:underline"
                  >
                    Side-by-Side Review
                  </Link>
                </li>
              </ol>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact Demo Role Switcher */}
            <div
              role="group"
              aria-label="Switch active demo role"
              className="inline-flex items-center gap-0.5 rounded-[9px] border border-[#E4E2DC] bg-[#F7F5F0] p-0.5"
            >
              {DEMO_ACCOUNTS.map((account) => {
                const isCurrent = session.role === (account.role as CourseRole);
                return (
                  <button
                    key={account.role}
                    type="button"
                    aria-pressed={isCurrent}
                    onClick={() => handleRoleSwitch(account)}
                    className={cn(
                      "min-h-[2rem] cursor-pointer rounded-[7px] px-2 py-1 text-[0.6875rem] font-semibold transition-colors",
                      isCurrent
                        ? "bg-[#0B5D6B] text-white"
                        : "text-[#5C646D] hover:text-[#16181A]"
                    )}
                  >
                    {account.roleBadge}
                  </button>
                );
              })}
            </div>

            {/* WCAG 2.1.4 Hotkeys Enable/Disable Toggle */}
            {!isStudent && (
              <button
                type="button"
                data-tour="review-hotkeys-toggle"
                aria-pressed={hotkeysEnabled}
                onClick={() => setHotkeysEnabled((prev) => !prev)}
                className={cn(
                  "inline-flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-[9px] border px-2.5 py-1.5 text-[0.75rem] font-semibold transition-colors",
                  hotkeysEnabled
                    ? "border-[#0B5D6B]/30 bg-[#E6F2F4] text-[#0B5D6B]"
                    : "border-[#D4D1C9] bg-[#FAF9F5] text-[#5C646D]"
                )}
              >
                <Keyboard aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Hotkeys: {hotkeysEnabled ? "On" : "Off"}</span>
              </button>
            )}

            {/* Real-Time ADR-004 Publish Gatekeeper CTA */}
            {isStudent ? (
              <Link
                href={ROUTES.documentRead(course.id, doc.id)}
                className="inline-flex min-h-[2.375rem] items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853]"
              >
                <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Open HTML5 Reader</span>
              </Link>
            ) : doc.status === "published" ? (
              <Link
                href={ROUTES.documentRead(course.id, doc.id)}
                className="inline-flex min-h-[2.375rem] items-center gap-1.5 rounded-[9px] bg-[#0A7A5B] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#08634A]"
              >
                <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                <span>View Published Reader</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={handlePublish}
                disabled={isPublishing}
                className={cn(
                  "inline-flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-[9px] border px-3.5 py-1.5 text-[0.8125rem] font-semibold transition-colors",
                  isPublishLocked
                    ? "border-[#D4D1C9] bg-[#FAF9F5] text-[#5C646D] hover:border-[#991B1B]/40 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                    : "border-[#0A7A5B] bg-[#0A7A5B] text-white hover:bg-[#08634A]"
                )}
              >
                {isPublishLocked ? (
                  <>
                    <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>
                      {isPublishing
                        ? "Checking..."
                        : `Publish Locked (${counts.blockingFormulas} Eq.)`}
                    </span>
                  </>
                ) : (
                  <>
                    <Send aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>
                      {isPublishing ? "Publishing..." : "Publish HTML5 Reader"}
                    </span>
                  </>
                )}
              </button>
            )}

            <WorkspaceGuideButton pageId="document-review" />
          </div>
        </header>

        {/* Compact Queue Control Strip */}
        <div
          data-tour="review-queue-strip"
          className="border-b border-[#E4E2DC] bg-[#FAF9F5] px-4 py-2.5 lg:px-6"
        >
          <div className="mx-auto flex w-full max-w-[76rem] flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            {/* Queue Filter Tabs + Progress Summary */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                role="group"
                aria-label="Filter review queue"
                className="inline-flex items-center gap-1 rounded-[9px] border border-[#E4E2DC] bg-white p-0.5"
              >
                {(
                  [
                    { id: "all" as const, label: `All (${counts.total})` },
                    {
                      id: "action" as const,
                      label: `Pending (${counts.action})`,
                    },
                    {
                      id: "verified" as const,
                      label: `Verified (${counts.verified})`,
                    },
                  ] as const
                ).map((tab) => {
                  const isActive = queueTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setQueueTab(tab.id)}
                      className={cn(
                        "relative min-h-[2rem] cursor-pointer rounded-[7px] px-2.5 py-1 text-[0.75rem] font-semibold transition-colors",
                        isActive
                          ? "text-white"
                          : "text-[#5C646D] hover:text-[#16181A]"
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="review-queue-filter-pill"
                          aria-hidden="true"
                          transition={
                            shouldReduceMotion
                              ? { duration: 0.01 }
                              : { type: "spring", stiffness: 420, damping: 34 }
                          }
                          className="pointer-events-none absolute inset-0 rounded-[7px] bg-[#0B5D6B]"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <span className="inline-flex items-center gap-1.5 font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                <span>
                  {counts.verified}/{counts.total} verified
                </span>
                <span aria-hidden="true">&bull;</span>
                <span>
                  {counts.blockingFormulas === 0
                    ? "0 blocking equations"
                    : `${counts.blockingFormulas} blocking`}
                </span>
              </span>
            </div>

            {/* Prev / Next Sequential Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevItem}
                disabled={filteredItems.length <= 1}
                className="inline-flex min-h-[2.125rem] cursor-pointer items-center gap-1 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Prev</span>
              </button>

              <span className="min-w-[5.5rem] text-center font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                {currentFilteredIndex >= 0
                  ? `${currentFilteredIndex + 1} / ${filteredItems.length}`
                  : `0 / ${filteredItems.length}`}
              </span>

              <button
                type="button"
                onClick={handleNextItem}
                disabled={filteredItems.length <= 1}
                className="inline-flex min-h-[2.125rem] cursor-pointer items-center gap-1 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>Next</span>
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Main Split-Pane Workspace */}
        <main
          ref={mainRef}
          data-eq-stage
          className="mx-auto w-full max-w-[76rem] flex-1 px-4 py-5 lg:px-6"
        >
          {/* Page H1 Heading (Semantic Target for Skip Link) */}
          <div
            data-eq-enter
            className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-end"
          >
            <div>
              <h1
                id="main-content"
                tabIndex={-1}
                className="text-balance text-[clamp(1.25rem,1.05rem+0.7vw,1.5rem)] font-bold leading-[1.2] tracking-[-0.02em] text-[#16181A] focus:outline-none focus-visible:outline-[3px]"
              >
                {doc.title}
              </h1>
              <p className="mt-1 font-mono text-[0.75rem] text-[#5C646D]">
                Side-by-Side Verification &bull; {doc.fileName} &bull;{" "}
                {hotkeysEnabled && !isStudent
                  ? "Shortcuts: Alt+Shift+A (Verify), E (Edit), N/P (Next/Prev)"
                  : "Keyboard shortcuts paused"}
              </p>
            </div>

            <Link
              href={ROUTES.documentOverview(course.id, doc.id)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[0.8125rem] font-semibold text-[#0B5D6B] underline-offset-4 hover:underline"
            >
              <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Back to Document Overview</span>
            </Link>
          </div>

          {/* Polite Live Status Banner */}
          {statusMessage && (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                "mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-[0.8125rem]",
                statusMessage.tone === "success"
                  ? "border-[#0A7A5B]/30 bg-[#ECFDF5] text-[#0A5C44]"
                  : statusMessage.tone === "locked"
                    ? "border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B]"
                    : "border-[#0B5D6B]/25 bg-[#E6F2F4] text-[#0B5D6B]"
              )}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                {statusMessage.tone === "locked" ? (
                  <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                )}
                <span>{statusMessage.text}</span>
              </span>

              {doc.status === "published" && (
                <Link
                  href={ROUTES.documentRead(course.id, doc.id)}
                  className="inline-flex items-center gap-1 font-bold text-[#0B5D6B] underline underline-offset-4 hover:text-[#084853]"
                >
                  <span>Open Accessible HTML5 Reader</span>
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          )}

          {/* Read-only Student Role Notice */}
          {isStudent && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#0B5D6B]/25 bg-[#E6F2F4] px-4 py-3 text-[0.8125rem] text-[#0B5D6B]"
            >
              <span className="font-semibold">
                You are viewing in Student (Reader) role — editing is restricted to teaching assistants, volunteers, and lecturers.
              </span>
              <Link
                href={ROUTES.documentRead(course.id, doc.id)}
                className="inline-flex items-center gap-1 font-bold underline underline-offset-4"
              >
                <span>Switch to Accessible HTML5 Reader</span>
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {!activeItem ? (
            <div className="rounded-[16px] border border-[#E4E2DC] bg-white p-10 text-center">
              <p className="text-[0.9375rem] font-semibold text-[#16181A]">
                No items in this review filter
              </p>
              <button
                type="button"
                onClick={() => setQueueTab("all")}
                className="mt-3 inline-flex min-h-[2.375rem] cursor-pointer items-center rounded-[9px] bg-[#0B5D6B] px-4 py-1.5 text-[0.8125rem] font-semibold text-white hover:bg-[#084853]"
              >
                Show All Items
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              {/* LEFT PANE (5 cols): Source Slide Region + Student Flag + Queue */}
              <div
                data-eq-enter
                data-tour="review-source-pane"
                className="space-y-4 lg:col-span-5"
              >
                <section className="rounded-[16px] border border-[#E4E2DC] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]">
                  <motion.div
                    key={activeItem.id}
                    initial={shouldReduceMotion ? false : { opacity: 0.72, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: shouldReduceMotion ? 0.01 : 0.18,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-[7px] bg-[#16181A] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-white">
                        Slide {activeItem.slideNumber} / {doc.slideCount}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-[7px] border border-[#E4E2DC] bg-[#FAF9F5] px-2 py-0.5 text-[0.75rem] font-semibold text-[#16181A]">
                        {isFormula ? (
                          <Sigma aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                        ) : activeItem.issueType === "missing_title" ? (
                          <Heading2 aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                        ) : (
                          <ImageIcon aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                        )}
                        <span>{getIssueTypeLabel(activeItem.issueType)}</span>
                      </span>
                    </div>

                    {activeItem.status === "verified" ? (
                      <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
                        <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Verified</span>
                      </span>
                    ) : activeItem.status === "flagged_by_student" ? (
                      <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#991B1B]">
                        <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Student Flag</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF3C7] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#92400E]">
                        <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Pending</span>
                      </span>
                    )}
                  </div>

                  <h2 className="mt-3 text-[1rem] font-bold leading-[1.3] text-[#16181A]">
                    {activeItem.slideTitle}
                  </h2>
                  <p className="mt-1 font-mono text-[0.6875rem] text-[#5C646D]">
                    WCAG {activeItem.wcagRef} &bull; Source:{" "}
                    {getOriginLabel(activeItem.extractionOrigin)}
                  </p>

                  {/* Visual Slide Frame & Dashed Extracted Bounding Box */}
                  <div className="mt-4 rounded-[14px] border border-[#E4E2DC] bg-[#FAF9F5] p-4">
                    <div className="mb-3 flex items-center justify-between font-mono text-[0.6875rem] font-semibold text-[#5C646D]">
                      <span>ORIGINAL SLIDE REGION</span>
                      <span>
                        {course.courseCode} • #{activeItem.slideNumber}
                      </span>
                    </div>

                    <div className="relative rounded-[10px] border-2 border-dashed border-[#0B5D6B] bg-white p-4">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-block rounded-[5px] bg-[#E6F2F4] px-2 py-0.5 font-mono text-[0.625rem] font-bold uppercase tracking-[0.04em] text-[#0B5D6B]">
                          {activeItem.cropImageBase64
                            ? "Original Visual Crop (FastAPI)"
                            : "Extracted Bounding Box"}
                        </span>
                        {activeItem.suggestedDecorative && (
                          <span className="inline-block rounded-[5px] bg-[#FEF3C7] px-2 py-0.5 font-mono text-[0.625rem] font-bold uppercase text-[#92400E]">
                            Suggested Decorative
                          </span>
                        )}
                      </div>

                      {activeItem.cropImageBase64 ? (
                        <div className="flex justify-center rounded-[8px] bg-[#FAF9F5] p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activeItem.cropImageBase64}
                            alt={`Extracted source crop from Slide ${activeItem.slideNumber}: ${activeItem.slideTitle}`}
                            className="max-h-[15rem] w-auto max-w-full rounded-[6px] object-contain"
                          />
                        </div>
                      ) : isFormula ? (
                        sourceCompile?.valid && sourceCompile.mathml ? (
                          <div className="overflow-x-auto py-3">
                            <div
                              className="mx-auto w-max px-1 text-[0.9375rem] text-[#16181A] sm:text-[1.125rem]"
                              dangerouslySetInnerHTML={{
                                __html: sourceCompile.mathml,
                              }}
                            />
                          </div>
                        ) : (
                          <code className="block py-3 font-mono text-[0.8125rem] text-[#16181A]">
                            {activeItem.latexOrText}
                          </code>
                        )
                      ) : activeItem.issueType === "missing_title" ? (
                        <div className="space-y-2 py-2">
                          <div className="rounded-[7px] border border-[#D97706]/40 bg-[#FEF3C7]/45 px-3 py-2 font-mono text-[0.75rem] font-semibold text-[#92400E]">
                            &lt;h2&gt; Missing semantic slide heading in source tree
                          </div>
                          <p className="text-[0.8125rem] text-[#5C646D]">
                            Screen-reader outline currently skips Slide{" "}
                            {activeItem.slideNumber}.
                          </p>
                        </div>
                      ) : (
                        <div className="flex justify-center py-1">
                          <SlideDiagramSpecimen
                            courseId={course.id}
                            item={activeItem}
                          />
                        </div>
                      )}
                    </div>

                    {activeItem.qualityNote && (
                      <p className="mt-2.5 rounded-[8px] border border-[#D97706]/30 bg-[#FEF3C7]/55 px-3 py-2 font-mono text-[0.75rem] text-[#92400E]">
                        Worker diagnostic: {activeItem.qualityNote}
                      </p>
                    )}

                    <p className="mt-3 text-[0.8125rem] leading-[1.45] text-[#5C646D]">
                      {activeItem.contextCaption}
                    </p>
                  </div>

                  {/* Student Flag Callout */}
                  {activeItem.flagNote && (
                    <div className="mt-4 rounded-[12px] border border-[#DC2626]/30 bg-[#FEF2F2] p-3.5 text-[0.8125rem] text-[#991B1B]">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Student Accessibility Report</span>
                      </div>
                      <p className="mt-1 leading-[1.45]">{activeItem.flagNote}</p>
                    </div>
                  )}
                  </motion.div>
                </section>

                {/* Compact Slide Queue Navigator */}
                <nav
                  aria-label="Review queue items"
                  className="rounded-[16px] border border-[#E4E2DC] bg-white p-4 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]"
                >
                  <div className="mb-2.5 flex items-center justify-between">
                    <h2 className="text-[0.8125rem] font-bold text-[#16181A]">
                      Slide Verification Queue
                    </h2>
                    <span className="font-mono text-[0.6875rem] text-[#5C646D]">
                      {filteredItems.length} shown
                    </span>
                  </div>

                  <ul className="max-h-[15rem] space-y-1.5 overflow-y-auto pr-1">
                    {filteredItems.map((item) => {
                      const isSelected = item.id === activeItem.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => selectItem(item.id)}
                            aria-current={isSelected ? "step" : undefined}
                            className={cn(
                              "flex min-h-[2.625rem] w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border px-3 py-2 text-left transition-colors",
                              isSelected
                                ? "border-[#0B5D6B] bg-[#E6F2F4]/60 text-[#16181A]"
                                : "border-transparent bg-[#FAF9F5] text-[#16181A] hover:border-[#D4D1C9]"
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[0.6875rem] font-bold text-[#0B5D6B]">
                                  S{item.slideNumber}
                                </span>
                                <span className="truncate text-[0.8125rem] font-semibold">
                                  {item.slideTitle}
                                </span>
                              </div>
                            </div>

                            {item.status === "verified" ? (
                              <CheckCircle2
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 text-[#0A5C44]"
                              />
                            ) : item.status === "flagged_by_student" ? (
                              <Flag
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 text-[#991B1B]"
                              />
                            ) : (
                              <Clock
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 text-[#92400E]"
                              />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </nav>
              </div>

              {/* RIGHT PANE (7 cols): Live Temml MathML Output & Semantic Editor Form */}
              <section
                data-eq-enter
                data-tour="review-editor-pane"
                className="rounded-[16px] border border-[#E4E2DC] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)] lg:col-span-7 lg:p-6"
              >
                <form
                  onSubmit={handleFormSubmit}
                  aria-labelledby="review-editor-heading"
                  noValidate
                >
                  {/* 1. Live Output Preview Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="review-editor-heading"
                      className="text-[0.9375rem] font-bold text-[#16181A]"
                    >
                      {isFormula
                        ? "Live Presentation MathML Output (Temml W3C)"
                        : "Live Accessible HTML5 Output Preview"}
                    </h2>

                    {isFormula ? (
                      liveCompile?.valid ? (
                        <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#ECFDF5] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#0A5C44]">
                          <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Temml Valid • MathML Ready</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FEF2F2] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#991B1B]">
                          <AlertCircle aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Syntax Error — Blocks Publish</span>
                        </span>
                      )
                    ) : (
                      <span className="rounded-[7px] bg-[#FAF9F5] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-[#5C646D]">
                        {wordCount} {wordCount === 1 ? "word" : "words"}
                      </span>
                    )}
                  </div>

                  {/* Live Rendered Output Canvas */}
                  {isFormula ? (
                    <div className="mt-3 space-y-2.5">
                      <div
                        className={cn(
                          "min-h-[6.5rem] overflow-x-auto rounded-[12px] border px-4 py-5 sm:px-5",
                          liveCompile?.valid
                            ? "border-[#E4E2DC] bg-[#FAF9F5]"
                            : "border-[#DC2626]/35 bg-[#FEF2F2]"
                        )}
                      >
                        {liveCompile?.valid && liveCompile.mathml ? (
                          <div
                            className="mx-auto w-max text-[1rem] text-[#16181A] sm:text-[1.25rem]"
                            dangerouslySetInnerHTML={{
                              __html: liveCompile.mathml,
                            }}
                          />
                        ) : (
                          <div className="flex min-h-[3.5rem] items-center justify-center gap-2 text-[0.8125rem] font-semibold text-[#991B1B]">
                            <AlertCircle
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0"
                            />
                            <span>
                              {liveCompile?.error ??
                                "LaTeX expression cannot be compiled."}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* NVDA + MathCAT Spoken Output Simulation */}
                      <div className="rounded-[10px] border border-[#ECEAE4] bg-[#FAF9F5] px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5 text-[0.6875rem] font-bold uppercase tracking-[0.04em] text-[#5C646D]">
                          <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-[#0B5D6B]" />
                          <span>NVDA + MathCAT Spoken Readout Preview</span>
                        </div>
                        <p className="mt-1 font-mono text-[0.75rem] leading-[1.5] text-[#16181A]">
                          &ldquo;{speechPreview}&rdquo;
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-[12px] border border-[#E4E2DC] bg-[#FAF9F5] p-4">
                      <div className="font-mono text-[0.6875rem] font-semibold text-[#5C646D]">
                        {activeItem.issueType === "missing_title"
                          ? "<h2> SEMANTIC SLIDE HEADING"
                          : "<figure> / <figcaption> SCREEN-READER OUTPUT"}
                      </div>
                      <p className="mt-1.5 text-[0.9375rem] font-medium leading-[1.55] text-[#16181A]">
                        {activeDraft.trim() || "Enter accessible text below..."}
                      </p>
                    </div>
                  )}

                  {/* 2. Source LaTeX / Alt-Text Editor Field */}
                  <div className="mt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="remediation-editor"
                        className="text-[0.875rem] font-bold text-[#16181A]"
                      >
                        {isFormula
                          ? "LaTeX Source Expression"
                          : activeItem.issueType === "missing_title"
                            ? "Semantic Slide Heading"
                            : "Verified Alternative Text (Alt-Text)"}
                      </label>
                      <span className="font-mono text-[0.6875rem] text-[#5C646D]">
                        Focus: Alt+Shift+E
                      </span>
                    </div>

                    <p
                      id="editor-help"
                      className="mt-1 text-[0.75rem] text-[#5C646D]"
                    >
                      {isFormula
                        ? "Compare the live MathML output above against the original slide crop on the left. Every equation emits <annotation encoding=\"application/x-tex\">."
                        : "Describe diagram type, axes or inputs, and the core STEM relationship concisely without redundant 'Image of' prefixes."}
                    </p>

                    {/* Quick LaTeX Symbol Insertion Bar (Formula Items Only) */}
                    {isFormula && !isStudent && (
                      <div
                        role="group"
                        aria-label="Insert common LaTeX tokens"
                        className="mt-2.5 flex flex-wrap items-center gap-1.5"
                      >
                        {LATEX_SNIPPETS.map((token) => (
                          <button
                            key={token.label}
                            type="button"
                            onClick={() => handleInsertSnippet(token.snippet)}
                            className="inline-flex min-h-[2rem] cursor-pointer items-center gap-1 rounded-[7px] border border-[#E4E2DC] bg-[#FAF9F5] px-2.5 py-1 font-mono text-[0.6875rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                          >
                            <span>{token.label}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <textarea
                      ref={editorRef}
                      id="remediation-editor"
                      name="remediationText"
                      rows={isFormula ? 4 : 5}
                      value={activeDraft}
                      readOnly={isStudent}
                      onChange={(e) => {
                        setDraftById((prev) => ({
                          ...prev,
                          [activeItem.id]: e.target.value,
                        }));
                        if (editorError) setEditorError(null);
                      }}
                      autoCorrect={isFormula ? "off" : undefined}
                      autoCapitalize={isFormula ? "none" : undefined}
                      spellCheck={isFormula ? false : true}
                      aria-invalid={
                        Boolean(editorError) || (isFormula && !liveCompile?.valid)
                      }
                      aria-describedby={
                        editorError ? "editor-help editor-error" : "editor-help"
                      }
                      className={cn(
                        "mt-2.5 w-full rounded-[12px] border bg-white px-3.5 py-3 text-[1rem] leading-[1.5] text-[#16181A] transition-colors focus:border-[#0B5D6B] sm:text-[0.875rem]",
                        isFormula ? "font-mono" : "font-sans",
                        editorError || (isFormula && !liveCompile?.valid)
                          ? "border-[#DC2626]"
                          : "border-[#8A8882]",
                        isStudent && "bg-[#FAF9F5] text-[#5C646D]"
                      )}
                    />

                    {editorError && (
                      <p
                        id="editor-error"
                        role="alert"
                        className="mt-2 flex items-center gap-1.5 text-[0.8125rem] font-semibold text-[#991B1B]"
                      >
                        <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                        <span>{editorError}</span>
                      </p>
                    )}
                  </div>

                  {/* 3. Academic Integrity Verification Footer (ADR-004) */}
                  <div className="mt-5 flex flex-col gap-3 border-t border-[#ECEAE4] pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="max-w-[20rem] text-[0.75rem] font-medium text-[#5C646D]">
                      {isFormula
                        ? "ADR-004: Individual human sign-off required per equation (no bulk approval)."
                        : "Verified descriptions sync directly to the Accessible HTML5 Reader."}
                    </p>

                    {!isStudent && (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {isFormula && !liveCompile?.valid && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => void handleRetryFormulaViaWorker()}
                            className="inline-flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-[9px] border border-[#92400E]/40 bg-[#FEF3C7] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#92400E] transition-colors hover:bg-[#FDE68A] disabled:opacity-60"
                          >
                            <span>Try 1x Worker Auto-Fix</span>
                          </button>
                        )}

                        {!isFormula && activeItem.suggestedDecorative && !activeItem.isDecorative && (
                          <button
                            type="button"
                            onClick={handleMarkDecorative}
                            className="inline-flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-[#FAF9F5] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                          >
                            <span>Mark Decorative</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleResetDraft}
                          className="inline-flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                        >
                          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Reset Draft</span>
                        </button>

                        {activeItem.status === "verified" && (
                          <button
                            type="button"
                            onClick={handleMarkPending}
                            className="inline-flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-[#5C646D] transition-colors hover:border-[#92400E] hover:text-[#92400E]"
                          >
                            <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>Mark Pending</span>
                          </button>
                        )}

                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className={cn(
                            "inline-flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-[9px] px-4 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors disabled:opacity-60",
                            activeItem.status === "verified"
                              ? "bg-[#0A7A5B] hover:bg-[#08634A]"
                              : "bg-[#0B5D6B] hover:bg-[#084853]"
                          )}
                        >
                          <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                          <span>
                            {isSubmitting
                              ? "Validating..."
                              : activeItem.status === "verified"
                                ? "Save & Next"
                                : "Verify & Next (Alt+Shift+A)"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </form>
              </section>
            </div>
          )}
        </main>

      {/* Native <dialog> Upload Lecture Deck Modal */}
      <UploadDeckModal
        open={isUploadOpen}
        courseId={course.id}
        courseCode={course.courseCode}
        uploaderName={session.user.full_name}
        workspaceMode={course.workspaceMode}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={(newDoc, slides, uploadedItems) => {
          recordUploadedDocumentInStore(course.id, newDoc, slides, uploadedItems);
          setIsUploadOpen(false);
          router.push(ROUTES.documentOverview(course.id, newDoc.id));
        }}
      />
    </>
  );
}
