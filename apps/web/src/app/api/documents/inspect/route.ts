import { NextResponse } from "next/server";
import {
  buildDocumentFromWorkerInspection,
  buildFallbackSamplePptxInspection,
  mapWorkerIssueToItem,
  saveInspectedDocumentToServerDb,
} from "@/lib/server-db";
import { compileLatexToMathML } from "@/lib/temml";
import {
  inspectDocumentWithWorker,
  retryFormulaWithWorker,
} from "@/lib/worker-client";
import type { DocumentInspectionItem } from "@/lib/mock-data";
import { isFormulaIssue } from "@/types/database";
import type { InspectionResult, SlideDocument } from "@/types/worker";

/**
 * POST /api/documents/inspect
 * Accepts multipart/form-data containing a real .pptx or .pdf binary file,
 * forwards it to Python FastAPI POST /worker/inspect, validates every extracted
 * equation via Node.js Temml (with max 1x /worker/retry-formula self-correction),
 * and persists the parsed slides[] AST + issues[] + real crop_image_base64
 * into the Next.js server database (.data/equadoc-db.json).
 */
export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        {
          error:
            "Expected multipart/form-data containing 'file', 'courseId', and 'title'.",
        },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const fileEntry = formData.get("file");
    const courseId = String(formData.get("courseId") || "calc-2").trim();
    const titleRaw = String(formData.get("title") || "").trim();
    const uploaderName = String(
      formData.get("uploaderName") || "Evan Christian Nainggolan"
    ).trim();
    const workspaceModeRaw = String(
      formData.get("workspaceMode") || "classroom_official"
    );
    const workspaceMode: "classroom_official" | "private_accommodation" =
      workspaceModeRaw === "private_accommodation"
        ? "private_accommodation"
        : "classroom_official";
    const allowOfflineFallback =
      String(formData.get("allowOfflineFallback") || "").toLowerCase() ===
      "true";

    if (!(fileEntry instanceof Blob)) {
      return NextResponse.json(
        { error: "Missing uploaded binary file in form field 'file'." },
        { status: 400 }
      );
    }

    const fileName =
      fileEntry instanceof File && fileEntry.name
        ? fileEntry.name
        : String(formData.get("fileName") || "lecture_deck.pptx");

    const lowerName = fileName.toLowerCase();
    const fileType: "pptx" | "pdf" | null = lowerName.endsWith(".pptx")
      ? "pptx"
      : lowerName.endsWith(".pdf")
        ? "pdf"
        : null;

    if (!fileType) {
      return NextResponse.json(
        { error: "Only .pptx or .pdf files are supported." },
        { status: 400 }
      );
    }

    const documentId =
      String(formData.get("documentId") || "").trim() ||
      `deck-${Date.now().toString().slice(-6)}`;
    const title =
      titleRaw ||
      fileName
        .replace(/\.(pptx|pdf)$/i, "")
        .replace(/[_-]+/g, " ")
        .trim();

    // 1. Forward real binary to Python FastAPI Worker (with optional deterministic sample fallback if port 8000 is offline)
    let inspection: InspectionResult;
    let inspectionMode: "live_worker" | "offline_fallback" = "live_worker";
    try {
      inspection = await inspectDocumentWithWorker({
        documentId,
        fileType,
        file: fileEntry,
        fileName,
      });
    } catch (workerErr) {
      if (allowOfflineFallback && fileType === "pptx") {
        inspection = buildFallbackSamplePptxInspection(documentId);
        inspectionMode = "offline_fallback";
      } else {
        throw workerErr;
      }
    }

    const slidesByIndex = new Map<number, SlideDocument>();
    for (const slide of inspection.slides) {
      slidesByIndex.set(slide.slide_index, slide);
    }

    // 2. Deterministic Node.js Temml compilation + max 1x /worker/retry-formula (ADR-002)
    let temmlRetriedCount = 0;
    const mappedItems: DocumentInspectionItem[] = [];

    for (const issue of inspection.issues) {
      if (isFormulaIssue(issue.issue_type)) {
        const draftLatex = (issue.draft_latex || "").trim();
        const isBlock = issue.region_meta.display_mode !== "inline";
        const attempt1 = compileLatexToMathML(draftLatex, {
          displayMode: isBlock,
          annotate: true,
        });

        let finalLatex = draftLatex;
        let compilePassed = attempt1.valid;
        let needsManual = issue.needs_manual_edit || !attempt1.valid;
        let retried = false;

        if (!attempt1.valid && draftLatex) {
          try {
            const retryRes = await retryFormulaWithWorker({
              issue_id: `${documentId}-${issue.element_id}`,
              crop_image_base64: issue.crop_image_base64,
              failed_latex: draftLatex,
              temml_error: attempt1.error ?? "Temml compilation failed",
              context_text: issue.context_text,
            });
            retried = true;
            temmlRetriedCount += 1;
            const attempt2 = compileLatexToMathML(retryRes.corrected_latex, {
              displayMode: isBlock,
              annotate: true,
            });
            finalLatex = retryRes.corrected_latex;
            compilePassed = attempt2.valid;
            needsManual = !attempt2.valid || retryRes.needs_manual_edit;
          } catch {
            // Keep attempt 1 error state so TA can edit manually
            compilePassed = false;
            needsManual = true;
          }
        }

        mappedItems.push(
          mapWorkerIssueToItem({
            documentId,
            issue,
            slidesByIndex,
            validatedLatex: finalLatex,
            temmlCompilePassed: compilePassed,
            needsManualEdit: needsManual,
            retriedViaWorker: retried,
          })
        );
      } else {
        mappedItems.push(
          mapWorkerIssueToItem({
            documentId,
            issue,
            slidesByIndex,
            temmlCompilePassed: true,
            needsManualEdit: issue.needs_manual_edit,
            retriedViaWorker: false,
          })
        );
      }
    }

    // 3. Build Document record & persist on server (.data/equadoc-db.json)
    const documentRecord = buildDocumentFromWorkerInspection({
      courseId,
      documentId,
      title,
      fileName,
      fileType,
      uploaderName,
      workspaceMode,
      inspection,
      items: mappedItems,
    });

    saveInspectedDocumentToServerDb({
      courseId,
      document: documentRecord,
      slides: inspection.slides,
      items: mappedItems,
    });

    return NextResponse.json(
      {
        mode: inspectionMode,
        document: documentRecord,
        slides: inspection.slides,
        items: mappedItems,
        stats: inspection.stats,
        temmlRetriedCount,
      },
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to inspect uploaded document";
    return NextResponse.json(
      {
        error: message,
        hint: "Ensure Python FastAPI worker is running at http://127.0.0.1:8000 (uvicorn main:app --port 8000).",
      },
      { status: 502 }
    );
  }
}
