"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  Menu,
  PanelRightOpen,
  Plus,
  Search,
} from "lucide-react";
import {
  useWorkspaceEntrance,
  useWorkspaceReducedMotion,
} from "@/components/ui/workspace-motion";
import { WorkspaceGuideButton } from "@/components/ui/workspace-guide";
import { ContinueRemediationRow } from "@/components/courses/ContinueRemediationRow";
import {
  CourseActionModals,
  type CreateCoursePayload,
} from "@/components/courses/CourseActionModals";
import {
  CourseCardGrid,
  type CourseFilterMode,
} from "@/components/courses/CourseCardGrid";
import { WorkspaceRightPanel } from "@/components/courses/WorkspaceRightPanel";
import { useWorkspaceShell } from "@/components/courses/WorkspaceLayoutShell";
import {
  getDefaultDemoSession,
  useWorkspaceSession,
} from "@/components/courses/use-workspace-session";
import { type DemoSession } from "@/lib/demo-auth";
import {
  canReviewAndEdit,
  canUploadDocument,
  resolveClientCourseRole,
} from "@/lib/rbac";
import {
  JOINABLE_DEMO_CODES,
  WEEKLY_SCHEDULE,
  type CourseCardItem,
  type WeeklyScheduleDay,
} from "@/lib/mock-data";
import {
  addOrJoinCourseAsync,
  clearClientWorkspaceCache,
  hydrateWorkspaceFromServerState,
  joinByInviteCodeAsync,
  loadFullDemoWorkspace,
  resetDemoWorkspaceStore,
  selectActiveRemediations,
  selectAllCourses,
  selectDocumentsByCourseId,
  selectMembersByCourseId,
  selectTotalOpenFlags,
  syncWorkspaceFromServer,
  useWorkspaceStore,
  type DemoWorkspaceState,
} from "@/lib/demo-store";
import { signOutCompletely } from "@/lib/demo-auth";
import {
  SAMPLE_STARTER_COURSE_TEMPLATE,
  seedOneSamplePptxDeck,
} from "@/lib/sample-seed";
import type { SupabaseHealthStatus } from "@/lib/supabase/admin";
import type { HealthResponse } from "@/types/worker";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

const DEFAULT_SESSION: DemoSession = getDefaultDemoSession(0);
const PANEL_EASE = [0.22, 1, 0.36, 1] as const;

export interface CoursesDashboardClientProps {
  initialSession?: DemoSession | null;
  initialWorkspace?: DemoWorkspaceState;
  initialSchedule?: readonly WeeklyScheduleDay[];
  initialScheduleMonth?: string;
}

const ROLE_SWITCH_LABELS: Record<string, string> = {
  assistant: "Teaching Assistant",
  volunteer: "Peer Volunteer",
  student: "Student Reader",
  lecturer: "Course Lecturer",
};

function subscribeXlMedia(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(min-width: 1280px)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getXlMediaSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(min-width: 1280px)").matches;
}

export function CoursesDashboardClient({
  initialSession = null,
  initialWorkspace,
  initialSchedule,
  initialScheduleMonth,
}: CoursesDashboardClientProps) {
  const router = useRouter();
  const { session, isSessionResolved } = useWorkspaceSession({
    initialSession,
    defaultSession: DEFAULT_SESSION,
  });

  const workspaceState = useWorkspaceStore(initialWorkspace);
  const courses = useMemo(
    () => selectAllCourses(workspaceState),
    [workspaceState]
  );
  const allDocuments = useMemo(
    () =>
      courses.flatMap((course) =>
        selectDocumentsByCourseId(workspaceState, course.id, [])
      ),
    [courses, workspaceState]
  );
  const activeRemediations = useMemo(
    () => selectActiveRemediations(workspaceState),
    [workspaceState]
  );
  const totalOpenFlags = useMemo(
    () => selectTotalOpenFlags(workspaceState),
    [workspaceState]
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<CourseFilterMode>("all");
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [activeModal, setActiveModal] = useState<"create" | "join" | null>(
    null
  );
  const [isSeedingSample, setIsSeedingSample] = useState(false);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [demoProgressLabel, setDemoProgressLabel] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const loadingDemoRef = useRef(false);

  const sidebarCourse = useMemo(() => {
    const uploadable = courses.find((c) => {
      const members = selectMembersByCourseId(workspaceState, c.id, []);
      const role = resolveClientCourseRole({ session, courseMembers: members });
      return canUploadDocument(role, c.workspaceMode);
    });
    return uploadable ?? courses[0] ?? null;
  }, [courses, workspaceState, session]);
  const sidebarCourseRole = useMemo(() => {
    if (!sidebarCourse) return session.role;
    const members = selectMembersByCourseId(workspaceState, sidebarCourse.id, []);
    return resolveClientCourseRole({ session, courseMembers: members });
  }, [sidebarCourse, workspaceState, session]);
  const allowReviewTools = sidebarCourse
    ? canReviewAndEdit(sidebarCourseRole)
    : canReviewAndEdit(session.role);
  const firstCourse = sidebarCourse;
  const firstCourseDocs = useMemo(
    () =>
      firstCourse
        ? selectDocumentsByCourseId(workspaceState, firstCourse.id, [])
        : [],
    [workspaceState, firstCourse]
  );
  const firstDocId = firstCourseDocs[0]?.id ?? "";

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 4500);
  }, []);

  const handleLoadFullDemo = useCallback(async () => {
    if (loadingDemoRef.current) return;
    loadingDemoRef.current = true;
    setIsLoadingDemo(true);
    setDemoProgressLabel("Setting up demo courses...");
    const step1Timer = window.setTimeout(() => {
      setDemoProgressLabel("Extracting math & slides...");
    }, 1200);
    const step2Timer = window.setTimeout(() => {
      setDemoProgressLabel("Syncing workspace...");
    }, 3000);
    try {
      const res = await loadFullDemoWorkspace();
      const modeHint =
        res.mode === "live_worker"
          ? "live extraction"
          : res.mode === "already_seeded"
            ? "workspace refreshed"
            : "offline sample mode";
      showToast(
        `Loaded full demo: 2 courses, 3 .pptx decks, all 4 member roles, and student flags (${modeHint}).`
      );
      router.refresh();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Could not load full demo workspace."
      );
    } finally {
      window.clearTimeout(step1Timer);
      window.clearTimeout(step2Timer);
      loadingDemoRef.current = false;
      setIsLoadingDemo(false);
      setDemoProgressLabel(null);
    }
  }, [router, showToast]);

  const handleEmptySidebarUpload = useCallback(() => {
    setActiveModal("create");
  }, []);

  const { openMobileMenu } = useWorkspaceShell({
    activeNav: "courses",
    currentCourseId: firstCourse?.id ?? "",
    currentDocId: firstDocId,
    openFlagCount: totalOpenFlags,
    allowStaffTools: allowReviewTools,
    onOpenUpload: courses.length === 0 ? handleEmptySidebarUpload : undefined,
    onLoadFullDemo: courses.length === 0 ? () => void handleLoadFullDemo() : undefined,
  });
  const [workerHealth, setWorkerHealth] = useState<HealthResponse | null>(null);
  const [databaseHealth, setDatabaseHealth] =
    useState<SupabaseHealthStatus | null>(null);

  const bodyRef = useRef<HTMLDivElement>(null);
  const rightPanelWrapperRef = useRef<HTMLDivElement>(null);
  const detailsReopenBtnRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const shouldReduceMotion = useWorkspaceReducedMotion();
  const isXlViewport = useSyncExternalStore(
    subscribeXlMedia,
    getXlMediaSnapshot,
    () => true
  );

  useWorkspaceEntrance(bodyRef);

  // Exclude collapsed right panel from Tab order and screen readers (WCAG 2.2 AA)
  useEffect(() => {
    if (rightPanelWrapperRef.current) {
      rightPanelWrapperRef.current.inert = !showRightPanel;
    }
  }, [showRightPanel]);

  // Sync initial SSR snapshot + worker/DB health indicators + optional role-switch notice
  useEffect(() => {
    let active = true;
    if (initialWorkspace) {
      hydrateWorkspaceFromServerState(initialWorkspace);
    } else {
      void syncWorkspaceFromServer();
    }
    const params = new URLSearchParams(window.location.search);
    const switchedRole = params.get("roleSwitched");
    if (switchedRole) {
      const label = ROLE_SWITCH_LABELS[switchedRole] ?? switchedRole;
      params.delete("roleSwitched");
      const nextUrl = params.toString()
        ? `${window.location.pathname}?${params.toString()}`
        : window.location.pathname;
      window.history.replaceState({}, "", nextUrl);
      window.setTimeout(() => {
        if (!active) return;
        showToast(
          `Switched to ${label} view. Returning to Courses because that role is not enrolled in the previous workspace.`
        );
      }, 0);
    }
    void fetch("/api/workspace", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            workerHealth?: HealthResponse | null;
            databaseHealth?: SupabaseHealthStatus | null;
          } | null
        ) => {
          if (!active || !data) return;
          if (data.workerHealth) setWorkerHealth(data.workerHealth);
          if (data.databaseHealth) setDatabaseHealth(data.databaseHealth);
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialWorkspace, showToast]);

  // Keyboard shortcut: Cmd/Ctrl + K focuses course search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((course) => {
      if (filterMode !== "all" && course.workspaceMode !== filterMode) {
        return false;
      }
      if (!q) return true;
      return (
        course.courseName.toLowerCase().includes(q) ||
        course.courseCode.toLowerCase().includes(q) ||
        course.coordinator.toLowerCase().includes(q) ||
        course.department.toLowerCase().includes(q)
      );
    });
  }, [courses, filterMode, searchQuery]);

  const handleSignOut = async () => {
    await signOutCompletely();
    router.replace(ROUTES.login);
    window.setTimeout(() => {
      clearClientWorkspaceCache();
    }, 150);
  };

  const handleAddSamplePptx = async (
    starterOverride?: CourseCardItem,
    existingTarget?: CourseCardItem | null
  ) => {
    if (isSeedingSample) return;
    setIsSeedingSample(true);
    try {
      const targetCourse =
        existingTarget ??
        (starterOverride
          ? courses.find(
              (c) =>
                c.id === starterOverride.id ||
                c.courseCode === starterOverride.courseCode
            ) ?? null
          : courses.find(
              (c) =>
                c.id === SAMPLE_STARTER_COURSE_TEMPLATE.id ||
                c.courseCode === SAMPLE_STARTER_COURSE_TEMPLATE.courseCode
            ) ?? null);
      const existingDeckCount = targetCourse
        ? selectDocumentsByCourseId(workspaceState, targetCourse.id, []).length
        : 0;

      const result = await seedOneSamplePptxDeck({
        existingCourse: targetCourse,
        starterCourseOverride: starterOverride,
        session,
        existingDeckCount,
        autoPublishForStudent: session.role === "student",
      });

      const modeHint =
        result.mode === "live_worker"
          ? "live FastAPI + Temml"
          : "offline sample mode";

      showToast(
        session.role === "student"
          ? `Joined ${result.course.courseCode} with 1 ready-to-read .pptx deck (${result.document.slideCount} slides).`
          : `Added 1 sample .pptx deck to ${result.course.courseCode} (${result.document.slideCount} slides, ${result.document.equationsTotal} equations • ${modeHint}).`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not add sample .pptx deck.";
      showToast(msg);
    } finally {
      setIsSeedingSample(false);
    }
  };

  const handleResetWorkspace = async () => {
    const res = await resetDemoWorkspaceStore({ resetTour: true });
    if (!res.ok) {
      showToast(res.error || "Could not reset workspace in database.");
      return;
    }
    setSearchQuery("");
    setFilterMode("all");
    showToast("Workspace reset to clean empty state (0 courses, 0 decks).");
  };

  const handleCreateCourse = async (payload: CreateCoursePayload) => {
    const generatedId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${payload.courseCode.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-3)}`;

    const newCourse: CourseCardItem = {
      id: generatedId,
      courseCode: payload.courseCode,
      shortCode: payload.courseCode.slice(0, 4),
      courseName: payload.courseName,
      department: "STEM",
      coordinator: session.user.full_name,
      createdBy: session.user.id,
      assistantCount: 1,
      workspaceMode: payload.workspaceMode,
      inviteCode: `${payload.courseCode.slice(0, 4)}26`,
      deckCount: 0,
      slideCount: 0,
      equationCount: 0,
      readinessScore: 0,
      status: "reviewing",
      previewKind: "smartcity",
      featuredDocId: "",
    };

    const res = await addOrJoinCourseAsync(newCourse);
    if (!res.ok) {
      showToast(res.error || "Could not create course in database.");
      return res;
    }
    showToast(`Created ${newCourse.courseCode}. Opening workspace...`);
    router.push(ROUTES.courseDetail(newCourse.id));
    return res;
  };

  const handleJoinCourse = async (
    inviteCode: string
  ): Promise<{ ok: boolean; message: string }> => {
    const alreadyJoined = courses.find(
      (c) => c.inviteCode.toUpperCase() === inviteCode
    );
    if (alreadyJoined) {
      return {
        ok: false,
        message: `You are already a member of ${alreadyJoined.courseCode}.`,
      };
    }

    // 1. Check real Supabase courses across users matching this invite code first
    const dbJoin = await joinByInviteCodeAsync(inviteCode, session.role);
    if (dbJoin.ok) {
      showToast(`Joined classroom via invite code ${inviteCode}.`);
      return { ok: true, message: "Joined" };
    }

    // 2. Fallback convenience for 1-click CALC26 / LIN26 demo codes when DB is empty
    if (inviteCode === "CALC26") {
      void handleAddSamplePptx(SAMPLE_STARTER_COURSE_TEMPLATE, null);
      return { ok: true, message: "Joined" };
    }

    const demoMatch = JOINABLE_DEMO_CODES[inviteCode];
    if (!demoMatch) {
      return {
        ok: false,
        message: "Invite code not found. Try demo code CALC26 or LIN26.",
      };
    }

    void handleAddSamplePptx(
      {
        ...demoMatch,
        deckCount: 0,
        slideCount: 0,
        equationCount: 0,
        readinessScore: 0,
        status: "reviewing",
        featuredDocId: "",
      },
      null
    );
    return { ok: true, message: "Joined" };
  };

  return (
    <>
      {/* Top Header Bar (1:1 Reference Structure) */}
      <header className="relative z-30 flex flex-col gap-2.5 md:sticky md:top-0 border-b border-[#E4E2DC] bg-white px-4 py-2.5 sm:min-h-[4.25rem] sm:flex-row sm:items-center sm:justify-between lg:px-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openMobileMenu}
              aria-label="Open navigation menu"
              className="flex min-h-[2.5rem] min-w-[2.5rem] cursor-pointer items-center justify-center rounded-[9px] border border-[#E4E2DC] text-[#16181A] hover:bg-[#F7F5F0] lg:hidden"
            >
                <Menu aria-hidden="true" className="h-5 w-5" />
              </button>
              <h1
                id="main-content"
                tabIndex={-1}
                className="text-[1.125rem] font-bold tracking-[-0.02em] text-[#16181A] focus:outline-none focus-visible:outline-[3px]"
              >
                Courses
              </h1>
              {databaseHealth?.connected && (
                <span
                  title={
                    databaseHealth.bucketReady
                      ? "Connected to cloud PostgreSQL and private file storage"
                      : "Connected to cloud PostgreSQL"
                  }
                  className="hidden items-center gap-1.5 rounded-full border border-[#0B5D6B]/25 bg-[#E6F2F4] px-2.5 py-0.5 font-mono text-[0.6875rem] font-semibold text-[#0B5D6B] xl:inline-flex"
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[#0B5D6B]"
                  />
                  <span>Cloud DB Synced</span>
                </span>
              )}
              {workerHealth && (
                <span
                  title={`Document inspection service active (Vision: ${workerHealth.vision_provider})`}
                  className="hidden items-center gap-1.5 rounded-full border border-[#0A7A5B]/25 bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-[0.6875rem] font-semibold text-[#0A5C44] md:inline-flex"
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[#0A7A5B]"
                  />
                  <span>AI Vision Ready</span>
                </span>
              )}
            </div>

            {/* Mobile-only Sign Out + Role Guidebook */}
            <div className="flex items-center gap-2 sm:hidden">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label="Sign out"
                className="inline-flex min-h-[2.5rem] min-w-[2.5rem] cursor-pointer items-center justify-center rounded-[10px] border border-[#E4E2DC] bg-[#F7F5F0] text-[#16181A] hover:border-[#0B5D6B]"
              >
                <LogOut aria-hidden="true" className="h-4 w-4 text-[#5C646D]" />
              </button>
              <WorkspaceGuideButton pageId="courses" registerPage={false} />
            </div>
          </div>

          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            {/* Search Landmark */}
            <search
              data-tour="course-search"
              className="relative w-full sm:w-[14.5rem] md:w-[16rem]"
            >
              <label htmlFor="course-search" className="sr-only">
                Search courses by code or title
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C646D]"
              />
              <input
                ref={searchInputRef}
                id="course-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Search courses..."
                className="min-h-[2.5rem] w-full rounded-[10px] border border-[#D4D1C9] bg-[#F7F5F0] py-1.5 pr-11 pl-9 text-[1rem] text-[#16181A] placeholder:text-[#5C646D] transition-colors focus:border-[#0B5D6B] focus:bg-white sm:text-[0.875rem]"
              />
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-[#D4D1C9] bg-white px-1.5 py-0.5 font-mono text-[0.625rem] font-semibold text-[#5C646D] sm:inline-block"
              >
                ⌘K
              </kbd>
            </search>

            {/* Action Buttons Row */}
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <div
                data-tour="course-actions"
                className="flex flex-1 items-center gap-2 sm:flex-none"
              >
                {/* Join with Code Button */}
                <button
                  type="button"
                  onClick={() => setActiveModal("join")}
                  className="inline-flex min-h-[2.5rem] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:bg-[#F7F5F0] sm:flex-none"
                >
                  <KeyRound
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-[#0B5D6B]"
                  />
                  <span>Join Code</span>
                </button>

                {/* Create Course Primary Action (All roles: Classroom Official for staff, Private Study for Volunteer/Reader) */}
                <button
                  type="button"
                  onClick={() => setActiveModal("create")}
                  className="inline-flex min-h-[2.5rem] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-[#0B5D6B] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853] sm:flex-none"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  <span>Create Course</span>
                </button>
              </div>

              {/* Re-open Right Panel Button when collapsed */}
              {!showRightPanel && (
                <button
                  ref={detailsReopenBtnRef}
                  type="button"
                  onClick={() => setShowRightPanel(true)}
                  className="inline-flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-[#0B5D6B] hover:bg-[#E6F2F4]"
                >
                  <PanelRightOpen aria-hidden="true" className="h-4 w-4" />
                  <span className="hidden sm:inline">Details</span>
                </button>
              )}

              {/* Desktop Role / Real Sign Out Button */}
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label={`${session.roleLabel}, sign out`}
                className="hidden min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#E4E2DC] bg-[#F7F5F0] px-2.5 py-1.5 text-[0.75rem] font-semibold text-[#16181A] hover:border-[#0B5D6B] sm:inline-flex"
              >
                <span className="font-mono">{session.roleLabel}</span>
                <LogOut
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[#5C646D]"
                />
              </button>

              {/* Desktop Far-Right Role Guidebook & Page Tour Trigger */}
              <WorkspaceGuideButton
                pageId="courses"
                className="hidden sm:inline-flex"
              />
            </div>
          </div>
        </header>

        {/* Body Split: Center Workspace + Right Details Panel */}
        <div
          ref={bodyRef}
          data-eq-stage
          className="flex flex-1 flex-col overflow-x-clip xl:flex-row"
        >
          {/* COLUMN 2: Center Main Content */}
          <main data-eq-column className="min-w-0 flex-1 px-4 py-6 lg:px-7">
            {/* Live Status Toast */}
            {toastMessage && (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 flex items-center gap-2 rounded-[10px] border border-[#0A7A5B]/30 bg-[#ECFDF5] px-3.5 py-2.5 text-[0.8125rem] font-semibold text-[#0A5C44]"
              >
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{toastMessage}</span>
              </div>
            )}

            {/* Section 1: Continue Remediation (Staff & Volunteers only, when >= 1 active deck is in review) */}
            {allowReviewTools && activeRemediations.length > 0 && (
              <ContinueRemediationRow items={activeRemediations} />
            )}

            {/* Section 2: Classroom Courses (Clean Empty State -> 2x2 Course Card Grid) */}
            <CourseCardGrid
              courses={filteredCourses}
              totalCourseCount={courses.length}
              allowCreate={true}
              isSeedingSample={isSeedingSample}
              isLoadingDemo={isLoadingDemo}
              demoProgressLabel={demoProgressLabel}
              filterMode={filterMode}
              onFilterModeChange={setFilterMode}
              searchQuery={searchQuery}
              onLoadFullDemo={() => void handleLoadFullDemo()}
              onAddSamplePptx={() => void handleAddSamplePptx()}
              onCreateCourse={() => setActiveModal("create")}
              onJoinCourse={() => setActiveModal("join")}
              onClearFilter={() => {
                setSearchQuery("");
                setFilterMode("all");
              }}
            />
          </main>

          {/* COLUMN 3: Collapsible Right Details Panel (Smooth width glide — ZERO snap/blink on main content) */}
          <motion.div
            ref={rightPanelWrapperRef}
            initial={false}
            animate={
              isXlViewport
                ? {
                    width: showRightPanel ? 320 : 0,
                    height: "auto",
                  }
                : {
                    width: "100%",
                    height: showRightPanel ? "auto" : 0,
                  }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0.01 }
                : { duration: 0.32, ease: PANEL_EASE }
            }
            aria-hidden={!showRightPanel}
            className={cn(
              "shrink-0 overflow-hidden",
              !showRightPanel && "pointer-events-none"
            )}
          >
            <motion.div
              initial={false}
              animate={{
                opacity: showRightPanel ? 1 : 0,
                x: isXlViewport ? (showRightPanel ? 0 : 20) : 0,
              }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.01 }
                  : {
                      opacity: {
                        duration: showRightPanel ? 0.24 : 0.16,
                        delay: showRightPanel ? 0.06 : 0,
                        ease: PANEL_EASE,
                      },
                      x: { duration: 0.32, ease: PANEL_EASE },
                    }
              }
              className="h-full w-full xl:w-[320px]"
            >
              <WorkspaceRightPanel
                session={session}
                isSessionResolved={isSessionResolved}
                courses={courses}
                documents={allDocuments}
                schedule={initialSchedule ?? WEEKLY_SCHEDULE}
                scheduleMonth={initialScheduleMonth ?? "Dec 2026"}
                openFlagCount={totalOpenFlags}
                isLoadingDemo={isLoadingDemo}
                onLoadFullDemo={() => void handleLoadFullDemo()}
                onResetWorkspace={
                  courses.length > 0 ? handleResetWorkspace : undefined
                }
                onClosePanel={() => {
                  if (
                    document.activeElement instanceof HTMLElement &&
                    rightPanelWrapperRef.current?.contains(document.activeElement)
                  ) {
                    document.activeElement.blur();
                  }
                  setShowRightPanel(false);
                  window.requestAnimationFrame(() => {
                    detailsReopenBtnRef.current?.focus();
                  });
                }}
              />
            </motion.div>
          </motion.div>
        </div>
      {/* Native <dialog> Modals for Create Course & Join Code */}
      <CourseActionModals
        activeModal={activeModal}
        userRole={session.role}
        onClose={() => setActiveModal(null)}
        onCreateCourse={handleCreateCourse}
        onJoinCourse={handleJoinCourse}
      />
    </>
  );
}
