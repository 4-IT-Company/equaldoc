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
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Flag,
  GraduationCap,
  HeartHandshake,
  Lock,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { DemoRoleSwitcher } from "@/components/courses/DemoRoleSwitcher";
import { UploadDeckModal } from "@/components/courses/UploadDeckModal";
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
  getCourseRoleCapabilities,
  resolveClientCourseRole,
} from "@/lib/rbac";
import {
  getRolePermissionSummary,
  type CourseCardItem,
  type CourseDocumentItem,
  type CourseFlagItem,
  type CourseMemberItem,
} from "@/lib/mock-data";
import {
  addCourseMemberInStore,
  recordUploadedDocumentInStore,
  removeCourseMemberInStore,
  selectCourseById,
  selectDocumentsByCourseId,
  selectFlagsByCourseId,
  selectMembersByCourseId,
  updateCourseMemberRoleInStore,
  updateCourseMetaInStore,
  useSyncedCourseWorkspace,
} from "@/lib/demo-store";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import type { CourseRole, WorkspaceMode } from "@/types/database";

type RoleFilter = "all" | "staff" | "volunteer" | "student";

export interface CourseMembersClientProps {
  course: CourseCardItem;
  documents: readonly CourseDocumentItem[];
  initialMembers: readonly CourseMemberItem[];
  initialFlags?: readonly CourseFlagItem[];
  openFlagCount: number;
  initialSession?: DemoSession | null;
}

const DEFAULT_SESSION: DemoSession = getDefaultDemoSession(0);

const ROLE_OPTIONS: readonly {
  value: CourseRole;
  label: string;
  hint: string;
}[] = [
  {
    value: "assistant",
    label: "Teaching Assistant",
    hint: "Upload slide decks, verify Temml MathML, and publish.",
  },
  {
    value: "volunteer",
    label: "Peer Volunteer",
    hint: "Draft technical alt-text and resolve student flags.",
  },
  {
    value: "student",
    label: "Student Reader",
    hint: "Read HTML5 + MathML slides and flag unclear elements.",
  },
  {
    value: "lecturer",
    label: "Course Lecturer",
    hint: "Full classroom governance, invite codes, and publishing.",
  },
] as const;

function getRoleLabel(role: CourseRole): string {
  switch (role) {
    case "lecturer":
      return "Course Lecturer";
    case "assistant":
      return "Teaching Assistant";
    case "volunteer":
      return "Peer Volunteer";
    case "student":
      return "Student Reader";
  }
}

function deriveInitials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Prof\.|Ir\.)\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "EQ";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function CourseMembersClient({
  course: initialCourse,
  documents: initialDocuments,
  initialMembers,
  initialFlags = [],
  openFlagCount: initialOpenFlagCount,
  initialSession = null,
}: CourseMembersClientProps) {
  const router = useRouter();
  const mainRef = useRef<HTMLElement>(null);
  const inviteDialogRef = useRef<HTMLDialogElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const shouldReduceMotion = useWorkspaceReducedMotion();

  useWorkspaceEntrance(mainRef);

  const { session } = useWorkspaceSession({
    initialSession,
    defaultSession: DEFAULT_SESSION,
  });

  const workspaceState = useSyncedCourseWorkspace({
    course: initialCourse,
    documents: initialDocuments,
    flags: initialFlags,
    members: initialMembers,
  });
  const course = useMemo(
    () => selectCourseById(workspaceState, initialCourse.id, initialCourse),
    [workspaceState, initialCourse]
  );
  const documents = useMemo(
    () => selectDocumentsByCourseId(workspaceState, course.id, initialDocuments),
    [workspaceState, course.id, initialDocuments]
  );
  const members = useMemo(
    () => selectMembersByCourseId(workspaceState, course.id, initialMembers),
    [workspaceState, course.id, initialMembers]
  );
  const openFlagCount = useMemo(() => {
    const storedFlags = workspaceState.flagsByCourseId[course.id];
    if (!storedFlags) return initialOpenFlagCount;
    return selectFlagsByCourseId(workspaceState, course.id, initialFlags).filter(
      (f) => f.status === "open"
    ).length;
  }, [workspaceState, course.id, initialOpenFlagCount, initialFlags]);

  const inviteCode = course.inviteCode;
  const workspaceMode = course.workspaceMode;
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [statusAnnouncement, setStatusAnnouncement] = useState<string | null>(
    null
  );
  const [statusTone, setStatusTone] = useState<"success" | "error">("success");

  // Add Member Modal Form State
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<CourseRole>("volunteer");
  const [inviteError, setInviteError] = useState<string | null>(null);
  // Which field the current validation error belongs to, for aria-invalid.
  const inviteErrorField: "name" | "email" | null = !inviteError
    ? null
    : /full name/i.test(inviteError)
      ? "name"
      : /email/i.test(inviteError)
        ? "email"
        : null;
  const [isInviting, setIsInviting] = useState(false);

  const effectiveRole = resolveClientCourseRole({
    session,
    courseMembers: members,
  });
  const isCourseCreator =
    Boolean(course.createdBy) && course.createdBy === session.user.id;
  const caps = getCourseRoleCapabilities(
    effectiveRole,
    course.workspaceMode,
    isCourseCreator
  );
  const allowUpload = caps.canUpload;
  const canManageAccess = caps.canManageMembers;
  const canSwitchWorkspaceMode = caps.canChangeWorkspaceMode;
  const assignableRoleOptions =
    effectiveRole === "lecturer"
      ? ROLE_OPTIONS
      : ROLE_OPTIONS.filter(
          (opt) => opt.value === "volunteer" || opt.value === "student"
        );

  // Native <dialog> lifecycle for Add Course Member modal
  useEffect(() => {
    const dialog = inviteDialogRef.current;
    if (!dialog) return;

    if (isInviteOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isInviteOpen]);

  useEffect(() => {
    const dialog = inviteDialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      setIsInviteOpen(false);
      setInviteError(null);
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

  const counts = useMemo(() => {
    let staff = 0;
    let volunteer = 0;
    let student = 0;
    for (const member of members) {
      if (member.role === "lecturer" || member.role === "assistant") staff += 1;
      else if (member.role === "volunteer") volunteer += 1;
      else student += 1;
    }
    return {
      all: members.length,
      staff,
      volunteer,
      student,
    };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((member) => {
      if (
        roleFilter === "staff" &&
        member.role !== "lecturer" &&
        member.role !== "assistant"
      ) {
        return false;
      }
      if (roleFilter === "volunteer" && member.role !== "volunteer") {
        return false;
      }
      if (roleFilter === "student" && member.role !== "student") {
        return false;
      }
      if (!q) return true;
      return (
        member.fullName.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        getRoleLabel(member.role).toLowerCase().includes(q)
      );
    });
  }, [members, roleFilter, searchQuery]);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode);
    } catch {
      // Clipboard fallback
    }
    setCopiedCode(true);
    setStatusAnnouncement(`Copied classroom invite code ${inviteCode}.`);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleRotateCode = async () => {
    if (!canManageAccess) return;
    const prefix = inviteCode.slice(0, 4).toUpperCase();
    const numeric = Number.parseInt(inviteCode.slice(4), 10);
    const nextNum = Number.isNaN(numeric) ? 27 : ((numeric - 21 + 1) % 79) + 21;
    const rotated = `${prefix}${nextNum}`;
    const res = await updateCourseMetaInStore(course.id, { inviteCode: rotated });
    if (!res.ok) {
      setStatusTone("error");
      setStatusAnnouncement(
        res.error ?? "Could not rotate invite code in database."
      );
      return;
    }
    setStatusTone("success");
    setStatusAnnouncement(
      `Rotated classroom invite code to ${rotated}. Previous invite link has been revoked.`
    );
  };

  const handleToggleWorkspaceMode = async (mode: WorkspaceMode) => {
    if (!canSwitchWorkspaceMode || mode === workspaceMode) return;
    const res = await updateCourseMetaInStore(course.id, { workspaceMode: mode });
    if (!res.ok) {
      setStatusTone("error");
      setStatusAnnouncement(
        res.error ?? "Could not switch workspace mode in database."
      );
      return;
    }
    setStatusTone("success");
    setStatusAnnouncement(
      mode === "classroom_official"
        ? "Workspace mode switched to Classroom Official (Author Authorized)."
        : "Workspace mode switched to Private Study (restricted volunteer & reader access)."
    );
  };

  const handleRoleChange = async (memberId: string, updatedRole: CourseRole) => {
    if (!canManageAccess) return;
    if (
      effectiveRole !== "lecturer" &&
      (updatedRole === "lecturer" || updatedRole === "assistant")
    ) {
      return;
    }
    const target = members.find((m) => m.id === memberId);
    if (!target) return;

    const res = await updateCourseMemberRoleInStore(
      course.id,
      memberId,
      updatedRole
    );
    if (!res.ok) {
      setStatusTone("error");
      setStatusAnnouncement(
        res.error ?? "Could not update member role in database."
      );
      return;
    }
    setStatusTone("success");
    setStatusAnnouncement(
      `Updated ${target.fullName} to ${getRoleLabel(updatedRole)}.`
    );
  };

  const handleRemoveMember = async (member: CourseMemberItem) => {
    if (!canManageAccess) return;
    const res = await removeCourseMemberInStore(course.id, member.id);
    if (!res.ok) {
      setStatusTone("error");
      setStatusAnnouncement(
        res.error ?? "Could not remove member from database."
      );
      return;
    }
    setStatusTone("success");
    setStatusAnnouncement(`Removed ${member.fullName} from ${course.courseCode}.`);
  };

  const handleOpenInvite = () => {
    setNewFullName("");
    setNewEmail("");
    setNewRole(effectiveRole === "lecturer" ? "assistant" : "volunteer");
    setInviteError(null);
    setIsInviteOpen(true);
  };

  const handleCloseInvite = () => {
    inviteDialogRef.current?.close();
    setIsInviteOpen(false);
    setInviteError(null);
  };

  const handleInviteSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isInviting) return;
    const trimmedName = newFullName.trim();
    const trimmedEmail = newEmail.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setInviteError("Please enter the member's full name.");
      nameInputRef.current?.focus();
      return;
    }

    if (!trimmedEmail.includes("@") || !trimmedEmail.includes(".")) {
      setInviteError("Please enter a valid institutional email address.");
      return;
    }

    if (members.some((m) => m.email.toLowerCase() === trimmedEmail)) {
      setInviteError("This institutional email is already enrolled in the course.");
      return;
    }

    const added: CourseMemberItem = {
      id: `${course.id}-mem-${Date.now()}`,
      courseId: course.id,
      fullName: trimmedName,
      email: trimmedEmail,
      initials: deriveInitials(trimmedName),
      role: newRole,
      permissionSummary: getRolePermissionSummary(newRole),
      contributionStat: "Newly invited • Active access",
      joinedAt: "Just now",
    };

    setIsInviting(true);
    setInviteError(null);
    try {
      const res = await addCourseMemberInStore(course.id, added);
      if (!res.ok) {
        setInviteError(
          res.error ??
            "Could not enroll member in database. Ensure the user has signed up first."
        );
        return;
      }
      handleCloseInvite();
      setStatusTone("success");
      setStatusAnnouncement(
        `Added ${added.fullName} (${getRoleLabel(added.role)}) to ${course.courseCode}.`
      );
    } finally {
      setIsInviting(false);
    }
  };

  const featuredDocId = documents[0]?.id ?? course.featuredDocId;

  const subTabs = [
    {
      label: `Lecture Decks (${documents.length})`,
      href: ROUTES.courseDetail(course.id),
      icon: FileText,
      active: false,
      action: null as (() => void) | null,
    },
    ...(allowUpload
      ? [
          {
            label: "Upload Slides",
            href: null as string | null,
            icon: Upload,
            active: false,
            action: () => setIsUploadOpen(true),
          },
        ]
      : []),
    {
      label: `Student Flags (${openFlagCount})`,
      href: ROUTES.courseFlags(course.id),
      icon: Flag,
      active: false,
      action: null as (() => void) | null,
    },
    {
      label: "Members & Access",
      href: ROUTES.courseMembers(course.id),
      icon: Users,
      active: true,
      action: null as (() => void) | null,
    },
  ];

  const handleOpenUploadModal = useCallback(() => setIsUploadOpen(true), []);
  const { openMobileMenu } = useWorkspaceShell({
    activeNav: "members",
    currentCourseId: course.id,
    currentDocId: featuredDocId,
    openFlagCount,
    allowStaffTools: caps.canReview,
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
                <li className="flex items-center">
                  <Link
                    href={ROUTES.courseMembers(course.id)}
                    aria-current="page"
                    className="font-bold text-[#16181A] underline-offset-4 hover:underline"
                  >
                    Members &amp; Access
                  </Link>
                </li>
              </ol>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Invite Code Copy Button */}
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="inline-flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-[9px] border border-[#D4D1C9] bg-[#F7F5F0] px-2.5 py-1.5 font-mono text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B]"
            >
              {copiedCode ? (
                <>
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#0A5C44]" />
                  <span className="text-[#0A5C44]">Copied {inviteCode}</span>
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="h-3.5 w-3.5 text-[#5C646D]" />
                  <span>Code: {inviteCode}</span>
                </>
              )}
            </button>

            {/* Compact Demo Role Switcher (Auto-restricted to demo personas) */}
            <DemoRoleSwitcher session={session} activeRole={effectiveRole} />

            {canManageAccess && (
              <button
                type="button"
                data-tour="members-invite-cta"
                onClick={handleOpenInvite}
                className="inline-flex min-h-[2.375rem] cursor-pointer items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853]"
              >
                <UserPlus aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Add Member</span>
              </button>
            )}

            <WorkspaceGuideButton pageId="course-members" />
          </div>
        </header>

        {/* Main Content */}
        <main
          ref={mainRef}
          data-eq-stage
          className="mx-auto w-full max-w-[74rem] flex-1 px-4 py-6 lg:px-7"
        >
          {/* 1. Course Overview Header & Horizontal Course Sub-Navigation Tabs */}
          <section
            data-eq-enter
            className="rounded-[18px] border border-[#E4E2DC] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)] lg:p-6"
          >
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-[7px] bg-[#0B5D6B] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold text-white">
                    {course.courseCode}
                  </span>
                  <span
                    className={cn(
                      "rounded-[7px] px-2.5 py-0.5 font-mono text-[0.75rem] font-semibold",
                      workspaceMode === "classroom_official"
                        ? "bg-[#E6F2F4] text-[#0B5D6B]"
                        : "bg-[#FEF3C7] text-[#92400E]"
                    )}
                  >
                    {workspaceMode === "classroom_official"
                      ? "Classroom Official"
                      : "Private Study"}
                  </span>
                  <span className="text-[0.75rem] font-medium text-[#5C646D]">
                    {course.department}
                  </span>
                </div>

                <h1
                  id="main-content"
                  tabIndex={-1}
                  className="mt-2.5 text-balance text-[clamp(1.375rem,1.1rem+0.9vw,1.75rem)] font-bold leading-[1.2] tracking-[-0.025em] text-[#16181A] focus:outline-none focus-visible:outline-[3px]"
                >
                  {course.courseName}
                </h1>

                <p className="mt-1.5 text-[0.875rem] font-medium text-[#5C646D]">
                  Role-based access &amp; invite code governance &bull;{" "}
                  {counts.all} enrolled members
                </p>
              </div>

              <div className="grid shrink-0 grid-cols-3 divide-x divide-[#ECEAE4] rounded-[14px] border border-[#ECEAE4] bg-[#FAF9F5] py-3">
                <div className="px-4">
                  <div className="text-[1.25rem] font-bold tracking-[-0.02em] text-[#0B5D6B]">
                    <AnimatedCounter value={counts.staff} />
                  </div>
                  <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
                    Staff
                  </div>
                </div>
                <div className="px-4">
                  <div className="text-[1.25rem] font-bold tracking-[-0.02em] text-[#16181A]">
                    <AnimatedCounter value={counts.volunteer} />
                  </div>
                  <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
                    Volunteers
                  </div>
                </div>
                <div className="px-4">
                  <div className="text-[1.25rem] font-bold tracking-[-0.02em] text-[#16181A]">
                    <AnimatedCounter value={counts.student} />
                  </div>
                  <div className="mt-0.5 text-[0.75rem] font-medium text-[#5C646D]">
                    Readers
                  </div>
                </div>
              </div>
            </div>

            {/* Course Sub-Navigation Tabs */}
            <nav
              aria-label="Course sections"
              className="mt-5 -mb-5 flex items-center gap-1 overflow-x-auto border-t border-[#ECEAE4] pt-2 lg:-mb-6"
            >
              {subTabs.map((tab) => {
                const Icon = tab.icon;
                const tabClasses = cn(
                  "inline-flex min-h-[2.75rem] shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3.5 py-2 text-[0.8125rem] transition-colors",
                  tab.active
                    ? "border-[#0B5D6B] font-semibold text-[#0B5D6B]"
                    : "border-transparent font-medium text-[#5C646D] hover:border-[#D4D1C9] hover:text-[#16181A]"
                );

                if (tab.action) {
                  return (
                    <button
                      key={tab.label}
                      type="button"
                      onClick={tab.action}
                      className={tabClasses}
                    >
                      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                }

                return (
                  <Link
                    key={tab.label}
                    href={tab.href ?? ROUTES.courseMembers(course.id)}
                    aria-current={tab.active ? "page" : undefined}
                    className={tabClasses}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>{tab.label}</span>
                  </Link>
                );
              })}
            </nav>
          </section>

          {/* Polite Live Status Banner */}
          {statusAnnouncement && (
            <div
              role={statusTone === "error" ? "alert" : "status"}
              aria-live={statusTone === "error" ? "assertive" : "polite"}
              className={cn(
                "mt-5 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border px-4 py-3 text-[0.8125rem] font-semibold",
                statusTone === "error"
                  ? "border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B]"
                  : "border-[#0A7A5B]/30 bg-[#ECFDF5] text-[#0A5C44]"
              )}
            >
              <span className="inline-flex items-center gap-2">
                {statusTone === "error" ? (
                  <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                )}
                <span>{statusAnnouncement}</span>
              </span>
              <button
                type="button"
                onClick={() => setStatusAnnouncement(null)}
                className={cn(
                  "cursor-pointer text-[0.75rem] font-bold underline underline-offset-4",
                  statusTone === "error" ? "text-[#991B1B]" : "text-[#0A5C44]"
                )}
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 2. 2-Card Access & Privacy Governance Strip */}
          <section
            aria-label="Course invite code and privacy governance"
            className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12"
          >
            {/* Left Card (7 cols): Classroom Invite Code & Workspace Mode */}
            <div
              data-eq-enter
              data-tour="members-access-controls"
              className="rounded-[16px] border border-[#E4E2DC] bg-white p-5 lg:col-span-7"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[0.9375rem] font-bold text-[#16181A]">
                    Classroom Invite Code &amp; Workspace Mode
                  </h2>
                  <p className="mt-0.5 text-[0.75rem] text-[#5C646D]">
                    Share this code with enrolled students or TAs to join{" "}
                    {course.courseCode} via row-level access control.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-[8px] border border-[#0B5D6B]/25 bg-[#E6F2F4] px-3 py-1.5 font-mono text-[0.875rem] font-bold tracking-[0.06em] text-[#0B5D6B]">
                    {inviteCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
                  >
                    <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </button>
                  {canManageAccess && (
                    <button
                      type="button"
                      onClick={handleRotateCode}
                      className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#0B5D6B] hover:text-[#16181A]"
                    >
                      <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>Rotate Code</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Workspace Mode Toggle (Copyright & Access Boundary) */}
              <div className="mt-4 border-t border-[#ECEAE4] pt-4">
                <div className="text-[0.75rem] font-bold text-[#16181A]">
                  Courseware Access &amp; Copyright Boundary
                </div>
                <div
                  role="group"
                  aria-label="Course workspace mode"
                  className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2"
                >
                  <button
                    type="button"
                    disabled={!canSwitchWorkspaceMode}
                    aria-pressed={workspaceMode === "classroom_official"}
                    onClick={() =>
                      handleToggleWorkspaceMode("classroom_official")
                    }
                    className={cn(
                      "rounded-[10px] border p-3 text-left transition-colors",
                      canSwitchWorkspaceMode ? "cursor-pointer" : "cursor-default",
                      workspaceMode === "classroom_official"
                        ? "border-[#0B5D6B] bg-[#E6F2F4]/55"
                        : "border-[#E4E2DC] bg-[#FAF9F5] hover:border-[#D4D1C9]"
                    )}
                  >
                    <div className="text-[0.8125rem] font-bold text-[#16181A]">
                      Classroom Official
                    </div>
                    <p className="mt-0.5 text-[0.75rem] text-[#5C646D]">
                      Lecturer-authorized decks available to all enrolled class members.
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={!canSwitchWorkspaceMode}
                    aria-pressed={workspaceMode === "private_accommodation"}
                    onClick={() =>
                      handleToggleWorkspaceMode("private_accommodation")
                    }
                    className={cn(
                      "rounded-[10px] border p-3 text-left transition-colors",
                      canSwitchWorkspaceMode ? "cursor-pointer" : "cursor-default",
                      workspaceMode === "private_accommodation"
                        ? "border-[#92400E] bg-[#FEF3C7]/45"
                        : "border-[#E4E2DC] bg-[#FAF9F5] hover:border-[#D4D1C9]"
                    )}
                  >
                    <div className="text-[0.8125rem] font-bold text-[#16181A]">
                      Private Study
                    </div>
                    <p className="mt-0.5 text-[0.75rem] text-[#5C646D]">
                      Restricted accommodation access for peer volunteers &amp; authorized readers.
                    </p>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Card (5 cols): UU PDP No. 27/2022 Privacy Guarantee */}
            <div
              data-eq-enter
              className="rounded-[16px] border border-[#E4E2DC] bg-white p-5 lg:col-span-5"
            >
              <div className="flex items-center gap-2 text-[0.9375rem] font-bold text-[#16181A]">
                <ShieldCheck
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-[#0A5C44]"
                />
                <span>Privacy-First Access Control</span>
              </div>
              <p className="mt-2 text-pretty text-[0.8125rem] leading-[1.5] text-[#5C646D]">
                Aligned with UU PDP No. 27/2022. Access is governed strictly by
                functional classroom roles—EqualDoc stores zero medical records
                or disability status flags.
              </p>

              <ul className="mt-3.5 space-y-1.5 border-t border-[#ECEAE4] pt-3 text-[0.75rem] text-[#5C646D]">
                <li className="flex items-center gap-2">
                  <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#0B5D6B]" />
                  <span>
                    <strong className="text-[#16181A]">Staff (Lecturer / TA):</strong>{" "}
                    Upload, verify MathML, manage access &amp; publish.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <HeartHandshake
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-[#0B5D6B]"
                  />
                  <span>
                    <strong className="text-[#16181A]">Peer Volunteer:</strong>{" "}
                    Refine alt-text &amp; triage student flags.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <BookOpen
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-[#0B5D6B]"
                  />
                  <span>
                    <strong className="text-[#16181A]">Student Reader:</strong>{" "}
                    Navigate HTML5 + MathML &amp; flag elements.
                  </span>
                </li>
              </ul>
            </div>
          </section>

          {/* 3. Filter Pills & Search Toolbar */}
          <div
            data-eq-enter
            className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
          >
            <div
              role="group"
              aria-label="Filter course members by role"
              className="inline-flex flex-wrap items-center gap-1 self-start rounded-[10px] border border-[#E4E2DC] bg-white p-1"
            >
              {(
                [
                  { id: "all" as const, label: `All (${counts.all})` },
                  {
                    id: "staff" as const,
                    label: `Teaching Staff (${counts.staff})`,
                  },
                  {
                    id: "volunteer" as const,
                    label: `Peer Volunteers (${counts.volunteer})`,
                  },
                  {
                    id: "student" as const,
                    label: `Student Readers (${counts.student})`,
                  },
                ] as const
              ).map((pill) => {
                const isActive = roleFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setRoleFilter(pill.id)}
                    className={cn(
                      "relative min-h-[2.125rem] cursor-pointer rounded-[7px] px-3 py-1 text-[0.75rem] font-semibold transition-colors",
                      isActive
                        ? "text-white"
                        : "text-[#5C646D] hover:bg-[#F7F5F0] hover:text-[#16181A]"
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="members-filter-pill"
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

            <search className="relative w-full sm:w-[18rem]">
              <label htmlFor="member-search" className="sr-only">
                Filter course members by name or institutional email
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C646D]"
              />
              <input
                id="member-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Filter by name or email..."
                className="min-h-[2.5rem] w-full rounded-[10px] border border-[#D4D1C9] bg-white py-1.5 pr-3 pl-9 text-[1rem] text-[#16181A] placeholder:text-[#5C646D] transition-colors focus:border-[#0B5D6B] sm:text-[0.875rem]"
              />
            </search>
          </div>

          {/* 4. Container-Query Responsive Semantic Members Table */}
          <div
            data-eq-enter
            data-tour="members-table"
            className="mt-4 overflow-hidden rounded-[16px] border border-[#E4E2DC] bg-white shadow-[0_2px_10px_-4px_rgba(22,24,26,0.05)]"
          >
            {filteredMembers.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[0.9375rem] font-semibold text-[#16181A]">
                  No course members match this filter
                </p>
                <p className="mt-1 text-[0.8125rem] text-[#5C646D]">
                  Switch back to &ldquo;All&rdquo; or clear the search query.
                </p>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="members-table-caption"
                className="equadoc-table-wrapper"
              >
                <table className="equadoc-responsive-table w-full border-collapse text-left">
                  <caption id="members-table-caption" className="sr-only">
                    {`Enrolled members and functional classroom roles in ${course.courseCode}`}
                  </caption>
                  <thead className="border-b border-[#E4E2DC] bg-[#FAF9F5] text-[0.6875rem] font-semibold tracking-[0.05em] text-[#5C646D] uppercase">
                    <tr>
                      <th scope="col" className="px-5 py-3.5">
                        Member
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Classroom Role
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Permissions &amp; Activity
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Joined
                      </th>
                      <th scope="col" className="px-5 py-3.5 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE4]">
                    {filteredMembers.map((member) => {
                      const isCurrentUser =
                        member.email.toLowerCase() ===
                        session.user.email.toLowerCase();

                      return (
                        <tr
                          key={member.id}
                          className="transition-colors hover:bg-[#FAF9F5]/80"
                        >
                          {/* Col 1: Monogram Avatar + Name + Email */}
                          <th
                            scope="row"
                            className="px-5 py-4 align-middle font-normal"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                aria-hidden="true"
                                className={cn(
                                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] font-mono text-[0.75rem] font-bold",
                                  member.role === "lecturer" ||
                                    member.role === "assistant"
                                    ? "bg-[#E6F2F4] text-[#0B5D6B]"
                                    : member.role === "volunteer"
                                      ? "bg-[#FEF3C7] text-[#92400E]"
                                      : "bg-[#FAF9F5] text-[#16181A] ring-1 ring-[#E4E2DC]"
                                )}
                              >
                                {member.initials}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[0.875rem] font-bold text-[#16181A]">
                                    {member.fullName}
                                  </span>
                                  {isCurrentUser && (
                                    <span className="rounded-[5px] bg-[#E6F2F4] px-1.5 py-0.5 font-mono text-[0.625rem] font-bold text-[#0B5D6B]">
                                      You
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 font-mono text-[0.75rem] text-[#5C646D]">
                                  {member.email}
                                </div>
                              </div>
                            </div>
                          </th>

                          {/* Col 2: Classroom Role Badge */}
                          <td
                            data-label="Classroom Role"
                            className="px-4 py-4 align-middle whitespace-nowrap"
                          >
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-[0.75rem] font-semibold",
                                member.role === "lecturer"
                                  ? "bg-[#0B5D6B] text-white"
                                  : member.role === "assistant"
                                    ? "bg-[#E6F2F4] text-[#0B5D6B]"
                                    : member.role === "volunteer"
                                      ? "bg-[#FEF3C7] text-[#92400E]"
                                      : "bg-[#ECFDF5] text-[#0A5C44]"
                              )}
                            >
                              {member.role === "lecturer" ||
                              member.role === "assistant" ? (
                                <GraduationCap
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                              ) : member.role === "volunteer" ? (
                                <HeartHandshake
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                              ) : (
                                <BookOpen
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                              )}
                              <span>{getRoleLabel(member.role)}</span>
                            </span>
                          </td>

                          {/* Col 3: Functional Permissions & Activity */}
                          <td
                            data-label="Permissions"
                            className="px-4 py-4 align-middle"
                          >
                            <div className="text-[0.8125rem] font-medium text-[#16181A]">
                              {member.permissionSummary}
                            </div>
                            <div className="mt-0.5 font-mono text-[0.6875rem] text-[#5C646D]">
                              {member.contributionStat}
                            </div>
                          </td>

                          {/* Col 4: Joined */}
                          <td
                            data-label="Joined"
                            className="px-4 py-4 align-middle whitespace-nowrap font-mono text-[0.75rem] text-[#5C646D]"
                          >
                            {member.joinedAt}
                          </td>

                          {/* Col 5: Actions */}
                          <td
                            data-label="Actions"
                            className="px-5 py-4 align-middle whitespace-nowrap md:text-right"
                          >
                            {canManageAccess && !isCurrentUser ? (
                              <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:justify-end">
                                <select
                                  id={`role-${member.id}`}
                                  name={`role-${member.id}`}
                                  aria-label={`Classroom role for ${member.fullName}`}
                                  value={member.role}
                                  onChange={(e) =>
                                    handleRoleChange(
                                      member.id,
                                      e.target.value as CourseRole
                                    )
                                  }
                                  className="min-h-[2.25rem] cursor-pointer rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A] focus:border-[#0B5D6B]"
                                >
                                  {effectiveRole === "lecturer" && (
                                    <>
                                      <option value="lecturer">Lecturer</option>
                                      <option value="assistant">
                                        Teaching Assistant
                                      </option>
                                    </>
                                  )}
                                  <option value="volunteer">
                                    Peer Volunteer
                                  </option>
                                  <option value="student">
                                    Student Reader
                                  </option>
                                </select>

                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(member)}
                                  className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1 rounded-[8px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#DC2626]/40 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                                >
                                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                                  <span>
                                    Remove
                                    <span className="sr-only">
                                      {" "}
                                      {member.fullName}
                                    </span>
                                  </span>
                                </button>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-mono text-[0.75rem] font-medium text-[#5C646D]">
                                <CheckCircle2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#0A5C44]"
                                />
                                <span>
                                  {isCurrentUser ? "Active Session" : "Enrolled"}
                                </span>
                              </span>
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

      {/* Native <dialog> Add Course Member Modal (modern-web-guidance: dialog & forms) */}
      <dialog
        ref={inviteDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="invite-member-title"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[18px] border border-[#E4E2DC] bg-white p-0 text-[#16181A] shadow-[0_24px_60px_-16px_rgba(22,24,26,0.22)]"
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="invite-member-title"
                className="text-[1.125rem] font-bold tracking-[-0.02em] text-[#16181A]"
              >
                Add Member to {course.courseCode}
              </h2>
              <p className="mt-1 text-[0.8125rem] text-[#5C646D]">
                Assign a functional classroom role. No medical data required.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCloseInvite}
              aria-label="Close add member dialog"
              className="flex min-h-[2.25rem] min-w-[2.25rem] shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A]"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          <form
            onSubmit={handleInviteSubmit}
            className="mt-5 space-y-4"
            noValidate
          >
            <div>
              <label
                htmlFor="invite-full-name"
                className="block text-[0.8125rem] font-bold text-[#16181A]"
              >
                Full Name{" "}
                <span aria-hidden="true" className="text-[#991B1B]">
                  *
                </span>
              </label>
              <input
                ref={nameInputRef}
                id="invite-full-name"
                name="fullName"
                type="text"
                required
                autoComplete="name"
                value={newFullName}
                onChange={(e) => {
                  setNewFullName(e.target.value);
                  if (inviteError) setInviteError(null);
                }}
                aria-invalid={inviteErrorField === "name" ? true : undefined}
                aria-describedby={inviteError ? "invite-member-error" : undefined}
                placeholder="e.g., Dina Prameswari"
                className="mt-1.5 min-h-[2.75rem] w-full rounded-[10px] border border-[#8A8882] bg-white px-3 py-2 text-[1rem] text-[#16181A] placeholder:text-[#5C646D] focus:border-[#0B5D6B] sm:text-[0.875rem]"
              />
            </div>

            <div>
              <label
                htmlFor="invite-email"
                className="block text-[0.8125rem] font-bold text-[#16181A]"
              >
                Institutional Email{" "}
                <span aria-hidden="true" className="text-[#991B1B]">
                  *
                </span>
              </label>
              <input
                id="invite-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  if (inviteError) setInviteError(null);
                }}
                aria-invalid={inviteErrorField === "email" ? true : undefined}
                aria-describedby={inviteError ? "invite-member-error" : undefined}
                placeholder="e.g., dina.ta@equaldoc.example"
                className="mt-1.5 min-h-[2.75rem] w-full rounded-[10px] border border-[#8A8882] bg-white px-3 py-2 text-[1rem] text-[#16181A] placeholder:text-[#5C646D] focus:border-[#0B5D6B] sm:text-[0.875rem]"
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-[0.8125rem] font-bold text-[#16181A]">
                Functional Classroom Role
              </legend>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {assignableRoleOptions.map((option) => {
                  const radioId = `invite-role-${option.value}`;
                  const checked = newRole === option.value;
                  return (
                    <div
                      key={option.value}
                      className={cn(
                        "flex items-start gap-2 rounded-[10px] border px-3 py-2.5 transition-colors",
                        checked
                          ? "border-[#0B5D6B] bg-[#E6F2F4]/45"
                          : "border-[#E4E2DC] bg-white"
                      )}
                    >
                      <input
                        id={radioId}
                        type="radio"
                        name="inviteRole"
                        value={option.value}
                        checked={checked}
                        onChange={() => setNewRole(option.value)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#0B5D6B]"
                      />
                      <label htmlFor={radioId} className="cursor-pointer">
                        <span className="block text-[0.8125rem] font-bold text-[#16181A]">
                          {option.label}
                        </span>
                        <span className="block text-[0.6875rem] leading-[1.35] text-[#5C646D]">
                          {option.hint}
                        </span>
                      </label>
                    </div>
                  );
                })}
              </div>
            </fieldset>

            {inviteError && (
              <p
                id="invite-member-error"
                role="alert"
                className="flex items-center gap-1.5 text-[0.75rem] font-semibold text-[#991B1B]"
              >
                <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span>{inviteError}</span>
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleCloseInvite}
                className="inline-flex min-h-[2.5rem] cursor-pointer items-center rounded-[9px] border border-[#D4D1C9] bg-white px-4 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] transition-colors hover:bg-[#F7F5F0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isInviting}
                className="inline-flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-[9px] bg-[#0B5D6B] px-4 py-1.5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[#084853] disabled:cursor-wait disabled:opacity-60"
              >
                <UserPlus aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{isInviting ? "Adding..." : "Add to Course"}</span>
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
        workspaceMode={workspaceMode}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={(newDoc, slides, items) => {
          recordUploadedDocumentInStore(course.id, newDoc, slides, items);
          setIsUploadOpen(false);
          router.push(ROUTES.documentOverview(course.id, newDoc.id));
        }}
      />
    </>
  );
}
