"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import {
  DEMO_ACCOUNTS,
  buildSessionFromAccount,
  getDemoAccountByRole,
  saveDemoSession,
  signInWithSupabaseDemoPersona,
  type DemoAccount,
  type DemoSession,
} from "@/lib/demo-auth";
import {
  clearClientWorkspaceCache,
  syncWorkspaceFromServer,
} from "@/lib/demo-store";
import { canUseDemoSwitcher } from "@/lib/rbac";
import { ROUTES } from "@/lib/routes";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { CourseRole } from "@/types/database";

export interface DemoRoleSwitcherProps {
  session: DemoSession;
  activeRole?: CourseRole;
  variant?: "header" | "panel";
  className?: string;
}

/**
 * Shared Demo Role Switcher (`TA | Volunteer | Reader | Lecturer`).
 * Renders interactive persona buttons ONLY for authorized demo sessions/accounts;
 * personal self-registered accounts receive a read-only role badge so UI matches
 * server-side anti-escalation guardrails.
 */
export function DemoRoleSwitcher({
  session,
  activeRole,
  variant = "header",
  className,
}: DemoRoleSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [switchingRole, setSwitchingRole] = useState<CourseRole | null>(null);
  const switcherAllowed = canUseDemoSwitcher(session);
  const currentRole = switcherAllowed
    ? session.role
    : (activeRole ?? session.role);

  if (!switcherAllowed) {
    if (variant === "panel") {
      return null;
    }
    const roleMeta = getDemoAccountByRole(currentRole);
    return (
      <span
        aria-label={`Current course role: ${roleMeta.roleLabel}`}
        className={cn(
          "inline-flex min-h-[2rem] items-center gap-1.5 rounded-[9px] border border-[#E4E2DC] bg-[#FAF9F5] px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A]",
          className
        )}
      >
        <ShieldCheck
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-[#0B5D6B]"
        />
        <span>{roleMeta.roleBadge}</span>
      </span>
    );
  }

  const handleRoleSwitch = async (account: DemoAccount) => {
    if (switchingRole) return;
    if (isSupabaseConfigured()) {
      setSwitchingRole(account.role);
      try {
        clearClientWorkspaceCache();
        await signInWithSupabaseDemoPersona(account.role);
        const syncedState = await syncWorkspaceFromServer();
        const routeCourseMatch = pathname?.match(/^\/courses\/([^/]+)/);
        const routeCourseId = routeCourseMatch?.[1];
        if (routeCourseId && routeCourseId !== "calc-2") {
          const isEnrolledInCurrentCourse = Boolean(
            syncedState?.customCourses.some((c) => c.id === routeCourseId)
          );
          if (!isEnrolledInCurrentCourse) {
            router.push(`${ROUTES.courses}?roleSwitched=${account.role}`);
            return;
          }
        }
        router.refresh();
        return;
      } catch {
        // Fallback only for offline simulated sessions
        if (!session.isSimulated) {
          return;
        }
      } finally {
        setSwitchingRole(null);
      }
    }
    saveDemoSession(buildSessionFromAccount(account));
  };

  if (variant === "panel") {
    return (
      <div
        role="group"
        aria-label="Switch demo role"
        className={cn(
          "mt-1.5 flex flex-wrap items-center gap-1 sm:flex-nowrap",
          className
        )}
      >
        {DEMO_ACCOUNTS.map((account) => {
          const isCurrent = currentRole === account.role;
          const isBusy = switchingRole === account.role;
          return (
            <button
              key={account.role}
              type="button"
              disabled={Boolean(switchingRole)}
              aria-pressed={isCurrent}
              onClick={() => void handleRoleSwitch(account)}
              className={cn(
                "inline-flex min-h-[1.875rem] flex-auto cursor-pointer items-center justify-center gap-1 rounded-[7px] px-2 py-1 text-[0.6875rem] font-semibold whitespace-nowrap transition-colors disabled:opacity-60",
                isCurrent
                  ? "bg-[#0B5D6B] text-white"
                  : "bg-[#F7F5F0] text-[#5C646D] hover:bg-[#E6F2F4] hover:text-[#0B5D6B]"
              )}
            >
              {isBusy && (
                <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
              )}
              <span>{account.roleBadge}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Demo role switcher"
      className={cn(
        "flex items-center rounded-[9px] border border-[#E4E2DC] bg-[#FAF9F5] p-0.5",
        className
      )}
    >
      {DEMO_ACCOUNTS.map((account) => {
        const isCurrent = currentRole === account.role;
        const isBusy = switchingRole === account.role;
        return (
          <button
            key={account.role}
            type="button"
            disabled={Boolean(switchingRole)}
            aria-pressed={isCurrent}
            onClick={() => void handleRoleSwitch(account)}
            className={cn(
              "inline-flex min-h-[2rem] cursor-pointer items-center gap-1 rounded-[7px] px-2 py-1 text-[0.6875rem] font-semibold transition-colors disabled:opacity-60",
              isCurrent
                ? "bg-[#0B5D6B] text-white"
                : "text-[#5C646D] hover:text-[#16181A]"
            )}
          >
            {isBusy && (
              <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
            )}
            <span>{account.roleBadge}</span>
          </button>
        );
      })}
    </div>
  );
}
