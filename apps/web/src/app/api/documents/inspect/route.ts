import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { canReviewAndEdit, canUploadDocument } from "@/lib/rbac";
import { RSA_SAMPLE, reviewRsaSampleItems } from "@/lib/rsa-sample-review";
import {
  buildDocumentFromWorkerInspection,
  buildFallbackSamplePptxInspection,
  getServerCourseById,
  mapWorkerIssueToItem,
  resolveRequestFallbackRole,
  saveInspectedDocumentToServerDb,
} from "@/lib/server-db";
import {
  EQUADOC_STORAGE_BUCKET,
  isSupabaseServerConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  normalizeUuidOrNew,
  resolveSupabaseCourseActor,
} from "@/lib/supabase/workspace-repo";
import { compileLatexToMathML } from "@/lib/temml";
import {
  getWorkerBaseUrl,
  inspectDocumentWithWorker,
  retryFormulaWithWorker,
} from "@/lib/worker-client";
import type { DocumentInspectionItem } from "@/lib/mock-data";
import { isFormulaIssue } from "@/types/database";
import type { InspectionResult, SlideDocument } from "@/types/worker";

export const maxDuration = 300;

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_VERCEL_RESPONSE_BYTES = 3_200_000;

function isValidCourseStoragePath(
  storagePath: string,
  courseId: string,
  documentId: string
): boolean {
  if (!storagePath || storagePath.startsWith("/")) return false;
  if (storagePath.includes("..") || storagePath.includes("\\")) return false;
  const expectedPrefix = `${courseId}/${documentId}/`;
  if (!storagePath.startsWith(expectedPrefix)) return false;
  const rest = storagePath.slice(expectedPrefix.length);
  return rest.length > 0 && !rest.includes("/");
}

function compactItemsForCloudResponse(
  items: DocumentInspectionItem[]
): DocumentInspectionItem[] {
  if (JSON.stringify(items).length <= MAX_VERCEL_RESPONSE_BYTES) {
    return items;
  }
  return items.map((item) =>
    typeof item.cropImageBase64 === "string" &&
    item.cropImageBase64.startsWith("data:")
      ? { ...item, cropImageBase64: null }
      : item
  );
}

/** What the person uploading can act on; the technical reason goes to the server log. */
function friendlyInspectError(message: string): string {
  if (/timed out/i.test(message)) {
    return "Reading this deck took too long. Please try again. If it keeps happening, split the deck into smaller files.";
  }
  if (/returned 4(00|22)|corrupted|not a valid zip/i.test(message)) {
    return "This file could not be read. Open it in PowerPoint or a PDF reader, save a new copy, and upload that.";
  }
  if (/returned 413/.test(message)) return "This file is larger than the 50 MB limit.";
  return "The deck could not be processed right now. Your file is fine to upload again in a minute.";
}

/** True only for our own bundled sample, byte for byte, so no other deck can skip review. */
function isBundledRsaSample(upload: Buffer): boolean {
  const samplePath = path.join(process.cwd(), "samples", RSA_SAMPLE.pptx);
  return fs.existsSync(samplePath) && fs.readFileSync(samplePath).equals(upload);
}

const FORMULA_RETRY_CONCURRENCY = 4;

/** Maps items with at most `limit` in flight; output order matches input order. */
async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, run)
  );
  return results;
}

/**
 * POST /api/documents/inspect
 * Accepts either:
 * 1) `application/json` with `{ storagePath, courseId, documentId, title, ... }`
 *    for direct Supabase Storage uploads (> 4.5 MB cloud bypass), or
 * 2) `multipart/form-data` containing a `.pptx`/`.pdf` binary for offline/small decks.
 * Forwards the file to FastAPI `POST /worker/inspect`, validates every formula via
 * Node.js Temml (max 1x `/worker/retry-formula`), and persists into Supabase/JSON.
 */
export async function POST(request: Request) {
  let userSupabase: SupabaseClient | undefined;
  let storagePathToCleanup: string | null = null;

  try {
    let authenticatedUserId: string | null = null;
    let deferVision = false;
    let isReviewer = false;
    if (isSupabaseServerConfigured()) {
      userSupabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await userSupabase.auth.getUser();
      if (!user) {
        return NextResponse.json(
          { error: "Authentication required" },
          { status: 401 }
        );
      }
      authenticatedUserId = user.id;
    }

    const contentType = request.headers.get("content-type") || "";
    const isMultipart = contentType.includes("multipart/form-data");
    const isJson = contentType.includes("application/json");
    if (!isMultipart && !isJson) {
      return NextResponse.json(
        {
          error:
            "Expected multipart/form-data or application/json containing 'courseId' and uploaded lecture reference.",
        },
        { status: 400 }
      );
    }

    let formData: FormData | null = null;
    let jsonBody: Record<string, unknown> | null = null;
    if (isMultipart) {
      formData = await request.formData();
    } else {
      jsonBody = (await request.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (!jsonBody) {
        return NextResponse.json(
          { error: "Invalid JSON request body." },
          { status: 400 }
        );
      }
    }

    const readField = (key: string, fallback = ""): string =>
      formData
        ? String(formData.get(key) ?? fallback).trim()
        : String(jsonBody?.[key] ?? fallback).trim();

    const courseId = readField("courseId", "calc-2") || "calc-2";
    const titleRaw = readField("title");
    const uploaderName =
      readField("uploaderName", "Evan Christian Nainggolan") ||
      "Evan Christian Nainggolan";
    const workspaceModeRaw = readField("workspaceMode", "classroom_official");
    const workspaceMode: "classroom_official" | "private_accommodation" =
      workspaceModeRaw === "private_accommodation"
        ? "private_accommodation"
        : "classroom_official";
    const allowOfflineFallback =
      readField("allowOfflineFallback").toLowerCase() === "true";

    // Server-side RBAC check BEFORE downloading Storage objects or calling FastAPI worker
    if (isSupabaseServerConfigured() && authenticatedUserId) {
      const actor = await resolveSupabaseCourseActor(
        authenticatedUserId,
        courseId,
        userSupabase
      );
      if (!actor || !actor.isMember) {
        return NextResponse.json(
          { error: "You are not a member of the target course." },
          { status: 403 }
        );
      }
      if (!canUploadDocument(actor.role, actor.workspaceMode)) {
        return NextResponse.json(
          {
            error:
              "Upload denied: Volunteers and Readers can only upload lecture decks inside Private Study workspaces.",
          },
          { status: 403 }
        );
      }
      // The drafts route needs reviewer rights, and the local JSON fallback cannot resume
      isReviewer = canReviewAndEdit(actor.role);
      deferVision = isReviewer;
    } else {
      const fallbackRole = resolveRequestFallbackRole(request);
      isReviewer = canReviewAndEdit(fallbackRole);
      const serverCourse = await getServerCourseById(courseId);
      const effectiveMode =
        serverCourse?.workspaceMode ?? workspaceMode;
      if (!canUploadDocument(fallbackRole, effectiveMode)) {
        return NextResponse.json(
          {
            error:
              "Upload denied: Volunteers and Readers can only upload lecture decks inside Private Study workspaces.",
          },
          { status: 403 }
        );
      }
    }

    const documentId = normalizeUuidOrNew(readField("documentId"));

    let fileEntry: Blob;
    let fileBuffer: Buffer | undefined;
    let fileName: string;
    let existingStoragePath: string | undefined;

    if (formData) {
      const entry = formData.get("file");
      if (!(entry instanceof Blob)) {
        return NextResponse.json(
          { error: "Missing uploaded binary file in form field 'file'." },
          { status: 400 }
        );
      }
      if (entry.size === 0 || entry.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Uploaded file must be between 1 byte and 50 MB." },
          { status: 400 }
        );
      }
      fileEntry = entry;
      fileName =
        entry instanceof File && entry.name
          ? entry.name
          : readField("fileName", "lecture_deck.pptx") || "lecture_deck.pptx";
      fileBuffer = Buffer.from(await entry.arrayBuffer());
    } else {
      if (!userSupabase) {
        return NextResponse.json(
          { error: "Direct storagePath inspection requires Supabase configuration." },
          { status: 400 }
        );
      }
      const storagePath = readField("storagePath");
      if (!isValidCourseStoragePath(storagePath, courseId, documentId)) {
        return NextResponse.json(
          {
            error:
              "Invalid storagePath: expected '<courseId>/<documentId>/<fileName>'.",
          },
          { status: 400 }
        );
      }
      storagePathToCleanup = storagePath;
      existingStoragePath = storagePath;

      const { data: downloadedBlob, error: dlErr } = await userSupabase.storage
        .from(EQUADOC_STORAGE_BUCKET)
        .download(storagePath);

      if (dlErr || !downloadedBlob) {
        return NextResponse.json(
          {
            error:
              dlErr?.message ||
              "Uploaded lecture file could not be retrieved from Supabase Storage.",
          },
          { status: 404 }
        );
      }
      if (downloadedBlob.size === 0 || downloadedBlob.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Stored file must be between 1 byte and 50 MB." },
          { status: 400 }
        );
      }
      fileEntry = downloadedBlob;
      fileName =
        readField("fileName") ||
        storagePath.slice(storagePath.lastIndexOf("/") + 1) ||
        "lecture_deck.pptx";
    }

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
        deferVision,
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
    // Formula retries are independent network calls to the worker, so they run
    // with bounded concurrency; results keep the worker's issue order.
    let temmlRetriedCount = 0;
    const mapIssue = async (
      issue: (typeof inspection.issues)[number]
    ): Promise<DocumentInspectionItem> => {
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

        return mapWorkerIssueToItem({
          documentId,
          issue,
          slidesByIndex,
          validatedLatex: finalLatex,
          temmlCompilePassed: compilePassed,
          needsManualEdit: needsManual,
          retriedViaWorker: retried,
        });
      }
      return mapWorkerIssueToItem({
        documentId,
        issue,
        slidesByIndex,
        temmlCompilePassed: true,
        needsManualEdit: issue.needs_manual_edit,
        retriedViaWorker: false,
      });
    };
    const mappedItems = await mapWithConcurrency(
      inspection.issues,
      FORMULA_RETRY_CONCURRENCY,
      mapIssue
    );

    // The "Sample deck" button asks for our sample to arrive mostly checked, with three items left.
    const items =
      readField("sampleReview") === "true" &&
      isReviewer &&
      inspectionMode === "live_worker" &&
      fileBuffer &&
      isBundledRsaSample(fileBuffer)
        ? reviewRsaSampleItems(mappedItems, {
            reviewerName: uploaderName,
            leaveSomeToCheck: true,
          })
        : mappedItems;

    // 3. Build Document record & persist on Supabase Postgres + Private Storage (or local JSON fallback)
    const builtDocument = await buildDocumentFromWorkerInspection({
      courseId,
      documentId,
      title,
      fileName,
      fileType,
      uploaderName,
      workspaceMode,
      inspection,
      items,
    });

    const persisted = await saveInspectedDocumentToServerDb({
      courseId,
      document: builtDocument,
      slides: inspection.slides,
      items,
      userId: authenticatedUserId,
      fileBuffer,
      existingStoragePath,
      contentType: fileEntry.type || undefined,
      client: userSupabase,
    });

    if (!persisted?.document?.id) {
      throw new Error("Document persistence completed without a valid document ID.");
    }

    storagePathToCleanup = null;

    const responseItems = isSupabaseServerConfigured()
      ? compactItemsForCloudResponse(persisted.items)
      : persisted.items;

    return NextResponse.json(
      {
        mode: inspectionMode,
        document: persisted.document,
        slides: inspection.slides,
        items: responseItems,
        stats: inspection.stats,
        temmlRetriedCount,
      },
      { status: 200 }
    );
  } catch (err) {
    if (storagePathToCleanup && userSupabase) {
      await userSupabase.storage
        .from(EQUADOC_STORAGE_BUCKET)
        .remove([storagePathToCleanup])
        .catch(() => undefined);
    }
    const message = err instanceof Error ? err.message : String(err);
    console.error(`inspect failed (worker ${getWorkerBaseUrl()}): ${message}`);
    return NextResponse.json({ error: friendlyInspectError(message) }, { status: 502 });
  }
}
