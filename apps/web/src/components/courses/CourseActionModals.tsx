"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, X } from "lucide-react";
import { canCreateWorkspace } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import type { CourseRole, WorkspaceMode } from "@/types/database";

export interface CreateCoursePayload {
  courseCode: string;
  courseName: string;
  workspaceMode: WorkspaceMode;
}

export interface CourseActionModalsProps {
  activeModal: "create" | "join" | null;
  userRole?: CourseRole;
  onClose: () => void;
  onCreateCourse: (
    payload: CreateCoursePayload
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onJoinCourse: (
    inviteCode: string
  ) =>
    | { ok: boolean; message: string }
    | Promise<{ ok: boolean; message: string }>;
}

/**
 * Native `<dialog>` modals for "+ Create Course" and "Join with Code".
 * Follows modern-web-guidance `dialog` & `forms`:
 * - Uses native `showModal()` (no manual role="dialog", aria-modal, or focus trap)
 * - Supports `closedby="any"` with pointerdown/pointerup bounding-rect fallback
 * - Explicit `<label htmlFor>`, `<fieldset>/<legend>`, and 1rem inputs
 */
export function CourseActionModals({
  activeModal,
  userRole = "assistant",
  onClose,
  onCreateCourse,
  onJoinCourse,
}: CourseActionModalsProps) {
  const createDialogRef = useRef<HTMLDialogElement>(null);
  const joinDialogRef = useRef<HTMLDialogElement>(null);
  const canCreateOfficial = canCreateWorkspace(userRole, "classroom_official");

  const [courseCode, setCourseCode] = useState("");
  const [courseName, setCourseName] = useState("");
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(
    canCreateOfficial ? "classroom_official" : "private_accommodation"
  );
  const effectiveWorkspaceMode: WorkspaceMode = canCreateOfficial
    ? workspaceMode
    : "private_accommodation";
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  const [inviteCode, setInviteCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);

  // Sync native showModal() / close() with React state
  useEffect(() => {
    const createEl = createDialogRef.current;
    const joinEl = joinDialogRef.current;

    if (activeModal === "create") {
      if (joinEl?.open) joinEl.close();
      if (createEl && !createEl.open) createEl.showModal();
    } else if (activeModal === "join") {
      if (createEl?.open) createEl.close();
      if (joinEl && !joinEl.open) joinEl.showModal();
    } else {
      if (createEl?.open) createEl.close();
      if (joinEl?.open) joinEl.close();
    }
  }, [activeModal]);

  // Progressive-enhancement fallback for click-outside when closedby="any" is unsupported (Safari)
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      "closedBy" in HTMLDialogElement.prototype
    ) {
      return;
    }

    const dialogs = [createDialogRef.current, joinDialogRef.current].filter(
      (d): d is HTMLDialogElement => Boolean(d)
    );

    const isOutside = (e: PointerEvent, dialog: HTMLDialogElement) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const cleanups = dialogs.map((dialog) => {
      let pressedOutside = false;
      const onDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e, dialog);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);
      return () => {
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    });

    return () => cleanups.forEach((fn) => fn());
  }, []);

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmittingCreate) return;
    const code = courseCode.trim().toUpperCase();
    const name = courseName.trim();

    if (code.length < 3 || name.length < 3) {
      setCreateError(
        "Enter both a course code (e.g., IF2110) and course title."
      );
      return;
    }

    setCreateError(null);
    setIsSubmittingCreate(true);
    try {
      const result = await onCreateCourse({
        courseCode: code,
        courseName: name,
        workspaceMode: effectiveWorkspaceMode,
      });
      if (result && !result.ok) {
        setCreateError(
          result.error ??
            "Could not create course in database. Please try again."
        );
        return;
      }
      setCourseCode("");
      setCourseName("");
      setWorkspaceMode(
        canCreateOfficial ? "classroom_official" : "private_accommodation"
      );
      onClose();
    } catch (error) {
      setCreateError(
        error instanceof Error
          ? error.message
          : "Could not create course in database. Please try again."
      );
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  const handleJoinSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = inviteCode.trim().toUpperCase();
    if (code.length < 4) {
      setJoinError("Enter a valid invite code (try CALC26 or LIN26).");
      return;
    }

    setIsJoining(true);
    try {
      const result = await onJoinCourse(code);
      if (!result.ok) {
        setJoinError(result.message);
        return;
      }

      setJoinError(null);
      setInviteCode("");
      onClose();
    } finally {
      setIsJoining(false);
    }
  };

  const closedByProps = { closedby: "any" } as Record<string, string>;

  return (
    <>
      {/* MODAL 1: Create Course */}
      <dialog
        ref={createDialogRef}
        aria-labelledby="create-course-title"
        onClose={() => {
          if (createDialogRef.current) createDialogRef.current.returnValue = "";
          setCreateError(null);
          onClose();
        }}
        {...closedByProps}
        className="m-auto w-[calc(100%-2rem)] max-w-[28rem] rounded-[18px] border border-[#E4E2DC] bg-white p-6 text-[#16181A] shadow-[0_24px_48px_-12px_rgba(22,24,26,0.22)]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="create-course-title"
              className="text-[1.125rem] font-bold tracking-[-0.02em] text-[#16181A]"
            >
              Create Course Workspace
            </h2>
            <p className="mt-1 text-[0.8125rem] text-[#5C646D]">
              Set up a closed classroom for making STEM slides accessible.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex min-h-[2.25rem] min-w-[2.25rem] cursor-pointer items-center justify-center rounded-[8px] text-[#5C646D] hover:bg-[#F7F5F0] hover:text-[#16181A]"
          >
            <X aria-hidden="true" className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleCreateSubmit} noValidate className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="new-course-code"
              className="mb-1.5 block text-[0.8125rem] font-semibold text-[#16181A]"
            >
              Course Code <span aria-hidden="true" className="text-[#DC2626]">*</span>
            </label>
            <input
              id="new-course-code"
              name="course_code"
              type="text"
              autoFocus
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
              value={courseCode}
              onChange={(e) => {
                setCourseCode(e.target.value);
                if (createError) setCreateError(null);
              }}
              aria-invalid={createError ? true : undefined}
              aria-describedby={createError ? "create-course-error" : undefined}
              placeholder="e.g., IF2110"
              className="min-h-[2.875rem] w-full rounded-[10px] border border-[#8A8882] bg-white px-3.5 py-2 text-[1rem] text-[#16181A] placeholder:text-[#767D86] focus:border-[#0B5D6B]"
            />
          </div>

          <div>
            <label
              htmlFor="new-course-name"
              className="mb-1.5 block text-[0.8125rem] font-semibold text-[#16181A]"
            >
              Course Name <span aria-hidden="true" className="text-[#DC2626]">*</span>
            </label>
            <input
              id="new-course-name"
              name="course_name"
              type="text"
              required
              value={courseName}
              onChange={(e) => {
                setCourseName(e.target.value);
                if (createError) setCreateError(null);
              }}
              aria-invalid={createError ? true : undefined}
              aria-describedby={createError ? "create-course-error" : undefined}
              placeholder="e.g., Algorithms & Data Structures"
              className="min-h-[2.875rem] w-full rounded-[10px] border border-[#8A8882] bg-white px-3.5 py-2 text-[1rem] text-[#16181A] placeholder:text-[#767D86] focus:border-[#0B5D6B]"
            />
          </div>

          <fieldset>
            <legend className="mb-2 text-[0.8125rem] font-semibold text-[#16181A]">
              Workspace Mode
            </legend>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    value: "classroom_official" as const,
                    title: "Classroom Official",
                    desc: canCreateOfficial
                      ? "Lecturer-authorized class access"
                      : "Lecturers & TAs only",
                  },
                  {
                    value: "private_accommodation" as const,
                    title: "Private Study",
                    desc: "Restricted volunteer & reader access",
                  },
                ] as const
              ).map((option) => {
                const isAllowed = canCreateWorkspace(userRole, option.value);
                const isSelected = effectiveWorkspaceMode === option.value;
                return (
                  <div key={option.value} className="relative">
                    <input
                      id={`mode-${option.value}`}
                      type="radio"
                      name="workspace_mode"
                      value={option.value}
                      disabled={!isAllowed}
                      checked={isSelected}
                      onChange={() => {
                        if (isAllowed) setWorkspaceMode(option.value);
                      }}
                      className="peer sr-only"
                    />
                    <label
                      htmlFor={`mode-${option.value}`}
                      className={cn(
                        "flex min-h-[3.5rem] flex-col justify-center rounded-[10px] border px-3 py-2 text-left transition-colors peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0B5D6B]",
                        !isAllowed
                          ? "cursor-not-allowed border-[#E4E2DC] bg-[#FAF9F5] opacity-60"
                          : isSelected
                            ? "cursor-pointer border-[#0B5D6B] bg-[#E6F2F4]/60"
                            : "cursor-pointer border-[#C6C3BA] bg-white hover:border-[#0B5D6B]/60"
                      )}
                    >
                      <span className="text-[0.8125rem] font-semibold text-[#16181A]">
                        {option.title}
                      </span>
                      <span className="mt-0.5 text-[0.75rem] text-[#5C646D]">
                        {option.desc}
                      </span>
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          {createError && (
            <p
              id="create-course-error"
              role="alert"
              className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-[#DC2626]"
            >
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{createError}</span>
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[2.75rem] cursor-pointer rounded-[10px] border border-[#D4D1C9] bg-white px-4 py-2 text-[0.875rem] font-semibold text-[#16181A] hover:bg-[#F7F5F0]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingCreate}
              className="min-h-[2.75rem] cursor-pointer rounded-[10px] bg-[#0B5D6B] px-5 py-2 text-[0.875rem] font-semibold text-white hover:bg-[#084853] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmittingCreate ? "Creating Course..." : "Create Course"}
            </button>
          </div>
        </form>
      </dialog>

      {/* MODAL 2: Join with Invite Code */}
      <dialog
        ref={joinDialogRef}
        aria-labelledby="join-course-title"
        onClose={() => {
          if (joinDialogRef.current) joinDialogRef.current.returnValue = "";
          setJoinError(null);
          onClose();
        }}
        {...closedByProps}
        className="m-auto w-[calc(100%-2rem)] max-w-[25rem] rounded-[18px] border border-[#E4E2DC] bg-white p-6 text-[#16181A] shadow-[0_24px_48px_-12px_rgba(22,24,26,0.22)]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="join-course-title"
              className="text-[1.125rem] font-bold tracking-[-0.02em] text-[#16181A]"
            >
              Join with Invite Code
            </h2>
            <p className="mt-1 text-[0.8125rem] text-[#5C646D]">
              Enter the course code shared by your lecturer or assistant.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex min-h-[2.25rem] min-w-[2.25rem] cursor-pointer items-center justify-center rounded-[8px] text-[#5C646D] hover:bg-[#F7F5F0] hover:text-[#16181A]"
          >
            <X aria-hidden="true" className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleJoinSubmit} noValidate className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="join-invite-code"
              className="mb-1.5 block text-[0.8125rem] font-semibold text-[#16181A]"
            >
              Invite Code <span aria-hidden="true" className="text-[#DC2626]">*</span>
            </label>
            <input
              id="join-invite-code"
              name="invite_code"
              type="text"
              autoFocus
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
              value={inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value);
                if (joinError) setJoinError(null);
              }}
              aria-invalid={joinError ? true : undefined}
              aria-describedby={
                joinError ? "join-code-error join-code-hint" : "join-code-hint"
              }
              placeholder="e.g., CALC26"
              className="min-h-[2.875rem] w-full rounded-[10px] border border-[#8A8882] bg-white px-3.5 py-2 font-mono text-[1rem] tracking-wider text-[#16181A] uppercase placeholder:text-[#767D86] focus:border-[#0B5D6B]"
            />
            <div
              id="join-code-hint"
              className="mt-2 flex flex-wrap items-center gap-1.5 text-[0.75rem] text-[#5C646D]"
            >
              <span className="font-medium">Demo codes (1 .pptx):</span>
              {(["CALC26", "LIN26"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setInviteCode(code);
                    if (joinError) setJoinError(null);
                  }}
                  className="inline-flex min-h-6 cursor-pointer items-center rounded-[6px] border border-[#D4D1C9] bg-[#F7F5F0] px-2 py-0.5 font-mono text-[0.75rem] font-semibold text-[#0B5D6B] transition-colors hover:border-[#0B5D6B] hover:bg-[#E6F2F4]"
                >
                  {code}
                </button>
              ))}
            </div>
          </div>

          {joinError && (
            <p
              id="join-code-error"
              role="alert"
              className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-[#DC2626]"
            >
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{joinError}</span>
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[2.75rem] cursor-pointer rounded-[10px] border border-[#D4D1C9] bg-white px-4 py-2 text-[0.875rem] font-semibold text-[#16181A] hover:bg-[#F7F5F0]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isJoining}
              className="min-h-[2.75rem] cursor-pointer rounded-[10px] bg-[#0B5D6B] px-5 py-2 text-[0.875rem] font-semibold text-white hover:bg-[#084853] disabled:cursor-wait disabled:opacity-75"
            >
              {isJoining ? "Joining..." : "Join Course"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
