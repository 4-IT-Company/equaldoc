"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  BookOpen,
  ClipboardCheck,
  Flag,
  FolderKanban,
  PanelLeftClose,
  PanelLeftOpen,
  Upload,
  Users,
  X,
} from "lucide-react";
import { LogoPlaceholder } from "@/components/brand/LogoPlaceholder";
import {
  DesktopSidebar,
  MobileSidebarDrawer,
  Sidebar,
  SidebarLink,
  useSidebar,
  type SidebarLinkItem,
} from "@/components/ui/sidebar";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

const SIDEBAR_EASE = [0.22, 1, 0.36, 1] as const;

export type LockedSidebarNavId = "review" | "reader" | "flags" | "members";

export interface WorkspaceSidebarProps {
  activeNav: "courses" | LockedSidebarNavId;
  currentCourseId?: string;
  currentDocId?: string;
  openFlagCount?: number;
  allowStaffTools?: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onOpenUpload?: () => void;
  onLockedNav?: (navId: LockedSidebarNavId) => void;
}

function SidebarInnerContent({
  activeNav,
  currentCourseId,
  currentDocId,
  openFlagCount,
  allowStaffTools = true,
  onCloseMobile,
  onOpenUpload,
  onLockedNav,
  isMobileDrawer = false,
}: Required<
  Pick<
    WorkspaceSidebarProps,
    "activeNav" | "currentCourseId" | "currentDocId" | "openFlagCount"
  >
> &
  Pick<
    WorkspaceSidebarProps,
    "allowStaffTools" | "onCloseMobile" | "onOpenUpload" | "onLockedNav"
  > & {
    isMobileDrawer?: boolean;
  }) {
  const { open, toggleOpen } = useSidebar();
  const shouldReduceMotion = useReducedMotion();
  const isExpanded = isMobileDrawer || open;

  const expandedCardRef = useRef<HTMLDivElement>(null);
  const collapsedCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (expandedCardRef.current) {
      expandedCardRef.current.inert = !isExpanded;
    }
    if (collapsedCardRef.current) {
      collapsedCardRef.current.inert = isExpanded;
    }
  }, [isExpanded]);

  const hasActiveCourse = Boolean(currentCourseId);
  const hasActiveDoc = Boolean(currentCourseId && currentDocId);
  const uploadHref = hasActiveCourse
    ? ROUTES.courseUpload(currentCourseId)
    : ROUTES.courses;

  const navItems: SidebarLinkItem[] = [
    {
      id: "courses",
      label: "Courses",
      href: ROUTES.courses,
      icon: (
        <FolderKanban
          aria-hidden="true"
          className={cn(
            "h-4 w-4 shrink-0 transition-colors",
            activeNav === "courses" ? "text-[#0B5D6B]" : "text-[#5C646D]"
          )}
        />
      ),
    },
    ...(allowStaffTools
      ? [
          {
            id: "review",
            label: "Review Queue",
            href: hasActiveDoc
              ? ROUTES.documentReview(currentCourseId, currentDocId)
              : ROUTES.courses,
            lockedReason: !hasActiveDoc
              ? "Add or upload a lecture deck first"
              : undefined,
            onLockedClick: !hasActiveDoc
              ? () => onLockedNav?.("review")
              : undefined,
            icon: (
              <ClipboardCheck
                aria-hidden="true"
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  activeNav === "review" ? "text-[#0B5D6B]" : "text-[#5C646D]"
                )}
              />
            ),
          } satisfies SidebarLinkItem,
        ]
      : []),
    {
      id: "reader",
      label: "Accessible Reader",
      href: hasActiveDoc
        ? ROUTES.documentRead(currentCourseId, currentDocId)
        : ROUTES.courses,
      lockedReason: !hasActiveDoc
        ? "Add or upload a lecture deck first"
        : undefined,
      onLockedClick: !hasActiveDoc
        ? () => onLockedNav?.("reader")
        : undefined,
      icon: (
        <BookOpen
          aria-hidden="true"
          className={cn(
            "h-4 w-4 shrink-0 transition-colors",
            activeNav === "reader" ? "text-[#0B5D6B]" : "text-[#5C646D]"
          )}
        />
      ),
    },
    {
      id: "flags",
      label: "Student Flags",
      href: hasActiveCourse
        ? ROUTES.courseFlags(currentCourseId)
        : ROUTES.courses,
      lockedReason: !hasActiveCourse
        ? "Create a course or load a demo first"
        : undefined,
      onLockedClick: !hasActiveCourse
        ? () => onLockedNav?.("flags")
        : undefined,
      icon: (
        <Flag
          aria-hidden="true"
          className={cn(
            "h-4 w-4 shrink-0 transition-colors",
            activeNav === "flags" ? "text-[#0B5D6B]" : "text-[#5C646D]"
          )}
        />
      ),
      badge: openFlagCount,
    },
    {
      id: "members",
      label: "Members & Access",
      href: hasActiveCourse
        ? ROUTES.courseMembers(currentCourseId)
        : ROUTES.courses,
      lockedReason: !hasActiveCourse
        ? "Create a course or load a demo first"
        : undefined,
      onLockedClick: !hasActiveCourse
        ? () => onLockedNav?.("members")
        : undefined,
      icon: (
        <Users
          aria-hidden="true"
          className={cn(
            "h-4 w-4 shrink-0 transition-colors",
            activeNav === "members" ? "text-[#0B5D6B]" : "text-[#5C646D]"
          )}
        />
      ),
    },
  ];

  const handleCollapsedUploadClick = () => {
    onCloseMobile?.();
    onOpenUpload?.();
  };

  return (
    <div className="flex h-full flex-col justify-between bg-white px-3.5 py-5">
      <div>
        {/* Brand Header (Fixed 48px left logo rail — wordmark fades & slides smoothly without wrapping) */}
        <div className="flex items-center justify-between">
          <Link
            href={ROUTES.home}
            aria-label="EqualDoc home"
            className="inline-flex min-w-0 items-center rounded-[10px] py-1 transition-opacity hover:opacity-85"
          >
            <span className="flex w-12 shrink-0 items-center justify-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#0B5D6B]/15 bg-[#F7F5F0]">
                <LogoPlaceholder size={24} />
              </span>
            </span>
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
                      x: { duration: 0.22, ease: SIDEBAR_EASE },
                      width: { duration: 0.28, ease: SIDEBAR_EASE },
                    }
              }
              aria-hidden={!isExpanded ? true : undefined}
              className="overflow-hidden text-[1.25rem] font-bold tracking-[-0.03em] whitespace-nowrap text-[#16181A]"
            >
              EqualDoc
            </motion.span>
          </Link>

          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="flex min-h-[2.5rem] min-w-[2.5rem] cursor-pointer items-center justify-center rounded-[8px] text-[#5C646D] hover:bg-[#F7F5F0] lg:hidden"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation List + Explicit Open/Close Toggle Right Next to "MENU" */}
        <nav
          aria-label="Workspace"
          data-tour={isMobileDrawer ? undefined : "sidebar-nav"}
          className="mt-7"
        >
          <div className="flex min-h-[1.875rem] items-center justify-between">
            <motion.p
              initial={false}
              animate={{
                opacity: isExpanded ? 1 : 0,
                x: isExpanded ? 0 : -6,
                width: isExpanded ? "auto" : 0,
              }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.01 }
                  : {
                      opacity: { duration: isExpanded ? 0.2 : 0.1 },
                      width: { duration: 0.26, ease: SIDEBAR_EASE },
                    }
              }
              aria-hidden={!isExpanded ? true : undefined}
              className="overflow-hidden pl-3.5 text-[0.6875rem] font-semibold tracking-[0.08em] whitespace-nowrap text-[#5C646D] uppercase"
            >
              Menu
            </motion.p>

            {/* Desktop explicit collapse/expand button right beside "MENU" (centers neatly in 48px rail when collapsed) */}
            {!isMobileDrawer && (
              <div
                className={cn(
                  "flex items-center justify-center transition-[width] duration-200",
                  isExpanded ? "w-8 pr-1" : "w-12"
                )}
              >
                <button
                  type="button"
                  onClick={toggleOpen}
                  aria-label={isExpanded ? "Collapse sidebar" : "Expand sidebar"}
                  title={isExpanded ? "Collapse sidebar" : "Expand sidebar"}
                  className="group/toggle relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-[7px] text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#0B5D6B]"
                >
                  {isExpanded ? (
                    <PanelLeftClose aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <PanelLeftOpen aria-hidden="true" className="h-4 w-4" />
                  )}
                  {!isExpanded && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-full z-50 ml-3 translate-x-1 whitespace-nowrap rounded-[8px] bg-[#16181A] px-2.5 py-1.5 text-[0.75rem] font-semibold text-white opacity-0 shadow-[0_10px_24px_-6px_rgba(22,24,26,0.32)] transition-all duration-150 group-hover/toggle:translate-x-0 group-hover/toggle:opacity-100 group-focus-visible/toggle:translate-x-0 group-focus-visible/toggle:opacity-100"
                    >
                      Expand sidebar
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          <ul className="mt-2.5 space-y-1">
            {navItems.map((item) => (
              <li key={item.id}>
                <SidebarLink
                  link={item}
                  isActive={item.id === activeNav}
                  forceExpanded={isMobileDrawer}
                  onClick={isMobileDrawer ? onCloseMobile : undefined}
                />
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {/* Bottom Quick-Action Card (Hidden when viewing an Official course as Volunteer or Student Reader) */}
      {allowStaffTools && (!hasActiveCourse || Boolean(onOpenUpload)) && (
        <div className="group/upload relative mt-6">
        <motion.div
          initial={false}
          animate={{
            width: isMobileDrawer ? "100%" : isExpanded ? 224 : 48,
            height: isMobileDrawer || isExpanded ? "auto" : 48,
            borderRadius: isExpanded ? 16 : 12,
          }}
          transition={
            shouldReduceMotion
              ? { duration: 0.01 }
              : { duration: 0.32, ease: SIDEBAR_EASE }
          }
          className="relative overflow-hidden bg-[#0B5D6B] text-white shadow-[0_14px_28px_-10px_rgba(11,93,107,0.45)]"
        >
          {/* Expanded layout stays mounted at locked 208px width so opening/closing never unmounts or jumps */}
          <motion.div
            ref={expandedCardRef}
            initial={false}
            animate={{
              opacity: isExpanded ? 1 : 0,
              y: isExpanded ? 0 : 6,
            }}
            transition={
              shouldReduceMotion
                ? { duration: 0.01 }
                : {
                    opacity: {
                      duration: isExpanded ? 0.22 : 0.11,
                      delay: isExpanded ? 0.06 : 0,
                      ease: SIDEBAR_EASE,
                    },
                    y: { duration: 0.26, ease: SIDEBAR_EASE },
                  }
            }
            aria-hidden={!isExpanded}
            className={cn(
              isMobileDrawer ? "w-full p-4" : "w-[224px] p-4",
              !isExpanded && "pointer-events-none"
            )}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white/15">
              <Upload aria-hidden="true" className="h-4.5 w-4.5 text-white" />
            </div>
            <h2 className="mt-3 text-[0.9375rem] font-bold tracking-[-0.01em] whitespace-nowrap text-white">
              Remediate New Deck
            </h2>
            <p className="mt-1 text-[0.75rem] leading-[1.45] text-white/85">
              Upload .pptx or .pdf lecture slides for accessibility checks.
            </p>
            {onOpenUpload ? (
              <button
                type="button"
                tabIndex={!isExpanded ? -1 : undefined}
                onClick={handleCollapsedUploadClick}
                className="mt-3.5 inline-flex min-h-[2.5rem] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-white px-3 py-2 text-[0.8125rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#F7F5F0]"
              >
                <span>Upload Slides</span>
                <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              </button>
            ) : (
              <Link
                href={uploadHref}
                tabIndex={!isExpanded ? -1 : undefined}
                onClick={onCloseMobile}
                className="mt-3.5 inline-flex min-h-[2.5rem] w-full items-center justify-center gap-1.5 rounded-[10px] bg-white px-3 py-2 text-[0.8125rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#F7F5F0]"
              >
                <span>Upload Slides</span>
                <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            )}
          </motion.div>

          {/* Collapsed 48x48 Upload squircle stays anchored top-left & crossfades cleanly */}
          {!isMobileDrawer && (
            <motion.div
              ref={collapsedCardRef}
              initial={false}
              animate={{
                opacity: isExpanded ? 0 : 1,
                scale: isExpanded ? 0.82 : 1,
              }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.01 }
                  : {
                      opacity: {
                        duration: isExpanded ? 0.11 : 0.2,
                        delay: isExpanded ? 0 : 0.08,
                        ease: SIDEBAR_EASE,
                      },
                      scale: { duration: 0.24, ease: SIDEBAR_EASE },
                    }
              }
              aria-hidden={isExpanded}
              className={cn(
                "absolute top-0 left-0 flex h-12 w-12 items-center justify-center",
                isExpanded && "pointer-events-none"
              )}
            >
              {onOpenUpload ? (
                <button
                  type="button"
                  tabIndex={isExpanded ? -1 : undefined}
                  onClick={handleCollapsedUploadClick}
                  aria-label="Upload lecture slides"
                  className="peer flex h-12 w-12 cursor-pointer items-center justify-center text-white transition-colors hover:bg-[#084853]"
                >
                  <Upload aria-hidden="true" className="h-4.5 w-4.5" />
                </button>
              ) : (
                <Link
                  href={uploadHref}
                  tabIndex={isExpanded ? -1 : undefined}
                  aria-label="Upload lecture slides"
                  className="peer flex h-12 w-12 items-center justify-center text-white transition-colors hover:bg-[#084853]"
                >
                  <Upload aria-hidden="true" className="h-4.5 w-4.5" />
                </Link>
              )}
            </motion.div>
          )}
        </motion.div>

        {/* Hover tooltip rendered outside overflow-hidden container when collapsed */}
        {!isExpanded && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-[8px] bg-[#16181A] px-2.5 py-1.5 text-[0.75rem] font-semibold text-white opacity-0 shadow-[0_10px_24px_-6px_rgba(22,24,26,0.32)] transition-all duration-150 group-hover/upload:translate-x-0 group-hover/upload:opacity-100 group-focus-within/upload:translate-x-0 group-focus-within/upload:opacity-100"
          >
            Upload Slides
          </span>
        )}
        </div>
      )}
    </div>
  );
}

export function WorkspaceSidebar({
  activeNav,
  currentCourseId = "",
  currentDocId = "",
  openFlagCount = 0,
  allowStaffTools = true,
  mobileOpen = false,
  onCloseMobile,
  onOpenUpload,
  onLockedNav,
}: WorkspaceSidebarProps) {
  return (
    <Sidebar>
      {/* Desktop Collapsible Left Sidebar (252px <-> 76px Mini-Rail) */}
      <DesktopSidebar expandedWidth={252} collapsedWidth={76}>
        <SidebarInnerContent
          activeNav={activeNav}
          currentCourseId={currentCourseId}
          currentDocId={currentDocId}
          openFlagCount={openFlagCount}
          allowStaffTools={allowStaffTools}
          onCloseMobile={onCloseMobile}
          onOpenUpload={onOpenUpload}
          onLockedNav={onLockedNav}
        />
      </DesktopSidebar>

      {/* Mobile Animated Slide-In Drawer */}
      <MobileSidebarDrawer
        mobileOpen={mobileOpen}
        onCloseMobile={onCloseMobile}
      >
        <SidebarInnerContent
          activeNav={activeNav}
          currentCourseId={currentCourseId}
          currentDocId={currentDocId}
          openFlagCount={openFlagCount}
          allowStaffTools={allowStaffTools}
          onCloseMobile={onCloseMobile}
          onOpenUpload={onOpenUpload}
          onLockedNav={onLockedNav}
          isMobileDrawer
        />
      </MobileSidebarDrawer>
    </Sidebar>
  );
}
