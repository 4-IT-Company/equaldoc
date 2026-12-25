"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import {
  DEMO_ACCOUNTS,
  getDemoSession,
  getDemoSessionSnapshot,
  saveDemoSession,
  subscribeDemoSession,
  syncAuthSessionFromServer,
  type DemoAccount,
  type DemoSession,
} from "@/lib/demo-auth";

/**
 * Resolves the active EqualDoc session cleanly across SSR, initial hydration, and
 * client navigation without flashing a default role badge during hard reloads.
 */
export function useWorkspaceSession(params: {
  initialSession?: DemoSession | null;
  defaultSession: DemoSession;
  syncOnMount?: boolean;
}): { session: DemoSession; isSessionResolved: boolean } {
  const { initialSession, defaultSession, syncOnMount = true } = params;

  const rawSession = useSyncExternalStore(
    subscribeDemoSession,
    getDemoSessionSnapshot,
    () => null
  );

  useEffect(() => {
    if (!syncOnMount) return;
    if (initialSession) {
      const existing = getDemoSession();
      if (
        !existing ||
        existing.user.id !== initialSession.user.id ||
        existing.role !== initialSession.role
      ) {
        saveDemoSession(initialSession);
      }
      return;
    }
    void syncAuthSessionFromServer();
  }, [initialSession, syncOnMount]);

  const session = useMemo<DemoSession>(() => {
    if (rawSession) {
      try {
        const parsed = JSON.parse(rawSession) as DemoSession;
        if (
          !initialSession ||
          (parsed.user.id === initialSession.user.id &&
            parsed.role === initialSession.role)
        ) {
          return parsed;
        }
      } catch {
        // Fallback below
      }
    }
    return initialSession ?? defaultSession;
  }, [rawSession, initialSession, defaultSession]);

  return {
    session,
    isSessionResolved: Boolean(rawSession) || Boolean(initialSession),
  };
}

export function getDefaultDemoSession(accountIndex = 0): DemoSession {
  const acc: DemoAccount = DEMO_ACCOUNTS[accountIndex] ?? DEMO_ACCOUNTS[0];
  return {
    user: {
      id: acc.id,
      email: acc.email,
      full_name: acc.fullName,
      created_at: "2026-01-01T00:00:00.000Z",
    },
    role: acc.role,
    roleLabel: acc.roleLabel,
    workspaceMode: acc.workspaceMode,
    isSimulated: true,
    isDemoAccount: true,
    signedInAt: "2026-01-01T00:00:00.000Z",
  };
}
