"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { deleteDocumentInStore } from "@/lib/demo-store";
import type { CourseDocumentItem } from "@/lib/mock-data";
import { dropJob } from "@/lib/upload-jobs";

/** Asks before permanently deleting `deck`. Open while `deck` is set. */
export function DeleteDeckDialog({
  courseId,
  deck,
  onClose,
  onDeleted,
}: {
  courseId: string;
  deck: CourseDocumentItem | null;
  onClose: () => void;
  onDeleted: (deck: CourseDocumentItem) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (deck && !dialog.open) dialog.showModal();
    else if (!deck && dialog.open) dialog.close();
  }, [deck]);

  const close = () => {
    setError(null);
    onClose();
  };

  const handleDelete = async () => {
    if (!deck || isDeleting) return;
    setIsDeleting(true);
    setError(null);
    const result = await deleteDocumentInStore(courseId, deck.id);
    setIsDeleting(false);
    if (!result.ok) {
      setError(result.error ?? "The deck could not be deleted. Please try again.");
      return;
    }
    dropJob(deck.id);
    // Close first: while the dialog is open the page behind it cannot take focus
    dialogRef.current?.close();
    onDeleted(deck);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="delete-deck-title"
      aria-describedby="delete-deck-text"
      onCancel={(event) => {
        if (isDeleting) event.preventDefault();
      }}
      onClose={close}
      className="m-auto w-[calc(100%-2rem)] max-w-[28rem] rounded-[18px] border border-[#E4E2DC] bg-white p-6 text-[#16181A] shadow-[0_28px_60px_-14px_rgba(22,24,26,0.24)]"
    >
      <h2 id="delete-deck-title" className="text-[1.25rem] font-bold tracking-[-0.02em]">
        Delete this deck?
      </h2>
      <div id="delete-deck-text" className="mt-2 space-y-2 text-[0.9375rem] leading-[1.55] text-[#3F464D]">
        <p>
          <strong className="text-[#16181A]">{deck?.title}</strong> will be deleted
          with its equations, descriptions, reviews and student reports. This cannot be undone.
        </p>
        {deck?.status === "published" && (
          <p className="rounded-[10px] border border-[#D97706]/30 bg-[#FEF3C7] px-3 py-2 font-medium text-[#92400E]">
            This deck is published. Students will no longer be able to read it.
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 flex items-start gap-1.5 text-[0.875rem] font-medium text-[#B91C1C]">
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          autoFocus
          disabled={isDeleting}
          onClick={close}
          className="min-h-[2.75rem] cursor-pointer rounded-[10px] border border-[#D4D1C9] px-4 py-2 text-[0.9375rem] font-semibold hover:bg-[#F7F5F0] disabled:opacity-60"
        >
          Keep deck
        </button>
        <button
          type="button"
          disabled={isDeleting}
          onClick={() => void handleDelete()}
          className="min-h-[2.75rem] cursor-pointer rounded-[10px] bg-[#B91C1C] px-4 py-2 text-[0.9375rem] font-semibold text-white hover:bg-[#991B1B] disabled:cursor-wait disabled:opacity-75"
        >
          {isDeleting ? "Deleting..." : "Delete deck"}
        </button>
      </div>
    </dialog>
  );
}
