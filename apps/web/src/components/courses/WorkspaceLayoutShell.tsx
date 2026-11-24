"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { WorkspaceSidebar } from "@/components/courses/WorkspaceSidebar";

export type WorkspaceNavId =
  | "courses"
  | "review"
  | "reader"
  | "flags"
  | "members";

export interface WorkspaceShellConfig {
  activeNav: WorkspaceNavId;
  currentCourseId?: string;
  currentDocId?: string;
  openFlagCount?: number;
  onOpenUpload?: () => void;
}

interface WorkspaceShellSnapshot {
  activeNav: WorkspaceNavId;
  currentCourseId: string;
  currentDocId: string;
  openFlagCount: number;
  hasUploadHandler: boolean;
  mobileOpen: boolean;
}

const DEFAULT_SNAPSHOT: WorkspaceShellSnapshot = {
  activeNav: "courses",
  currentCourseId: "",
  currentDocId: "",
  openFlagCount: 0,
  hasUploadHandler: false,
  mobileOpen: false,
};

let currentSnapshot: WorkspaceShellSnapshot = DEFAULT_SNAPSHOT;
let currentUploadHandler: (() => void) | undefined;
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

function triggerCurrentUpload(): void {
  currentUploadHandler?.();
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
    onOpenUpload,
  } = config;

  const hasUploadHandler = typeof onOpenUpload === "function";

  useEffect(() => {
    currentUploadHandler = onOpenUpload;
  }, [onOpenUpload]);

  useEffect(() => {
    if (
      currentSnapshot.activeNav === activeNav &&
      currentSnapshot.currentCourseId === currentCourseId &&
      currentSnapshot.currentDocId === currentDocId &&
      currentSnapshot.openFlagCount === openFlagCount &&
      currentSnapshot.hasUploadHandler === hasUploadHandler
    ) {
      return;
    }

    currentSnapshot = {
      ...currentSnapshot,
      activeNav,
      currentCourseId,
      currentDocId,
      openFlagCount,
      hasUploadHandler,
    };
    emitShellChange();
  }, [
    activeNav,
    currentCourseId,
    currentDocId,
    openFlagCount,
    hasUploadHandler,
  ]);

  useEffect(() => {
    // Close mobile drawer cleanly on route unmount/transition
    return () => {
      currentUploadHandler = undefined;
      if (currentSnapshot.mobileOpen) {
        currentSnapshot = { ...currentSnapshot, mobileOpen: false };
        emitShellChange();
      }
    };
  }, []);

  return {
    openMobileMenu: openMobileWorkspaceMenu,
  };
}

export function WorkspaceLayoutShell({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeShell,
    getShellSnapshot,
    getServerShellSnapshot
  );

  return (
    <div className="flex min-h-dvh w-full bg-[#F7F5F0] text-[#16181A]">
      <WorkspaceSidebar
        activeNav={snapshot.activeNav}
        currentCourseId={snapshot.currentCourseId}
        currentDocId={snapshot.currentDocId}
        openFlagCount={snapshot.openFlagCount}
        mobileOpen={snapshot.mobileOpen}
        onCloseMobile={closeMobileWorkspaceMenu}
        onOpenUpload={
          snapshot.hasUploadHandler ? triggerCurrentUpload : undefined
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
