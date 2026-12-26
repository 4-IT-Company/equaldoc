import { DEMO_ACCOUNTS, type DemoSession } from "@/lib/demo-auth";
import type { CourseMemberItem } from "@/lib/mock-data";
import type { CourseRole, WorkspaceMode } from "@/types/database";

export interface RoleCapabilities {
  canManageMembers: boolean;
  canChangeWorkspaceMode: boolean;
  canUpload: boolean;
  canReview: boolean;
  canResolveFlags: boolean;
  canPublish: boolean;
  canReadAndFlag: boolean;
}

const DEMO_EMAIL_SET = new Set(
  DEMO_ACCOUNTS.map((account) => account.email.trim().toLowerCase())
);

/**
 * Checks whether an email belongs to one of the 4 official demo personas.
 * Demo switching is restricted strictly to these accounts or simulated offline mode.
 */
export function isDemoAccountEmail(
  email: string | null | undefined
): boolean {
  if (!email) return false;
  return DEMO_EMAIL_SET.has(email.trim().toLowerCase());
}

/** Global client/build flag for demo role switching (defaults to enabled unless "false"). */
export function isDemoSwitcherEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_DEMO_SWITCHER !== "false";
}

/**
 * Returns true only when the active session is allowed to render the 1-click
 * Demo Role Switcher (`TA | Volunteer | Reader | Lecturer`), preventing real
 * self-registered personal accounts from escalating roles.
 */
export function canUseDemoSwitcher(
  session: DemoSession | null | undefined
): boolean {
  if (!session || !isDemoSwitcherEnabled()) return false;
  if (session.isSimulated) return true;
  if (session.isDemoAccount) return true;
  return isDemoAccountEmail(session.user?.email);
}

/** Lecturer always; Volunteer/Student only if creator of a Private Study room. */
export function canManageCourseMembers(
  role: CourseRole,
  workspaceMode: WorkspaceMode,
  isCourseCreator = false
): boolean {
  if (role === "lecturer") return true;
  return (
    workspaceMode === "private_accommodation" &&
    isCourseCreator &&
    (role === "volunteer" || role === "student")
  );
}

/** Switching between Classroom Official & Private Study is restricted to Lecturer. */
export function canChangeWorkspaceMode(role: CourseRole): boolean {
  return role === "lecturer";
}

/** Allowed workspace modes when creating a new room via "+ Create Course". */
export function getAllowedCreateModes(role: CourseRole): WorkspaceMode[] {
  if (role === "lecturer" || role === "assistant") {
    return ["classroom_official", "private_accommodation"];
  }
  return ["private_accommodation"];
}

export function canCreateWorkspace(
  role: CourseRole,
  targetMode: WorkspaceMode
): boolean {
  return getAllowedCreateModes(role).includes(targetMode);
}

/** FLOW.md §3.2: Lecturer & TA anytime; Volunteer & Student only in Private Study. */
export function canUploadDocument(
  role: CourseRole,
  workspaceMode: WorkspaceMode
): boolean {
  if (role === "lecturer" || role === "assistant") return true;
  return workspaceMode === "private_accommodation";
}

export const DELETE_DENIED_MESSAGE =
  "You can't delete this deck. In a class, only lecturers and teaching assistants can. In a private study room, only the person who uploaded it or created the room can.";

/**
 * Classrooms: Lecturers and TAs. Private Study: only the uploader or the room's creator.
 * Mirrors the documents DELETE policy in Postgres.
 */
export function canDeleteDocument(
  role: CourseRole,
  workspaceMode: WorkspaceMode,
  owns: { isUploader: boolean; isCourseCreator: boolean }
): boolean {
  if (workspaceMode === "private_accommodation") {
    return owns.isUploader || owns.isCourseCreator;
  }
  return role === "lecturer" || role === "assistant";
}

/** Side-by-Side verification & editing is limited to Lecturer, TA, and Volunteer. */
export function canReviewAndEdit(role: CourseRole): boolean {
  return role === "lecturer" || role === "assistant" || role === "volunteer";
}

/** Flag resolution / reopening follows the exact reviewer permission boundary. */
export function canResolveFlags(role: CourseRole): boolean {
  return canReviewAndEdit(role);
}

/**
 * FLOW.md §3.2: Lecturer & TA can publish everywhere; Volunteer can publish
 * in Private Study; Students never publish equations or HTML5 bundles.
 */
export function canPublishDocument(
  role: CourseRole,
  workspaceMode: WorkspaceMode
): boolean {
  if (role === "lecturer" || role === "assistant") return true;
  return role === "volunteer" && workspaceMode === "private_accommodation";
}

/** All enrolled classroom/private-study members may read & flag unclear elements. */
export function canReadAndFlag(role: CourseRole): boolean {
  return (
    role === "lecturer" ||
    role === "assistant" ||
    role === "volunteer" ||
    role === "student"
  );
}

/** Convenience bundle for components needing multiple course-scoped capabilities. */
export function getCourseRoleCapabilities(
  role: CourseRole,
  workspaceMode: WorkspaceMode,
  isCourseCreator = false
): RoleCapabilities {
  return {
    canManageMembers: canManageCourseMembers(
      role,
      workspaceMode,
      isCourseCreator
    ),
    canChangeWorkspaceMode: canChangeWorkspaceMode(role),
    canUpload: canUploadDocument(role, workspaceMode),
    canReview: canReviewAndEdit(role),
    canResolveFlags: canResolveFlags(role),
    canPublish: canPublishDocument(role, workspaceMode),
    canReadAndFlag: canReadAndFlag(role),
  };
}

/**
 * Resolves the effective user role inside a specific course by checking the
 * course's authoritative member list first, then falling back to sessionRole
 * (for simulated offline demos or unseeded static cards).
 */
export function resolveClientCourseRole(params: {
  session: DemoSession;
  courseMembers?: readonly CourseMemberItem[];
}): CourseRole {
  const { session, courseMembers } = params;
  const email = session.user?.email?.trim().toLowerCase();
  if (email && courseMembers && courseMembers.length > 0) {
    const member = courseMembers.find(
      (m) => m.email.trim().toLowerCase() === email
    );
    if (member) {
      return member.role;
    }
  }
  return session.role;
}
