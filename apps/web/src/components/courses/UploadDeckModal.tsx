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
import type {
  CourseDocumentItem,
  DocumentInspectionItem,
} from "@/lib/mock-data";
import type { InspectionStats, SlideDocument } from "@/types/worker";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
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
  onUploaded: (
    newDocument: CourseDocumentItem,
    slides?: SlideDocument[],
    items?: DocumentInspectionItem[]
  ) => void;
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
 * Native `<dialog>` Upload Lecture Deck modal matching the uploaded reference
 * layout 1:1 (centered header, dashed dropzone, selected file card with flush
 * bottom-edge progress bar, single Module Title input, and centered Cancel/Upload).
 */
export function UploadDeckModal({
  open,
  courseId,
  courseCode,
  uploaderName,
  workspaceMode,
  onClose,
  onUploaded,
}: UploadDeckModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<SelectedUploadFile | null>(
    null
  );
  const [moduleTitle, setModuleTitle] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusStep, setStatusStep] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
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
      if (pressedOutside && isOutside(e) && !isUploading) {
        dialog.close();
      }
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [isUploading]);

  const resetState = () => {
    setSelectedFile(null);
    setModuleTitle("");
    setProgress(0);
    setStatusStep(null);
    setIsUploading(false);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const applyFile = (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pptx") && !lower.endsWith(".pdf")) {
      setError("Only .pptx or .pdf lecture decks are supported.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError("File exceeds the 50MB upload limit.");
      return;
    }

    const fileType: "pptx" | "pdf" = lower.endsWith(".pptx") ? "pptx" : "pdf";
    setSelectedFile({ name: file.name, sizeBytes: file.size, fileType, file });
    setModuleTitle((prev) => prev.trim() || deriveTitleFromFilename(file.name));
    setProgress(35);
    setStatusStep("Ready for automated accessibility checks");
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
    setStatusStep(
      sampleType === "pptx"
        ? "Loading synthetic_stem_demo.pptx binary..."
        : "Loading synthetic_stem_demo.pdf binary..."
    );
    try {
      const response = await fetch(`/api/documents/sample?type=${sampleType}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`Sample artifact unavailable (${response.status})`);
      }
      const blob = await response.blob();
      const sampleName =
        sampleType === "pptx"
          ? "synthetic_stem_demo.pptx"
          : "synthetic_stem_demo.pdf";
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
          ? "Synthetic STEM Demo: Integrals, RSA & Native Tables"
          : "Legacy PDF Demo: Corrupted Integral Glyphs (U+0DB1)"
      );
      setProgress(48);
      setStatusStep(
        sampleType === "pptx"
          ? "Sample .pptx deck ready • Native slide math & table extractor"
          : "Sample .pdf file ready • Equation scanner & 216 DPI cropper"
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load sample STEM file."
      );
      setStatusStep(null);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setProgress(0);
    setStatusStep(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedFile) {
      setError("Select a .pptx or .pdf file (or load a sample deck) first.");
      return;
    }

    const title =
      moduleTitle.trim() || deriveTitleFromFilename(selectedFile.name);
    const docId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .slice(0, 28)}-${Date.now().toString().slice(-4)}`;

    setError(null);
    setIsUploading(true);
    setProgress(65);
    setStatusStep(
      selectedFile.fileType === "pptx"
        ? "Extracting slide formulas, alt text, and headings..."
        : "Scanning PDF equations, 216 DPI crops, and headings..."
    );

    try {
      const urlRes = await fetch("/api/documents/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          documentId: docId,
          fileName: selectedFile.name,
          fileSize: selectedFile.sizeBytes,
        }),
      });
      const urlPayload = (await urlRes.json().catch(() => ({}))) as {
        mode?: "supabase_signed_upload" | "offline_multipart";
        documentId?: string;
        storagePath?: string;
        token?: string;
        error?: string;
      };
      if (!urlRes.ok) {
        setIsUploading(false);
        setProgress(35);
        setStatusStep(null);
        setError(
          urlPayload.error ||
            `Could not authorize lecture upload (HTTP ${urlRes.status}).`
        );
        return;
      }

      let response: Response;
      if (
        urlPayload.mode === "supabase_signed_upload" &&
        urlPayload.storagePath &&
        urlPayload.token
      ) {
        setProgress(48);
        setStatusStep("Uploading lecture file directly to encrypted storage...");
        const supabase = createSupabaseBrowserClient();
        const contentType =
          selectedFile.file.type ||
          (selectedFile.fileType === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.presentationml.presentation");
        const { error: storageErr } = await supabase.storage
          .from("equadoc-slides")
          .uploadToSignedUrl(
            urlPayload.storagePath,
            urlPayload.token,
            selectedFile.file,
            { contentType }
          );
        if (storageErr) {
          setIsUploading(false);
          setProgress(35);
          setStatusStep(null);
          setError(`Direct storage upload failed: ${storageErr.message}`);
          return;
        }

        setProgress(70);
        setStatusStep(
          selectedFile.fileType === "pptx"
            ? "Extracting slide formulas, alt text, and headings..."
            : "Scanning PDF equations, 216 DPI crops, and headings..."
        );

        response = await fetch("/api/documents/inspect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storagePath: urlPayload.storagePath,
            courseId,
            courseCode,
            documentId: urlPayload.documentId || docId,
            title,
            fileName: selectedFile.name,
            uploaderName,
            workspaceMode,
          }),
        });
      } else {
        const formData = new FormData();
        formData.append("file", selectedFile.file, selectedFile.name);
        formData.append("courseId", courseId);
        formData.append("courseCode", courseCode);
        formData.append("documentId", docId);
        formData.append("title", title);
        formData.append("uploaderName", uploaderName);
        formData.append("workspaceMode", workspaceMode);

        response = await fetch("/api/documents/inspect", {
          method: "POST",
          body: formData,
        });
      }

      const payload = (await response.json().catch(() => ({}))) as {
        document?: CourseDocumentItem;
        slides?: SlideDocument[];
        items?: DocumentInspectionItem[];
        stats?: InspectionStats;
        error?: string;
        hint?: string;
      };

      if (!response.ok || !payload.document) {
        setIsUploading(false);
        setProgress(35);
        setStatusStep(null);
        const friendlyFallback =
          response.status === 413
            ? "File exceeds the 4.5 MB cloud serverless upload cap. Run via Docker offline or localhost for larger decks up to 50 MB."
            : response.status === 504
              ? "Worker inspection timed out while scanning PDF/Vision. Please try again."
              : `Worker inspection failed (HTTP ${response.status}).`;
        setError(
          payload.error
            ? `${payload.error}${payload.hint ? ` — ${payload.hint}` : ""}`
            : friendlyFallback
        );
        return;
      }

      const eqCount =
        (payload.stats?.omml_formulas ?? 0) +
        (payload.stats?.bitmap_formulas ?? 0);
      setProgress(100);
      setStatusStep(
        `FastAPI inspected ${payload.document.slideCount} slides • ${eqCount} equations • ${payload.items?.length ?? 0} issues`
      );

      const createdDoc = payload.document;
      const parsedSlides = payload.slides ?? [];
      const parsedItems = payload.items ?? [];

      window.setTimeout(() => {
        onUploaded(createdDoc, parsedSlides, parsedItems);
        resetState();
        onClose();
      }, 320);
    } catch (err) {
      setIsUploading(false);
      setProgress(35);
      setStatusStep(null);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to reach /api/documents/inspect."
      );
    }
  };

  const closedByProps = { closedby: "any" } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="upload-deck-modal-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        if (!isUploading) {
          resetState();
          onClose();
        }
      }}
      {...closedByProps}
      className="m-auto w-[calc(100%-2rem)] max-w-[33rem] rounded-[22px] border border-[#E4E2DC] bg-white p-6 text-[#16181A] shadow-[0_28px_60px_-14px_rgba(22,24,26,0.24)] sm:p-8"
    >
      {/* Centered Header (1:1 Reference Structure) */}
      <div className="text-center">
        <h2
          id="upload-deck-modal-title"
          className="text-[1.375rem] font-bold tracking-[-0.025em] text-[#16181A]"
        >
          Upload Lecture Deck
        </h2>
        <p className="mt-1 text-[0.875rem] font-medium text-[#5C646D]">
          Inspect .pptx or .pdf slides for MathML and WCAG 2.2 AA readiness
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
        {/* Dashed Drag-and-Drop Zone (1:1 Reference Style in Ocean Teal #0B5D6B) */}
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
            PPTX or PDF lecture slides (max. 50MB)
          </p>

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleLoadSampleArtifact("pptx")}
              className="inline-flex min-h-[2rem] cursor-pointer items-center gap-1.5 rounded-full border border-[#0B5D6B]/25 bg-white px-3 py-1 text-[0.75rem] font-semibold text-[#0B5D6B] transition-colors hover:bg-[#E6F2F4]"
            >
              <FilePlus2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Load Synthetic Deck (.pptx)</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLoadSampleArtifact("pdf")}
              className="inline-flex min-h-[2rem] cursor-pointer items-center gap-1.5 rounded-full border border-[#D4D1C9] bg-white px-3 py-1 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
            >
              <FileText aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Load Corrupted PDF (.pdf)</span>
            </button>
          </div>
        </div>

        {/* Selected / Uploading File Card with Flush Bottom-Edge Progress Line (1:1 Reference) */}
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
                  <p className="mt-0.5 text-[0.75rem] text-[#5C646D]">
                    {formatFileSize(selectedFile.sizeBytes)}
                    {statusStep ? ` • ${statusStep}` : ""}
                  </p>
                </div>
              </div>

              {!isUploading && (
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  aria-label={`Remove ${selectedFile.name}`}
                  className="flex min-h-[2rem] min-w-[2rem] shrink-0 cursor-pointer items-center justify-center rounded-[7px] text-[#5C646D] hover:bg-white hover:text-[#16181A]"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </div>

            {selectedFile.sizeBytes > 4.2 * 1024 * 1024 && (
              <p className="mt-2 rounded-[8px] border border-[#D97706]/30 bg-[#FEF3C7] px-3 py-1.5 text-[0.75rem] font-medium text-[#92400E]">
                Large deck (&gt;4.2 MB): works natively on localhost &amp; Docker; cloud serverless deployments cap uploads near 4.5 MB.
              </p>
            )}

            {/* Flush 3px Bottom-Edge Progress Bar */}
            <div
              role="progressbar"
              aria-label="Upload and inspection progress"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              className="absolute inset-x-0 bottom-0 h-[3px] bg-[#DCE4E6]"
            >
              <div
                className="h-full bg-[#0B5D6B] transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Single Clean Metadata Input (1:1 Position of TIN Input in Reference) */}
        <div>
          <label
            htmlFor="upload-module-title"
            className="mb-1.5 block text-[0.8125rem] font-semibold text-[#16181A]"
          >
            Module / Lecture Title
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

        {/* Centered Footer Actions (1:1 Reference "Cancel" + "Upload") */}
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            type="button"
            disabled={isUploading}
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
            disabled={isUploading}
            className="min-h-[2.875rem] min-w-[8.5rem] cursor-pointer rounded-[10px] bg-[#0B5D6B] px-7 py-2.5 text-[0.9375rem] font-semibold text-white shadow-[0_10px_20px_-4px_rgba(11,93,107,0.38)] transition-colors hover:bg-[#084853] disabled:cursor-wait disabled:opacity-75"
          >
            {isUploading ? "Inspecting..." : "Upload"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
