"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Lock, Sparkles, Upload, X } from "lucide-react";
import {
  WorkspaceSidebar,
  type LockedSidebarNavId,
} from "@/components/courses/WorkspaceSidebar";
import { UploadAnnouncer } from "@/components/courses/UploadProgress";
import { ROUTES } from "@/lib/routes";

export type WorkspaceNavId =
  | "courses"
  | "review"
  | "reader"
  | "flags"
  | "members";

export interface WorkspaceNotificationInput {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ActiveWorkspaceNotification {
  id: number;
  title: string;
  message: string;
  actionLabel?: string;
  hasAction: boolean;
}

export interface WorkspaceShellConfig {
  activeNav: WorkspaceNavId;
  currentCourseId?: string;
  currentDocId?: string;
  openFlagCount?: number;
  allowStaffTools?: boolean;
  hideSidebar?: boolean;
  onOpenUpload?: () => void;
  onLoadFullDemo?: () => void;
}

interface WorkspaceShellSnapshot {
  hasClientConfig: boolean;
  activeNav: WorkspaceNavId;
  currentCourseId: string;
  currentDocId: string;
  openFlagCount: number;
  allowStaffTools: boolean;
  hideSidebar: boolean;
  hasUploadHandler: boolean;
  hasDemoHandler: boolean;
  mobileOpen: boolean;
  notification: ActiveWorkspaceNotification | null;
}

const DEFAULT_SNAPSHOT: WorkspaceShellSnapshot = {
  hasClientConfig: false,
  activeNav: "courses",
  currentCourseId: "",
  currentDocId: "",
  openFlagCount: 0,
  allowStaffTools: true,
  hideSidebar: false,
  hasUploadHandler: false,
  hasDemoHandler: false,
  mobileOpen: false,
  notification: null,
};

function deriveNavFromPathname(pathname: string | null): {
  activeNav: WorkspaceNavId;
  courseId: string;
  docId: string;
  isPublicShowcasePath: boolean;
} {
  if (!pathname) {
    return {
      activeNav: "courses",
      courseId: "",
      docId: "",
      isPublicShowcasePath: false,
    };
  }
  const readMatch = pathname.match(/^\/courses\/([^/]+)\/read\/([^/]+)/);
  if (readMatch) {
    return {
      activeNav: "reader",
      courseId: readMatch[1],
      docId: readMatch[2],
      isPublicShowcasePath:
        readMatch[1] === "calc-2" && readMatch[2] === "bab-4-integral",
    };
  }
  const reviewMatch = pathname.match(
    /^\/courses\/([^/]+)\/documents\/([^/]+)\/review/
  );
  if (reviewMatch) {
    return {
      activeNav: "review",
      courseId: reviewMatch[1],
      docId: reviewMatch[2],
      isPublicShowcasePath: false,
    };
  }
  const docMatch = pathname.match(/^\/courses\/([^/]+)\/documents\/([^/]+)/);
  if (docMatch) {
    return {
      activeNav: "courses",
      courseId: docMatch[1],
      docId: docMatch[2],
      isPublicShowcasePath: false,
    };
  }
  const flagsMatch = pathname.match(/^\/courses\/([^/]+)\/flags/);
  if (flagsMatch) {
    return {
      activeNav: "flags",
      courseId: flagsMatch[1],
      docId: "",
      isPublicShowcasePath: false,
    };
  }
  const membersMatch = pathname.match(/^\/courses\/([^/]+)\/members/);
  if (membersMatch) {
    return {
      activeNav: "members",
      courseId: membersMatch[1],
      docId: "",
      isPublicShowcasePath: false,
    };
  }
  const courseMatch = pathname.match(/^\/courses\/([^/]+)/);
  if (courseMatch) {
    return {
      activeNav: "courses",
      courseId: courseMatch[1],
      docId: "",
      isPublicShowcasePath: false,
    };
  }
  return {
    activeNav: "courses",
    courseId: "",
    docId: "",
    isPublicShowcasePath: false,
  };
}

let currentSnapshot: WorkspaceShellSnapshot = DEFAULT_SNAPSHOT;
let currentUploadHandler: (() => void) | undefined;
let currentDemoHandler: (() => void) | undefined;
let currentNotificationAction: (() => void) | undefined;
let notificationSeq = 0;
let notificationTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function emitShellChange() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribeShell(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getShellSnapshot(): WorkspaceShellSnapshot {
  return currentSnapshot;
}

function getServerShellSnapshot(): WorkspaceShellSnapshot {
  return DEFAULT_SNAPSHOT;
}

export function openMobileWorkspaceMenu(): void {
  if (currentSnapshot.mobileOpen) return;
  currentSnapshot = { ...currentSnapshot, mobileOpen: true };
  emitShellChange();
}

export function closeMobileWorkspaceMenu(): void {
  if (!currentSnapshot.mobileOpen) return;
  currentSnapshot = { ...currentSnapshot, mobileOpen: false };
  emitShellChange();
}

export function dismissWorkspaceNotification(): void {
  if (notificationTimer) {
    clearTimeout(notificationTimer);
    notificationTimer = undefined;
  }
  currentNotificationAction = undefined;
  if (!currentSnapshot.notification) return;
  currentSnapshot = { ...currentSnapshot, notification: null };
  emitShellChange();
}

export function showWorkspaceNotification(
  input: WorkspaceNotificationInput
): void {
  if (notificationTimer) {
    clearTimeout(notificationTimer);
    notificationTimer = undefined;
  }

  notificationSeq += 1;
  const activeId = notificationSeq;
  currentNotificationAction = input.onAction;

  currentSnapshot = {
    ...currentSnapshot,
    notification: {
      id: activeId,
      title: input.title,
      message: input.message,
      actionLabel: input.actionLabel,
      hasAction: typeof input.onAction === "function",
    },
  };
  emitShellChange();

  if (typeof window !== "undefined") {
    notificationTimer = setTimeout(() => {
      if (currentSnapshot.notification?.id === activeId) {
        dismissWorkspaceNotification();
      }
    }, 5600);
  }
}

function triggerCurrentUpload(): void {
  currentUploadHandler?.();
}

function triggerNotificationAction(): void {
  const fn = currentNotificationAction;
  dismissWorkspaceNotification();
  fn?.();
}

/**
 * Synchronizes route-specific metadata and optional Upload modal callback into
 * the persistent `app/courses/layout.tsx` sidebar without remounting it.
 */
export function useWorkspaceShell(config: WorkspaceShellConfig) {
  const {
    activeNav,
    currentCourseId = "",
    currentDocId = "",
    openFlagCount = 0,
    allowStaffTools = true,
    hideSidebar = false,
    onOpenUpload,
    onLoadFullDemo,
  } = config;

  const hasUploadHandler = typeof onOpenUpload === "function";
  const hasDemoHandler = typeof onLoadFullDemo === "function";

  useEffect(() => {
    currentUploadHandler = onOpenUpload;
  }, [onOpenUpload]);

  useEffect(() => {
    currentDemoHandler = onLoadFullDemo;
  }, [onLoadFullDemo]);

  useEffect(() => {
    if (
      currentSnapshot.activeNav === activeNav &&
      currentSnapshot.currentCourseId === currentCourseId &&
      currentSnapshot.currentDocId === currentDocId &&
      currentSnapshot.openFlagCount === openFlagCount &&
      currentSnapshot.allowStaffTools === allowStaffTools &&
      currentSnapshot.hideSidebar === hideSidebar &&
      currentSnapshot.hasUploadHandler === hasUploadHandler &&
      currentSnapshot.hasDemoHandler === hasDemoHandler
    ) {
      return;
    }

    currentSnapshot = {
      ...currentSnapshot,
      hasClientConfig: true,
      activeNav,
      currentCourseId,
      currentDocId,
      openFlagCount,
      allowStaffTools,
      hideSidebar,
      hasUploadHandler,
      hasDemoHandler,
    };
    emitShellChange();
  }, [
    activeNav,
    currentCourseId,
    currentDocId,
    openFlagCount,
    allowStaffTools,
    hideSidebar,
    hasUploadHandler,
    hasDemoHandler,
  ]);

  useEffect(() => {
    // Close mobile drawer and reset hideSidebar cleanly on route unmount/transition
    return () => {
      currentUploadHandler = undefined;
      currentDemoHandler = undefined;
      if (currentSnapshot.mobileOpen || currentSnapshot.hideSidebar) {
        currentSnapshot = {
          ...currentSnapshot,
          mobileOpen: false,
          hideSidebar: false,
        };
        emitShellChange();
      }
    };
  }, []);

  return {
    openMobileMenu: openMobileWorkspaceMenu,
  };
}

export function WorkspaceLayoutShell({
  children,
  initialAuthenticated = true,
}: {
  children: ReactNode;
  initialAuthenticated?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();
  const snapshot = useSyncExternalStore(
    subscribeShell,
    getShellSnapshot,
    getServerShellSnapshot
  );
  const derivedRoute = deriveNavFromPathname(pathname);
  const effectiveActiveNav = snapshot.hasClientConfig
    ? snapshot.activeNav
    : derivedRoute.activeNav;
  const effectiveCourseId =
    snapshot.currentCourseId || derivedRoute.courseId;
  const effectiveDocId = snapshot.currentDocId || derivedRoute.docId;
  const effectiveHideSidebar = snapshot.hasClientConfig
    ? snapshot.hideSidebar
    : derivedRoute.isPublicShowcasePath && !initialAuthenticated;

  const handleLockedSidebarClick = (navId: LockedSidebarNavId) => {
    const hasCourse = Boolean(snapshot.currentCourseId);

    const copyMap: Record<
      LockedSidebarNavId,
      { title: string; message: string }
    > = {
      review: {
        title: "Add a lecture deck first",
        message:
          "Upload slides or load the full demo to unlock the Review Queue.",
      },
      reader: {
        title: "No lecture deck ready yet",
        message:
          "Add a slide deck first to open the Accessible Reader.",
      },
      flags: {
        title: "Create or open a course first",
        message:
          "Add a course or load the full demo to view student flags.",
      },
      members: {
        title: "Create or open a course first",
        message:
          "Add a course or load the full demo to manage course members.",
      },
    };

    const { title, message } = copyMap[navId];

    if (snapshot.hasDemoHandler && currentDemoHandler) {
      showWorkspaceNotification({
        title,
        message,
        actionLabel: "Load Full Demo",
        onAction: () => {
          currentDemoHandler?.();
        },
      });
      return;
    }

    if (hasCourse) {
      showWorkspaceNotification({
        title,
        message,
        actionLabel: snapshot.allowStaffTools ? "Upload Slides" : "Open Course",
        onAction: () => {
          if (snapshot.hasUploadHandler && currentUploadHandler) {
            currentUploadHandler();
            return;
          }
          router.push(
            snapshot.allowStaffTools
              ? ROUTES.courseUpload(snapshot.currentCourseId)
              : ROUTES.courseDetail(snapshot.currentCourseId)
          );
        },
      });
      return;
    }

    showWorkspaceNotification({
      title,
      message,
      actionLabel: snapshot.hasUploadHandler
        ? snapshot.allowStaffTools
          ? "Create Course"
          : "Join Course"
        : undefined,
      onAction: snapshot.hasUploadHandler ? triggerCurrentUpload : undefined,
    });
  };

  const activeNotif = snapshot.notification;

  return (
    <div className="flex min-h-dvh w-full bg-[#F7F5F0] text-[#16181A]">
      {!effectiveHideSidebar && (
        <WorkspaceSidebar
          activeNav={effectiveActiveNav}
          currentCourseId={effectiveCourseId}
          currentDocId={effectiveDocId}
          openFlagCount={snapshot.openFlagCount}
          allowStaffTools={snapshot.allowStaffTools}
          mobileOpen={snapshot.mobileOpen}
          onCloseMobile={closeMobileWorkspaceMenu}
          onOpenUpload={
            snapshot.hasUploadHandler ? triggerCurrentUpload : undefined
          }
          onLockedNav={handleLockedSidebarClick}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      <UploadAnnouncer />

      {/* Animated Bottom-Right Pop-Up Notification for Locked Workspace Navigation */}
      <AnimatePresence>
        {activeNotif && (
          <motion.aside
            key={activeNotif.id}
            role="status"
            aria-live="polite"
            data-equadoc-locked-popup="true"
            initial={
              shouldReduceMotion ? false : { opacity: 0, y: 18, scale: 0.96 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 12, scale: 0.96 }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0.01 }
                : { type: "spring", stiffness: 360, damping: 28 }
            }
            className="fixed right-4 bottom-4 left-4 z-[95] overflow-hidden rounded-[14px] border border-[#E4E2DC] bg-white shadow-[0_22px_48px_-14px_rgba(22,24,26,0.28)] sm:left-auto sm:w-[24.5rem]"
          >
            <div className="flex items-start gap-3 p-3.5 sm:p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#E6F2F4] text-[#0B5D6B]">
                <Lock aria-hidden="true" className="h-4 w-4" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[0.875rem] font-bold leading-snug text-[#16181A]">
                  {activeNotif.title}
                </p>
                <p className="mt-0.5 text-[0.75rem] leading-[1.45] text-[#5C646D]">
                  {activeNotif.message}
                </p>

                {activeNotif.hasAction && activeNotif.actionLabel && (
                  <button
                    type="button"
                    onClick={triggerNotificationAction}
                    className="mt-2.5 inline-flex min-h-[2rem] cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#0B5D6B] px-3 py-1 text-[0.75rem] font-semibold text-white transition-colors hover:bg-[#084853]"
                  >
                    {activeNotif.actionLabel === "Load Full Demo" ? (
                      <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                    ) : (
                      <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                    <span>{activeNotif.actionLabel}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={dismissWorkspaceNotification}
                aria-label="Dismiss notification"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[7px] text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            {!shouldReduceMotion && (
              <motion.div
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: 5.6, ease: "linear" }}
                style={{ transformOrigin: "left center" }}
                className="h-[2.5px] w-full bg-[#0B5D6B]/70"
              />
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
