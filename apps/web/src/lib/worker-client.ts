import type {
  DraftImagesResponse,
  ExtractChartResponse,
  HealthResponse,
  InspectionResult,
  IssueDraft,
  RetryFormulaRequest,
  RetryFormulaResponse,
} from "@/types/worker";

export class WorkerHttpError extends Error {
  status: number;
  body: string;
  reasonCode: string;

  constructor(status: number, body: string, message: string) {
    super(message);
    this.name = "WorkerHttpError";
    this.status = status;
    this.body = body;
    const low = body.toLowerCase();
    if (low.includes("quota_exceeded") || status === 429) {
      this.reasonCode = "quota_exceeded";
    } else if (low.includes("timeout") || status === 504) {
      this.reasonCode = "timeout";
    } else if (low.includes("http_503") || status === 503) {
      this.reasonCode = "http_503";
    } else {
      this.reasonCode = `http_${status}`;
    }
  }
}

export function getWorkerBaseUrl(): string {
  return (
    process.env.FASTAPI_WORKER_URL ||
    process.env.WORKER_URL ||
    process.env.NEXT_PUBLIC_FASTAPI_WORKER_URL ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
}

/**
 * Server-only shared secret for the worker's /worker/* routes. Never expose it
 * through a NEXT_PUBLIC_ variable: whoever holds it can spend Gemini quota.
 */
function workerAuthHeaders(): Record<string, string> {
  const token = (process.env.WORKER_API_TOKEN || "").trim();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function getInspectTimeoutMs(): number {
  const raw = Number(process.env.WORKER_INSPECT_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw >= 15_000 && raw <= 240_000) {
    return Math.round(raw);
  }
  return process.env.VERCEL === "1" ? 240_000 : 120_000;
}

/**
 * Checks whether the Python FastAPI worker is reachable and reports its active
 * Vision LLM provider ('mock' or 'gemini').
 */
export async function checkWorkerHealth(): Promise<HealthResponse | null> {
  const baseUrl = getWorkerBaseUrl();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const response = await fetch(`${baseUrl}/health`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) return null;
    return (await response.json()) as HealthResponse;
  } catch {
    return null;
  }
}

/**
 * Confirms the worker accepts this app's WORKER_API_TOKEN (GET /worker/auth-check).
 * Returns null when the worker is unreachable.
 */
export async function checkWorkerAuthorized(): Promise<boolean | null> {
  const baseUrl = getWorkerBaseUrl();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const response = await fetch(`${baseUrl}/worker/auth-check`, {
      method: "GET",
      headers: workerAuthHeaders(),
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (response.status === 401) return false;
    return response.ok ? true : null;
  } catch {
    return null;
  }
}

/**
 * Uploads a real binary .pptx or .pdf file to Python FastAPI POST /worker/inspect
 * (multipart/form-data: document_id, file_type, file).
 */
export async function inspectDocumentWithWorker(params: {
  documentId: string;
  fileType: "pptx" | "pdf";
  file: Blob;
  fileName: string;
  /** Return once the slides are read; pictures come back marked draft_pending. */
  deferVision?: boolean;
}): Promise<InspectionResult> {
  const baseUrl = getWorkerBaseUrl();
  const formData = new FormData();
  formData.append("document_id", params.documentId);
  formData.append("file_type", params.fileType);
  formData.append("file", params.file, params.fileName);
  if (params.deferVision) formData.append("vision", "defer");

  const timeoutMs = getInspectTimeoutMs();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}/worker/inspect`, {
      method: "POST",
      headers: workerAuthHeaders(),
      body: formData,
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error(
          "Worker authentication failed (HTTP 401): check WORKER_API_TOKEN matches the FastAPI worker."
        );
      }
      const errorBody = await response
        .text()
        .catch(() => "Unknown worker error");
      throw new Error(
        `FastAPI worker /worker/inspect returned ${response.status}: ${errorBody}`
      );
    }

    return (await response.json()) as InspectionResult;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        `FastAPI worker /worker/inspect timed out after ${Math.round(timeoutMs / 1000)} seconds.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Drafts a small batch of pictures. The worker stops at the first quota refusal. */
export async function draftImagesWithWorker(
  issues: IssueDraft[]
): Promise<DraftImagesResponse> {
  const response = await fetch(`${getWorkerBaseUrl()}/worker/draft-images`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...workerAuthHeaders() },
    body: JSON.stringify({ issues }),
    cache: "no-store",
    signal: AbortSignal.timeout(100_000),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new WorkerHttpError(
      response.status,
      body,
      `Worker /worker/draft-images returned ${response.status}`
    );
  }
  return (await response.json()) as DraftImagesResponse;
}

/** Draft solution steps for one equation. A reviewer checks them before students see them. */
export async function draftWalkthroughWithWorker(payload: {
  latex: string;
  context_text?: string;
}): Promise<{ steps: { reason: string; latex: string }[] }> {
  const response = await fetch(`${getWorkerBaseUrl()}/worker/draft-walkthrough`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...workerAuthHeaders() },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(50_000),
  });
  if (!response.ok) {
    throw new WorkerHttpError(
      response.status,
      await response.text().catch(() => ""),
      `Worker /worker/draft-walkthrough returned ${response.status}`
    );
  }
  return (await response.json()) as { steps: { reason: string; latex: string }[] };
}

/**
 * Invokes max 1x self-correction on Python FastAPI POST /worker/retry-formula
 * when Node.js Temml compilation fails on Attempt 1 (SSOT ADR-002).
 */
export async function retryFormulaWithWorker(
  payload: RetryFormulaRequest
): Promise<RetryFormulaResponse> {
  const baseUrl = getWorkerBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${baseUrl}/worker/retry-formula`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...workerAuthHeaders() },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorBody = await response
        .text()
        .catch(() => "Unknown worker error");
      throw new Error(
        `FastAPI worker /worker/retry-formula returned ${response.status}: ${errorBody}`
      );
    }

    return (await response.json()) as RetryFormulaResponse;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("FastAPI worker /worker/retry-formula timed out.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls FastAPI POST /worker/extract-chart (SSOT P1-01) to extract chart
 * categories and series values into a structured table payload.
 */
export async function extractChartWithWorker(params: {
  documentId: string;
  slideIndex: number;
  chartImageBlob: Blob;
  fileName?: string;
  contextText?: string;
}): Promise<ExtractChartResponse> {
  const baseUrl = getWorkerBaseUrl();
  const formData = new FormData();
  formData.append("document_id", params.documentId);
  formData.append("slide_index", String(params.slideIndex));
  formData.append(
    "chart_image",
    params.chartImageBlob,
    params.fileName ?? "chart-crop.png"
  );
  if (params.contextText && params.contextText.trim().length > 0) {
    formData.append("context_text", params.contextText.trim());
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35_000);
  try {
    const response = await fetch(`${baseUrl}/worker/extract-chart`, {
      method: "POST",
      headers: workerAuthHeaders(),
      body: formData,
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "Unknown worker error");
      throw new WorkerHttpError(
        response.status,
        errorBody,
        `FastAPI worker /worker/extract-chart returned ${response.status}: ${errorBody}`
      );
    }

    return (await response.json()) as ExtractChartResponse;
  } finally {
    clearTimeout(timer);
  }
}
