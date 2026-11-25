"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useReducedMotion,
} from "framer-motion";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "equadoc_sidebar_open";
const CHANGE_EVENT = "equadoc-sidebar-open-change";

function subscribeSidebarOpen(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(CHANGE_EVENT, handler);
  };
}

function getSidebarOpenSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

function writeSidebarOpen(nextOpen: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(nextOpen));
  } catch {
    // Ignore storage quota / private mode errors
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export interface SidebarLinkItem {
  id: string;
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: number;
  lockedReason?: string;
  onLockedClick?: () => void;
}

interface SidebarContextProps {
  open: boolean;
  setOpen: (next: boolean | ((prev: boolean) => boolean)) => void;
  toggleOpen: () => void;
  animate: boolean;
}

const SidebarContext = createContext<SidebarContextProps | undefined>(
  undefined
);

export function useSidebar(): SidebarContextProps {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
}

export function SidebarProvider({
  children,
  open: openProp,
  setOpen: setOpenProp,
  animate = true,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) {
  const persistedOpen = useSyncExternalStore(
    subscribeSidebarOpen,
    getSidebarOpenSnapshot,
    () => true
  );

  const open = openProp !== undefined ? openProp : persistedOpen;

  const setOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      if (setOpenProp) {
        setOpenProp(next);
        return;
      }
      const current = getSidebarOpenSnapshot();
      const resolved = typeof next === "function" ? next(current) : next;
      writeSidebarOpen(resolved);
    },
    [setOpenProp]
  );

  const toggleOpen = useCallback(() => {
    setOpen((prev) => !prev);
  }, [setOpen]);

  return (
    <MotionConfig reducedMotion="user">
      <SidebarContext.Provider value={{ open, setOpen, toggleOpen, animate }}>
        {children}
      </SidebarContext.Provider>
    </MotionConfig>
  );
}

export function Sidebar({
  children,
  open,
  setOpen,
  animate,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) {
  const existing = useContext(SidebarContext);
  if (existing && open === undefined && setOpen === undefined) {
    return <>{children}</>;
  }
  return (
    <SidebarProvider open={open} setOpen={setOpen} animate={animate}>
      {children}
    </SidebarProvider>
  );
}

export function DesktopSidebar({
  className,
  children,
  expandedWidth = 236,
  collapsedWidth = 76,
}: {
  className?: string;
  children: React.ReactNode;
  expandedWidth?: number;
  collapsedWidth?: number;
}) {
  const { open, animate } = useSidebar();
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.aside
      aria-label="Primary workspace navigation"
      initial={false}
      animate={{
        width: animate ? (open ? expandedWidth : collapsedWidth) : expandedWidth,
      }}
      transition={
        shouldReduceMotion
          ? { duration: 0.01 }
          : { duration: 0.32, ease: [0.22, 1, 0.36, 1] }
      }
      className={cn(
        "hidden shrink-0 border-r border-[#E4E2DC] bg-white lg:block",
        className
      )}
    >
      <div className="sticky top-0 h-dvh">{children}</div>
    </motion.aside>
  );
}

export function MobileSidebarDrawer({
  mobileOpen,
  onCloseMobile,
  children,
}: {
  mobileOpen: boolean;
  onCloseMobile?: () => void;
  children: React.ReactNode;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.05 : 0.22 }}
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[#16181A]/40 backdrop-blur-[1px]"
          />
          <motion.aside
            aria-label="Mobile workspace navigation"
            initial={shouldReduceMotion ? { opacity: 0 } : { x: "-100%" }}
            animate={shouldReduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { x: "-100%" }}
            transition={
              shouldReduceMotion
                ? { duration: 0.1 }
                : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
            }
            className="relative z-10 h-full w-[264px] max-w-[82vw] border-r border-[#E4E2DC] bg-white shadow-xl"
          >
            {children}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function SidebarLink({
  link,
  isActive,
  forceExpanded = false,
  onClick,
  className,
}: {
  link: SidebarLinkItem;
  isActive: boolean;
  forceExpanded?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const { open, animate } = useSidebar();
  const shouldReduceMotion = useReducedMotion();
  const isExpanded = forceExpanded || !animate || open;
  const isLocked = typeof link.onLockedClick === "function";

  const sharedClassName = cn(
    "group/sidebar relative flex min-h-[2.75rem] w-full items-center rounded-[10px] py-2 pr-3 pl-0 text-left text-[0.875rem] transition-colors",
    isActive
      ? "font-semibold text-[#0B5D6B]"
      : isLocked
        ? "cursor-pointer font-medium text-[#7B838B] hover:bg-[#F7F5F0] hover:text-[#16181A]"
        : "font-medium text-[#5C646D] hover:bg-[#F7F5F0] hover:text-[#16181A]",
    className
  );

  const linkInnerContent = (
    <>
      {/* Smooth sliding active indicator pill */}
      {isActive && (
        <motion.span
          layoutId={forceExpanded ? undefined : "equadoc-sidebar-active-pill"}
          aria-hidden="true"
          transition={
            shouldReduceMotion
              ? { duration: 0.01 }
              : { type: "spring", stiffness: 380, damping: 32 }
          }
          className={cn(
            "absolute inset-0 rounded-[10px] bg-[#E6F2F4]",
            isExpanded && "border-l-[3px] border-l-[#0B5D6B]"
          )}
        />
      )}

      {/* Fixed-width left icon rail (48px) so icons NEVER jump horizontally on open/close */}
      <span className="relative z-10 flex w-12 shrink-0 items-center justify-center">
        <span
          className={cn(
            "relative flex items-center justify-center",
            isLocked && "opacity-75"
          )}
        >
          {link.icon}
          {/* Compact red notification dot fades in smoothly when collapsed */}
          <motion.span
            aria-hidden="true"
            initial={false}
            animate={{
              opacity:
                !isExpanded && typeof link.badge === "number" && link.badge > 0
                  ? 1
                  : 0,
              scale:
                !isExpanded && typeof link.badge === "number" && link.badge > 0
                  ? 1
                  : 0.4,
            }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.16 }}
            className="pointer-events-none absolute -top-1 -right-1 h-2 w-2 rounded-full bg-[#DC2626] ring-2 ring-white"
          />
        </span>
      </span>

      {/* Animated text label + badge: fades & slides horizontally into the icon with zero vertical wrapping */}
      <motion.span
        initial={false}
        animate={{
          opacity: isExpanded ? 1 : 0,
          x: isExpanded ? 0 : -8,
          width: isExpanded ? "auto" : 0,
        }}
        transition={
          shouldReduceMotion
            ? { duration: 0.01 }
            : {
                opacity: { duration: isExpanded ? 0.2 : 0.12 },
                x: { duration: isExpanded ? 0.24 : 0.14, ease: [0.22, 1, 0.36, 1] },
                width: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
              }
        }
        aria-hidden={!isExpanded ? true : undefined}
        className="relative z-10 flex min-w-0 flex-1 items-center justify-between gap-2 overflow-hidden whitespace-nowrap"
      >
        <span className="truncate transition-transform duration-150 group-hover/sidebar:translate-x-0.5">
          {link.label}
        </span>

        {isLocked ? (
          <Lock
            aria-hidden="true"
            className="h-3 w-3 shrink-0 text-[#8C939B]"
          />
        ) : (
          typeof link.badge === "number" &&
          link.badge > 0 && (
            <span className="inline-flex min-w-[1.375rem] shrink-0 items-center justify-center rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[0.6875rem] font-bold text-white">
              {link.badge}
            </span>
          )
        )}
      </motion.span>

      {/* Floating right-edge tooltip when collapsed to 76px mini-rail */}
      {!isExpanded && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-full z-50 ml-3 translate-x-1 whitespace-nowrap rounded-[8px] bg-[#16181A] px-2.5 py-1.5 text-[0.75rem] font-semibold text-white opacity-0 shadow-[0_10px_24px_-6px_rgba(22,24,26,0.32)] transition-all duration-150 group-hover/sidebar:translate-x-0 group-hover/sidebar:opacity-100 group-focus-visible/sidebar:translate-x-0 group-focus-visible/sidebar:opacity-100"
        >
          {link.label}
          {isLocked
            ? " (Requires deck)"
            : typeof link.badge === "number" && link.badge > 0
              ? ` (${link.badge})`
              : ""}
        </span>
      )}
    </>
  );

  if (isLocked) {
    return (
      <button
        type="button"
        aria-disabled="true"
        aria-label={
          !isExpanded
            ? `${link.label} — ${link.lockedReason ?? "Add a deck first"}`
            : `${link.label} (${link.lockedReason ?? "Add a deck first"})`
        }
        onClick={() => {
          link.onLockedClick?.();
          onClick?.();
        }}
        className={sharedClassName}
      >
        {linkInnerContent}
      </button>
    );
  }

  return (
    <Link
      href={link.href}
      aria-current={isActive ? "page" : undefined}
      aria-label={
        !isExpanded
          ? `${link.label}${typeof link.badge === "number" && link.badge > 0 ? ` (${link.badge} open)` : ""}`
          : undefined
      }
      onClick={onClick}
      className={sharedClassName}
    >
      {linkInnerContent}
    </Link>
  );
}
