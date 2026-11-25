import type {
  HealthResponse,
  InspectionResult,
  RetryFormulaRequest,
  RetryFormulaResponse,
} from "@/types/worker";

export function getWorkerBaseUrl(): string {
  return (
    process.env.FASTAPI_WORKER_URL ||
    process.env.NEXT_PUBLIC_FASTAPI_WORKER_URL ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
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
 * Uploads a real binary .pptx or .pdf file to Python FastAPI POST /worker/inspect
 * (multipart/form-data: document_id, file_type, file).
 */
export async function inspectDocumentWithWorker(params: {
  documentId: string;
  fileType: "pptx" | "pdf";
  file: Blob;
  fileName: string;
}): Promise<InspectionResult> {
  const baseUrl = getWorkerBaseUrl();
  const formData = new FormData();
  formData.append("document_id", params.documentId);
  formData.append("file_type", params.fileType);
  formData.append("file", params.file, params.fileName);

  const response = await fetch(`${baseUrl}/worker/inspect`, {
    method: "POST",
    body: formData,
    cache: "no-store",
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "Unknown worker error");
    throw new Error(
      `FastAPI worker /worker/inspect returned ${response.status}: ${errorBody}`
    );
  }

  return (await response.json()) as InspectionResult;
}

/**
 * Invokes max 1x self-correction on Python FastAPI POST /worker/retry-formula
 * when Node.js Temml compilation fails on Attempt 1 (SSOT ADR-002).
 */
export async function retryFormulaWithWorker(
  payload: RetryFormulaRequest
): Promise<RetryFormulaResponse> {
  const baseUrl = getWorkerBaseUrl();
  const response = await fetch(`${baseUrl}/worker/retry-formula`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "Unknown worker error");
    throw new Error(
      `FastAPI worker /worker/retry-formula returned ${response.status}: ${errorBody}`
    );
  }

  return (await response.json()) as RetryFormulaResponse;
}
