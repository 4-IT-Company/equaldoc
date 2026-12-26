"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  CloudUpload,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import { RSA_SAMPLE } from "@/lib/rsa-sample-review";
import { startUpload } from "@/lib/upload-jobs";
import { cn } from "@/lib/utils";

export interface SelectedUploadFile {
  name: string;
  sizeBytes: number;
  fileType: "pptx" | "pdf";
  file: File;
}

export interface UploadDeckModalProps {
  open: boolean;
  courseId: string;
  courseCode: string;
  uploaderName: string;
  workspaceMode: "classroom_official" | "private_accommodation";
  onClose: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function deriveTitleFromFilename(fileName: string): string {
  return fileName
    .replace(/\.(pptx|pdf)$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Picks a deck and closes. The upload itself runs in lib/upload-jobs.ts and shows its
 * progress in the course's deck list, so the site stays usable meanwhile.
 */
export function UploadDeckModal({
  open,
  courseId,
  courseCode,
  uploaderName,
  workspaceMode,
  onClose,
}: UploadDeckModalProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<SelectedUploadFile | null>(
    null
  );
  const [moduleTitle, setModuleTitle] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync native showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Progressive-enhancement click-outside fallback when closedby="any" is unsupported (Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (
      !dialog ||
      typeof window === "undefined" ||
      "closedBy" in HTMLDialogElement.prototype
    ) {
      return;
    }

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const resetState = () => {
    setSelectedFile(null);
    setModuleTitle("");
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const applyFile = (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pptx") && !lower.endsWith(".pdf")) {
      setError("Choose a PowerPoint (.pptx) or PDF file.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError("This file is larger than the 50 MB limit.");
      return;
    }

    const fileType: "pptx" | "pdf" = lower.endsWith(".pptx") ? "pptx" : "pdf";
    setSelectedFile({ name: file.name, sizeBytes: file.size, fileType, file });
    setModuleTitle((prev) => prev.trim() || deriveTitleFromFilename(file.name));
    setError(null);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) applyFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) applyFile(file);
  };

  const handleLoadSampleArtifact = async (sampleType: "pptx" | "pdf") => {
    setError(null);
    setIsLoadingSample(true);
    try {
      const response = await fetch(`/api/documents/sample?type=${sampleType}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("sample unavailable");
      }
      const blob = await response.blob();
      const sampleName =
        sampleType === "pptx"
          ? RSA_SAMPLE.pptx
          : RSA_SAMPLE.pdf;
      const file = new File([blob], sampleName, {
        type:
          sampleType === "pptx"
            ? "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            : "application/pdf",
      });

      setSelectedFile({
        name: file.name,
        sizeBytes: file.size,
        fileType: sampleType,
        file,
      });
      setModuleTitle(
        sampleType === "pptx"
          ? `Sample: ${RSA_SAMPLE.title}`
          : `Sample PDF: ${RSA_SAMPLE.title}`
      );
    } catch {
      setError("The sample file could not be loaded. Please try again.");
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFile) {
      setError("Choose a PowerPoint or PDF file first.");
      return;
    }
    startUpload({
      courseId,
      courseCode,
      title: moduleTitle.trim() || deriveTitleFromFilename(selectedFile.name),
      fileType: selectedFile.fileType,
      file: selectedFile.file,
      uploaderName,
      workspaceMode,
    });
    resetState();
    onClose();
    const deckList = ROUTES.courseDetail(courseId);
    if (pathname !== deckList) router.push(deckList);
  };

  const closedByProps = { closedby: "any" } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="upload-deck-modal-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        resetState();
        onClose();
      }}
      {...closedByProps}
      className="m-auto w-[calc(100%-2rem)] max-w-[33rem] rounded-[22px] border border-[#E4E2DC] bg-white p-6 text-[#16181A] shadow-[0_28px_60px_-14px_rgba(22,24,26,0.24)] sm:p-8"
    >
      {/* Centered Header */}
      <div className="text-center">
        <h2
          id="upload-deck-modal-title"
          className="text-[1.375rem] font-bold tracking-[-0.025em] text-[#16181A]"
        >
          Upload Lecture Deck
        </h2>
        <p className="mt-1 text-[0.875rem] font-medium text-[#5C646D]">
          You can keep working while it uploads.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
        {/* Dashed Drag-and-Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            "flex flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-6 py-8 text-center transition-colors",
            isDragging
              ? "border-[#0B5D6B] bg-[#E6F2F4]/60"
              : "border-[#C6C3BA] bg-[#FAF9F5]/70 hover:border-[#0B5D6B]/70"
          )}
        >
          <input
            ref={fileInputRef}
            id="lecture-deck-file-input"
            type="file"
            accept=".pptx,.pdf"
            onChange={handleFileChange}
            className="sr-only"
          />

          <span
            aria-hidden="true"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E6F2F4] text-[#0B5D6B]"
          >
            <CloudUpload className="h-6 w-6" />
          </span>

          <label
            htmlFor="lecture-deck-file-input"
            className="mt-3 cursor-pointer text-[0.9375rem] font-semibold text-[#16181A] underline-offset-4 hover:text-[#0B5D6B] hover:underline"
          >
            Click to upload or drag and drop
          </label>

          <p className="mt-1 text-[0.8125rem] text-[#5C646D]">
            PowerPoint (.pptx) or PDF, up to 50 MB
          </p>

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={isLoadingSample}
              onClick={() => void handleLoadSampleArtifact("pptx")}
              className="inline-flex min-h-[2rem] cursor-pointer items-center gap-1.5 rounded-full border border-[#0B5D6B]/25 bg-white px-3 py-1 text-[0.8125rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#E6F2F4]"
            >
              <FilePlus2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Try a sample PowerPoint</span>
            </button>
            <button
              type="button"
              disabled={isLoadingSample}
              onClick={() => void handleLoadSampleArtifact("pdf")}
              className="inline-flex min-h-[2rem] cursor-pointer items-center gap-1.5 rounded-full border border-[#D4D1C9] bg-white px-3 py-1 text-[0.8125rem] font-semibold text-[#5C646D] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
            >
              <FileText aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Try a sample PDF</span>
            </button>
          </div>
        </div>

        {/* Selected / Uploading File Card */}
        {selectedFile && (
          <div className="relative overflow-hidden rounded-[12px] border border-[#E4E2DC] bg-[#F3F6F7] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-white text-[#0B5D6B] shadow-2xs">
                  {selectedFile.fileType === "pptx" ? (
                    <FileSpreadsheet aria-hidden="true" className="h-4.5 w-4.5" />
                  ) : (
                    <FileText aria-hidden="true" className="h-4.5 w-4.5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[0.875rem] font-semibold text-[#16181A]">
                    {selectedFile.name}
                  </p>
                  <p className="mt-0.5 text-[0.8125rem] text-[#5C646D]">
                    {formatFileSize(selectedFile.sizeBytes)}
                  </p>
                </div>
              </div>

                <button
                  type="button"
                  onClick={handleRemoveFile}
                  aria-label={`Remove ${selectedFile.name}`}
                  className="flex min-h-[2rem] min-w-[2rem] shrink-0 cursor-pointer items-center justify-center rounded-[7px] text-[#5C646D] hover:bg-white hover:text-[#16181A]"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
            </div>

          </div>
        )}

        {/* Single Clean Metadata Input */}
        <div>
          <label
            htmlFor="upload-module-title"
            className="mb-1.5 block text-[0.8125rem] font-semibold text-[#16181A]"
          >
            Deck title
          </label>
          <input
            id="upload-module-title"
            name="module_title"
            type="text"
            value={moduleTitle}
            onChange={(e) => {
              setModuleTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Week 6: Double Integrals & Polar Areas"
            className="min-h-[2.875rem] w-full rounded-[10px] border border-[#8A8882] bg-white px-3.5 py-2 text-[1rem] text-[#16181A] placeholder:text-[#767D86] transition-colors focus:border-[#0B5D6B]"
          />
        </div>

        {/* Validation Error Alert */}
        {error && (
          <p
            role="alert"
            className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-[#DC2626]"
          >
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </p>
        )}

        {/* Centered Footer Actions */}
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            type="button"
            onClick={() => {
              resetState();
              onClose();
            }}
            className="min-h-[2.875rem] min-w-[6.5rem] cursor-pointer rounded-[10px] px-5 py-2.5 text-[0.9375rem] font-semibold text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[2.875rem] min-w-[8.5rem] cursor-pointer rounded-[10px] bg-[#0B5D6B] px-7 py-2.5 text-[0.9375rem] font-semibold text-white shadow-[0_10px_20px_-4px_rgba(11,93,107,0.38)] transition-colors hover:bg-[#084853] disabled:cursor-wait disabled:opacity-75"
          >
            Upload
          </button>
        </div>
      </form>
    </dialog>
  );
}
